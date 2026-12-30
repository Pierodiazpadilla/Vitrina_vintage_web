// SEO: sitemap, JSON-LD, metadatos de index.html y de cada ficha, robots.txt y Pages Functions.
import { readFileSync } from 'node:fs'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from './helpers.jsx'
import { productPath } from '../../src/lib/quickView.js'
import {
  BASE_HEAD, JSON_LD_ID, SERVER_HEAD_ATTR, escapeXml, jsonLdText, productCanonical, productDescription, productHead, productJsonLd, sitemapXml,
} from '../../src/shared/seo.js'
import { onRequest as sitemap } from '../../functions/sitemap.xml.js'
import { onRequest as productPage } from '../../functions/p/[code].js'

const parse = (xml) => new DOMParser().parseFromString(xml, 'application/xml')
const locs = (xml) => [...parse(xml).getElementsByTagName('loc')].map((el) => el.textContent)
const product = (extra = {}) => ({
  code: 'DB1082', title: 'Dragon Ball Z 3', status: 'published', price: 250, discount_percent: 0, stock: 1, variants: [],
  images: [{ full: 'https://cdn.test/a.webp' }], ...extra,
})
const indexHtml = () => new DOMParser().parseFromString(readFileSync('index.html', 'utf8'), 'text/html')
const env = { VITE_SUPABASE_URL: 'https://db.test/', VITE_SUPABASE_ANON_KEY: 'anon' }
const json = (rows) => new Response(JSON.stringify(rows), { status: 200, headers: { 'content-type': 'application/json' } })

