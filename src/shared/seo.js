// SEO: metadatos base, por producto, JSON-LD y sitemap. Funciones puras, compartidas por la web (lib/useHead.js)
// y por las Pages Functions (functions/): no importar aquí nada del navegador ni de React.
import { BRAND } from './brand.js'
import { unitPrice } from './pricing.js'

export const SITE_URL = 'https://vitrinavintage.com'
const absolute = (path) => new URL(path, SITE_URL).href

/** En <html>: los metadatos ya llegaron escritos desde functions/. */
export const SERVER_HEAD_ATTR = 'data-vv-head'
/** id del <script> JSON-LD de la página (el de la tienda, en index.html, no lleva id). */
export const JSON_LD_ID = 'vv-ld'

/** Los mismos textos que index.html (hay una prueba que los compara). */
export const BASE_HEAD = Object.freeze({
  title: 'Álbumes de figuritas, cards y tazos en Perú | Vitrina Vintage',
  description: 'Tienda peruana de álbumes de colección, figuritas, cards y tazos: preventas y colecciones completas. Envíos a todo el Perú e internacionales por DHL.',
  url: `${SITE_URL}/`,
  image: `${SITE_URL}/images/og-vitrina-vintage.jpg`,
  type: 'website',
  jsonLd: null,
})

export const POLICIES_HEAD = Object.freeze({
  ...BASE_HEAD,
  title: `Guía de compra y envíos — ${BRAND.name}`,
  description: 'Cómo comprar en Vitrina Vintage: medios de pago, envíos nacionales e internacionales por DHL, preventas, garantía y reclamos.',
  url: `${SITE_URL}/politicas`,
})

/** URL canónica de un producto: minúsculas, como los enlaces de la tienda (lib/quickView.js). */
export const productCanonical = (code) => `${SITE_URL}/p/${encodeURIComponent(String(code).toLowerCase())}`

function clip(text, max = 160) {
  if (text.length <= max) return text
  const cut = text.slice(0, max - 1)
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[\s,.·:;—-]+$/, '')}…`
}

/** Precios finales en soles: uno, o los de cada versión. Vacío si está por confirmar. */
function finalPrices(product) {
  const variants = product.variants ?? []
  const prices = variants.length ? variants.map((v) => unitPrice(product, v.label)) : [unitPrice(product)]
  return prices.filter((n) => n != null)
}

export function productDescription(product) {
  const facts = [product.condition, product.editorial, product.year].filter(Boolean).join(' · ')
  const prices = finalPrices(product)
  const price = prices.length ? `${new Set(prices).size > 1 ? 'Desde ' : ''}S/ ${Math.min(...prices).toFixed(2)}` : ''
  const parts = [product.title, facts, product.is_preorder ? 'Preventa' : '', price].filter(Boolean)
  return clip(`${parts.join('. ')}. Envíos a todo el Perú e internacionales por DHL.`)
}

const SCHEMA = 'https://schema.org'

export function availabilityOf(product) {
  if (product.status !== 'published') return `${SCHEMA}/OutOfStock`
  if (product.is_preorder) return `${SCHEMA}/PreOrder`
  return `${SCHEMA}/${Number(product.stock ?? 1) > 0 ? 'InStock' : 'OutOfStock'}`
}

/** JSON-LD Product. Sin precio confirmado no lleva `offers` (Google rechaza ofertas sin precio). */
export function productJsonLd(product) {
  const url = productCanonical(product.code)
  const images = (product.images ?? []).map((im) => im?.full).filter(Boolean).map(absolute)
  const prices = finalPrices(product)
  const low = Math.min(...prices)
  const high = Math.max(...prices)
  const offer = { priceCurrency: 'PEN', availability: availabilityOf(product), url }
  return {
    '@context': SCHEMA,
    '@type': 'Product',
    name: product.title,
    sku: product.code,
    description: productDescription(product),
    url,
    ...(images.length > 0 && { image: images }),
    ...(product.editorial && { brand: { '@type': 'Brand', name: product.editorial } }),
    ...(prices.length > 0 && {
      offers: low === high
        ? { '@type': 'Offer', price: low.toFixed(2), ...offer }
        : { '@type': 'AggregateOffer', lowPrice: low.toFixed(2), highPrice: high.toFixed(2), offerCount: prices.length, ...offer },
    }),
  }
}

/** Metadatos de la ficha. `title`: el nombre en el idioma activo (por defecto, español). */
export function productHead(product, title = product.title) {
  const image = product.images?.[0]?.full
  return {
    title: `${title} (${product.code}) — ${BRAND.name}`,
    description: productDescription(product),
    url: productCanonical(product.code),
    image: image ? absolute(image) : BASE_HEAD.image,
    type: 'product',
    jsonLd: productJsonLd(product),
  }
}

/** JSON para un <script>: ningún dato puede cerrar la etiqueta ni abrir otra. */
export const jsonLdText = (data) => JSON.stringify(data)
  .replace(/[<>&\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)

// ───────────────────────── sitemap.xml ─────────────────────────

const XML = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }
export const escapeXml = (value) => String(value ?? '')
  // caracteres de control que XML 1.0 no admite ni escapados
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '') // eslint-disable-line no-control-regex
  .replace(/[&<>"']/g, (c) => XML[c])

/** Fecha W3C (AAAA-MM-DD) o null si no es válida. */
function lastmod(value) {
  const date = value ? new Date(value) : null
  return date && !Number.isNaN(date.getTime()) ? date.toISOString().slice(0, 10) : null
}

/** Portada, políticas y cada producto publicado. */
export function sitemapXml(products = []) {
  const rows = products.filter((p) => p?.code && p.status === 'published')
    .map((p) => ({ loc: productCanonical(p.code), mod: lastmod(p.updated_at ?? p.published_at) }))
  const newest = rows.map((r) => r.mod).filter(Boolean).sort().at(-1) ?? null
  const urls = [{ loc: BASE_HEAD.url, mod: newest }, { loc: POLICIES_HEAD.url, mod: null }, ...rows]
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls.map(({ loc, mod }) => `  <url><loc>${escapeXml(loc)}</loc>${mod ? `<lastmod>${escapeXml(mod)}</lastmod>` : ''}</url>`),
    '</urlset>',
    '',
  ].join('\n')
}