beforeEach(() => {
  localStorage.clear()
  document.head.innerHTML = ''
  document.documentElement.removeAttribute(SERVER_HEAD_ATTR)
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('sitemap.xml', () => {
  it('portada, políticas y solo productos publicados; sin fragmentos y con lastmod', () => {
    const xml = sitemapXml([
      product({ updated_at: '2026-12-15 21:45:06.769325+00' }), product({ code: 'VENDIDO', status: 'sold' }), product({ code: 'BORRADOR', status: 'draft' }),
      product({ code: 'SINFECHA', updated_at: 'ayer' }),
    ])
    expect(locs(xml)).toEqual([
      'https://vitrinavintage.com/', 'https://vitrinavintage.com/politicas',
      'https://vitrinavintage.com/p/db1082', 'https://vitrinavintage.com/p/sinfecha',
    ])
    expect(xml).not.toContain('#')
    expect([...parse(xml).getElementsByTagName('lastmod')].map((el) => el.textContent)).toEqual(['2026-12-15', '2026-12-15'])
  })

  it('escapa XML y códigos raros sin romper el documento', () => {
    expect(escapeXml(`<a href="x">&'\u0000`)).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&apos;')
    const xml = sitemapXml([product({ code: "(COD. VR1679)" }), product({ code: `A&B<'#` })])
    expect(parse(xml).getElementsByTagName('parsererror')).toHaveLength(0)
    expect(locs(xml).slice(2)).toEqual(['https://vitrinavintage.com/p/(cod.%20vr1679)', "https://vitrinavintage.com/p/a%26b%3C'%23"])
    expect(xml).toContain('&apos;')
  })

  it('la Function lee Supabase (de a páginas) y responde XML con caché de una hora', async () => {
    const full = Array.from({ length: 1000 }, (_, i) => product({ code: `A${i}` }))
    const fetchMock = vi.fn().mockResolvedValueOnce(json(full)).mockResolvedValueOnce(json([product()]))
    vi.stubGlobal('fetch', fetchMock)
    const res = await sitemap({ env })
    expect(res.headers.get('content-type')).toBe('application/xml; charset=utf-8')
    expect(res.headers.get('cache-control')).toBe('public, max-age=3600')
    expect(locs(await res.text())).toHaveLength(1003)
    expect(fetchMock.mock.calls[0][0]).toMatch(/^https:\/\/db\.test\/rest\/v1\/products\?.*status=eq\.published/)
    expect(fetchMock.mock.calls[1][0]).toContain('offset=1000')
  })

  it.each([
    ['sin variables', {}, null],
    ['con Supabase caído', env, () => Promise.reject(new Error('red'))],
    ['con una respuesta que no es JSON', env, async () => new Response('<html>', { status: 200 })],
    ['con un error de la API', env, async () => new Response('{}', { status: 500 })],
  ])('%s responde igual un XML válido, sin caché', async (_, e, impl) => {
    vi.stubGlobal('fetch', vi.fn(impl ?? (() => { throw new Error('no debe llamarse') })))
    const res = await sitemap({ env: e })
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(locs(await res.text())).toEqual(['https://vitrinavintage.com/', 'https://vitrinavintage.com/politicas'])
  })
})

describe('JSON-LD Product', () => {
  it('nombre, sku, imagen y oferta en PEN con el descuento aplicado', () => {
    const ld = productJsonLd(product({ discount_percent: 20, editorial: 'Navarrete' }))
    expect(ld).toMatchObject({
      '@type': 'Product', name: 'Dragon Ball Z 3', sku: 'DB1082', image: ['https://cdn.test/a.webp'], brand: { name: 'Navarrete' },
      offers: { '@type': 'Offer', price: '200.00', priceCurrency: 'PEN', availability: 'https://schema.org/InStock', url: 'https://vitrinavintage.com/p/db1082' },
    })
  })

  it('disponibilidad según status, stock y preventa', () => {
    const of = (extra) => productJsonLd(product(extra)).offers.availability.split('/').pop()
    expect(of({ stock: 0 })).toBe('OutOfStock')
    expect(of({ status: 'sold', stock: 3 })).toBe('OutOfStock')
    expect(of({ is_preorder: true })).toBe('PreOrder')
    expect(of({ is_preorder: true, status: 'sold' })).toBe('OutOfStock')
  })

  it('versiones con distinto precio: rango; sin precio: sin oferta; foto relativa: absoluta', () => {
    const ld = productJsonLd(product({ variants: [{ label: 'A', price: 60 }, { label: 'B', price: 90 }], images: [{ full: '/x y.webp' }] }))
    expect(ld.offers).toMatchObject({ '@type': 'AggregateOffer', lowPrice: '60.00', highPrice: '90.00', offerCount: 2 })
    expect(ld.image).toEqual(['https://vitrinavintage.com/x%20y.webp'])
    const pending = productJsonLd(product({ price: null, is_preorder: true, images: [] }))
    expect(pending).not.toHaveProperty('offers')
    expect(pending).not.toHaveProperty('image')
  })

  it('un título no puede cerrar el <script>, y la descripción cabe en el buscador', () => {
    const evil = { name: '</script><script>alert(1)</script>\u2028' }
    expect(jsonLdText(evil)).not.toMatch(/[<>\u2028]/)
    expect(JSON.parse(jsonLdText(evil))).toEqual(evil)
    expect(productDescription(product({ title: 'Palabra '.repeat(40) })).length).toBeLessThanOrEqual(160)
    expect(productDescription(product({ condition: 'Sellado', year: 1999 }))).toContain('Dragon Ball Z 3. Sellado · 1999. S/ 250.00.')
  })

  it('la canónica es la misma ruta que usan los enlaces de la tienda', () => {
    expect(new URL(productCanonical('DB1082')).pathname).toBe(productPath('DB1082'))
  })
})

describe('index.html y robots.txt', () => {
  it('la portada lleva el nombre, título y descripción acordados', () => {
    const doc = indexHtml()
    expect(BASE_HEAD.title).toBe('Vitrina Vintage | Álbumes, figuritas, cartas y coleccionables')
    expect(BASE_HEAD.description).toBe('Tienda peruana de coleccionismo desde 2018. Encuentra álbumes, figuritas, cards, tazos y mucho más. Preventas y envíos nacionales e internacionales.')
    expect(doc.querySelector('meta[property="og:site_name"]').getAttribute('content')).toBe('Vitrina Vintage')
    const graph = JSON.parse(doc.querySelector('script[type="application/ld+json"]').textContent)['@graph']
    expect(graph.find((x) => x['@type'] === 'WebSite').name).toBe('Vitrina Vintage')
  })

  it('index.html lleva los mismos textos que BASE_HEAD, canonical, Open Graph, Twitter y JSON-LD válido', () => {
    const doc = indexHtml()
    const meta = (sel) => doc.querySelector(`meta[${sel}]`)?.getAttribute('content')
    expect(doc.title).toBe(BASE_HEAD.title)
    for (const sel of ['name="description"', 'property="og:description"', 'name="twitter:description"']) expect(meta(sel)).toBe(BASE_HEAD.description)
    for (const sel of ['property="og:title"', 'name="twitter:title"']) expect(meta(sel)).toBe(BASE_HEAD.title)
    expect(meta('property="og:image"')).toBe(BASE_HEAD.image)
    expect(meta('property="og:type"')).toBe('website')
    expect(meta('name="twitter:card"')).toBe('summary_large_image')
    expect(doc.querySelector('link[rel="canonical"]').getAttribute('href')).toBe(BASE_HEAD.url)
    expect(meta('property="og:url"')).toBe(BASE_HEAD.url)
    expect(readFileSync('public/images/og-vitrina-vintage.jpg').length).toBeGreaterThan(1000)
    const graph = JSON.parse(doc.querySelector('script[type="application/ld+json"]').textContent)['@graph']
    expect(graph.map((x) => x['@type'])).toEqual(['Organization', 'WebSite'])
    expect(graph[1].potentialAction.target.urlTemplate).toBe('https://vitrinavintage.com/?q={search_term_string}')
    expect(BASE_HEAD.description.length).toBeLessThanOrEqual(160)
  })

  it('robots.txt: cada grupo permite / y bloquea /admin y /cuenta', () => {
    const [, ...groups] = readFileSync('public/robots.txt', 'utf8').replace(/^#.*$/gm, '').split(/^User-agent: /m)
    expect(groups.map((g) => g.split(/\r?\n/)[0])).toEqual(['*', 'Googlebot', 'OAI-SearchBot'])
    for (const g of groups) expect(g).toMatch(/Allow: \/\r?\nDisallow: \/admin\r?\nDisallow: \/cuenta/)
    expect(groups.at(-1)).toContain('Sitemap: https://vitrinavintage.com/sitemap.xml')
  })
})

describe('Metadatos de la ficha en la web', () => {
  const canonical = () => document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')
  const description = () => document.head.querySelector('meta[name="description"]')?.getAttribute('content')
  const twitter = (name) => document.head.querySelector(`meta[name="twitter:${name}"]`)?.getAttribute('content')
  const ld = () => document.getElementById(JSON_LD_ID)

  beforeEach(() => { document.head.innerHTML = indexHtml().head.innerHTML })

  it('al abrir la ficha desde la portada cambia todo y al cerrarla vuelve lo de antes', async () => {
    renderApp('/?q=db1082')
    await userEvent.click(screen.getByTestId('card-DB1082').querySelector('a[href="/p/db1082"]'))
    await screen.findByTestId('quickview')
    expect(document.title).toBe('Dragon Ball Z 3 álbum (DB1082) — Vitrina Vintage')
    expect(canonical()).toBe('https://vitrinavintage.com/p/db1082')
    expect(description()).toContain('S/ 250.00')
    expect([twitter('title'), twitter('description')]).toEqual([document.title, description()])
    expect(JSON.parse(ld().textContent)).toMatchObject({ sku: 'DB1082', offers: { priceCurrency: 'PEN' } })
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByTestId('quickview')).toBeNull())
    expect(document.title).toBe(BASE_HEAD.title)
    expect(canonical()).toBe(BASE_HEAD.url)
    expect(description()).toBe(BASE_HEAD.description)
    expect([twitter('title'), twitter('description')]).toEqual([BASE_HEAD.title, BASE_HEAD.description])
    expect(ld()).toBeNull()
  })

  it('si la página llegó con los metadatos del servidor, no los duplica y al salir vuelven los de la portada', () => {
    document.documentElement.setAttribute(SERVER_HEAD_ATTR, 'server')
    document.title = 'Desde el servidor'
    document.head.insertAdjacentHTML('beforeend', `<script type="application/ld+json" id="${JSON_LD_ID}">{}</script>`)
    const { unmount } = renderApp('/p/db1082')
    expect(document.querySelectorAll(`#${JSON_LD_ID}`)).toHaveLength(1)
    expect(document.title).toMatch(/DB1082/)
    unmount()
    expect(document.title).toBe(BASE_HEAD.title)
    expect(canonical()).toBe(BASE_HEAD.url)
    expect(ld()).toBeNull()
  })

  it('/politicas tiene su propia canónica', async () => {
    renderApp('/politicas')
    await waitFor(() => expect(canonical()).toBe('https://vitrinavintage.com/politicas'), { timeout: 5000 })
  })
})

describe('Function /p/:code', () => {
  const html = () => new Response('<html></html>', { headers: { 'content-type': 'text/html; charset=utf-8', etag: '"x"' } })
  const call = (url, next = vi.fn(async () => html())) => productPage({ request: new Request(url, { headers: { 'if-none-match': '"x"' } }), env, next })

  /** HTMLRewriter solo existe en Cloudflare: aquí se anota qué se pidió cambiar. */
  function fakeRewriter() {
    const seen = {}
    vi.stubGlobal('HTMLRewriter', class {
      on(sel, { element }) {
        element({
          setAttribute: (k, v) => { seen[sel] = v },
          setInnerContent: (v) => { seen[sel] = v },
          append: (v) => { seen[sel] = v },
        })
        return this
      }
      transform(res) { return res }
    })
    return seen
  }

  it('escribe los metadatos del producto, también con códigos con espacios y paréntesis', async () => {
    const seen = fakeRewriter()
    const row = product({ code: '(COD. VR1679)' })
    const fetchMock = vi.fn(async () => json([row]))
    vi.stubGlobal('fetch', fetchMock)
    const next = vi.fn(async () => html())
    const res = await call('https://vitrinavintage.com/p/(cod.%20vr1679)', next)
    expect(fetchMock.mock.calls[0][0]).toContain('code=eq.(COD.%20VR1679)&status=in.(published,sold)')
    const head = productHead(row)
    expect(seen).toMatchObject({ title: head.title, 'link[rel="canonical"]': head.url, 'meta[property="og:image"]': head.image, 'meta[name="description"]': head.description, 'meta[name="twitter:title"]': head.title, 'meta[name="twitter:description"]': head.description })
    expect(seen.head).toContain('"@type":"Product"')
    // un 304 de index.html dejaría precios viejos
    expect(next.mock.calls[0][0].headers.has('if-none-match')).toBe(false)
    expect(res.headers.has('etag')).toBe(false)
  })

  it.each([
    ['el código no existe', async () => json([])],
    ['Supabase falla', () => Promise.reject(new Error('red'))],
  ])('si %s, sale el HTML normal sin tocar', async (_, impl) => {
    vi.stubGlobal('fetch', vi.fn(impl))
    const page = html()
    expect(await call('https://vitrinavintage.com/p/nada', async () => page)).toBe(page)
  })

  it('una ruta mal codificada no consulta nada ni falla', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    expect((await call('https://vitrinavintage.com/p/%E0%A4%A')).status).toBe(200)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
