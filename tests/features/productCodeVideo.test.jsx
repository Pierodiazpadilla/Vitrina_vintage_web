import { render, screen, waitFor, fireEvent, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { draftRow, fakeApi, renderAdmin } from './adminHelpers.jsx'
import { createAdminApi } from '../../src/features/admin/adminApi.js'
import VideoLink from '../../src/features/product/VideoLink.jsx'
import { searchProducts } from '../../src/shared/search.js'
import { productCanonical, sitemapXml } from '../../src/shared/seo.js'
import { onRequest } from '../../functions/p/[code].js'

vi.mock('../../src/features/admin/browserOcr.js', () => ({
  read: vi.fn(async () => ({ text: '250 soles. Dragon Ball Z 3 álbum. Navarrete original, año 1999. (Cod. DB1082)', confidence: 88 })),
}))
vi.mock('../../src/features/admin/browserImages.js', () => ({ md5OfFile: vi.fn(async () => '3f9a1c2b00000000') }))

const codeField = () => screen.getByRole('textbox', { name: /Código/ })
const videoField = (root = screen) => root.getByRole('textbox', { name: /Enlace de video/ })
const INVALID = 'El enlace de video debe empezar con http:// o https://'

beforeEach(() => {
  localStorage.clear()
  globalThis.URL.createObjectURL = vi.fn(() => 'blob:x')
  globalThis.URL.revokeObjectURL = vi.fn()
})

async function newProduct(api) {
  renderAdmin('/admin/catalogo/nuevo', { api })
  fireEvent.change(await screen.findByTestId('file-input', {}, { timeout: 5000 }), { target: { files: [new File(['x'], 'a.jpg', { type: 'image/jpeg' })] } })
  await screen.findByRole('textbox', { name: 'Título' }, { timeout: 5000 })
}

describe('Código en Nuevo producto', () => {
  it('se ve apenas abre la página, en solo lectura y con su nota', async () => {
    renderAdmin('/admin/catalogo/nuevo', { api: fakeApi() })
    await screen.findByTestId('file-input', {}, { timeout: 5000 })
    await waitFor(() => expect(codeField()).toHaveValue('10000007'))
    expect(codeField()).toHaveAttribute('readonly')
    expect(screen.getByText('Generado automáticamente (8 dígitos, no editable)')).toBeInTheDocument()
  })

  it('en el formulario tampoco se puede escribir, y se guarda el mismo código', async () => {
    const api = fakeApi()
    await newProduct(api)
    await userEvent.type(codeField(), 'ABC')
    expect(codeField()).toHaveValue('10000007')
    await userEvent.click(screen.getByRole('button', { name: 'Guardar borrador' }))
    await waitFor(() => expect(api.createProduct).toHaveBeenCalledWith(expect.objectContaining({ code: '10000007' }), 'draft'))
    expect(api.uploadImages.mock.calls[0][0]).toBe('10000007')
  })

  it('tras guardar pide otro código para el siguiente producto', async () => {
    const generateProductCode = vi.fn().mockResolvedValueOnce('10000007').mockResolvedValue('10000008')
    await newProduct(fakeApi({ generateProductCode }))
    await userEvent.click(screen.getByRole('button', { name: 'Guardar borrador' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Subir otro producto' }))
    await waitFor(() => expect(codeField()).toHaveValue('10000008'))
  })

  it('si la red falla avisa y deja guardar sin código (lo asigna la base)', async () => {
    const api = fakeApi({
      generateProductCode: vi.fn(async () => { throw new Error('Failed to fetch') }),
      createProduct: vi.fn(async (form, status) => ({ ...form, id: 'n', code: '10000009', status })),
    })
    await newProduct(api)
    expect(screen.getByTestId('code-error')).toHaveTextContent('No se pudo generar el código (Failed to fetch). Puedes guardar igual')
    expect(codeField()).toHaveValue('')
    await userEvent.click(screen.getByRole('button', { name: 'Guardar borrador' }))
    expect(await screen.findByText(/10000009/)).toBeInTheDocument()
    expect(api.createProduct.mock.calls[0][0].code).toBeNull()
    expect(api.uploadImages.mock.calls[0][0]).toMatch(/^nuevo-[0-9a-f]{8}$/)
  })
})

describe('Código al editar', () => {
  it.each(['DB1082', '10000007'])('Editar producto: %s en solo lectura', async (code) => {
    renderAdmin('/admin/catalogo/productos', { api: fakeApi({ listAll: vi.fn(async () => [draftRow({ code, status: 'published' })]) }) })
    const row = await screen.findByTestId(`row-${code}`, {}, { timeout: 5000 })
    await userEvent.click(within(row).getByRole('button', { name: 'Editar' }))
    expect(codeField()).toHaveValue(code)
    expect(codeField()).toHaveAttribute('readonly')
  })

  it('Revisión rápida: solo lectura, también para un TMP- antiguo', async () => {
    renderAdmin('/admin/catalogo/revision', { api: fakeApi({ listDrafts: vi.fn(async () => [draftRow({ code: 'TMP-3F9A1C2B' })]) }) })
    expect(await screen.findByRole('textbox', { name: /Código/ }, { timeout: 5000 })).toHaveAttribute('readonly')
  })
})

describe('adminApi: código y video', () => {
  function client(result = { id: 'x' }) {
    const sent = []
    const chain = new Proxy({}, { get: (_t, prop) => (prop === 'then'
      ? (ok) => Promise.resolve({ data: result, error: null }).then(ok)
      : (...args) => { if (['insert', 'update'].includes(prop)) sent.push([prop, args[0]]); return chain }) })
    return { sent, from: () => chain, rpc: vi.fn(async () => ({ data: '10000007', error: null })) }
  }
  const row = draftRow({ license_type: 'original' })

  it('ningún UPDATE lleva el código, aunque el formulario lo traiga cambiado', async () => {
    const c = client()
    const api = createAdminApi(c)
    await api.saveProduct('x', { ...row, code: 'OTRO' }, row)
    await api.publish('x', { ...row, code: 'OTRO' })
    expect(c.sent.map(([op]) => op)).toEqual(['update', 'update'])
    for (const [, patch] of c.sent) {
      expect(patch).not.toHaveProperty('code')
      expect(patch).not.toHaveProperty('code_is_temp')
    }
  })

  it('crear: manda el código generado, o ninguno si no lo hay', async () => {
    const c = client()
    const api = createAdminApi(c)
    expect(await api.generateProductCode()).toBe('10000007')
    expect(c.rpc).toHaveBeenCalledWith('generate_product_code')
    await api.createProduct({ title: 'A', code: '10000007', video_url: '  ' })
    await api.createProduct({ title: 'A', code: null })
    expect(c.sent[0][1]).toMatchObject({ code: '10000007', video_url: null })
    expect(c.sent[1][1]).not.toHaveProperty('code')
  })

  it('rechaza un enlace inválido antes de escribir', async () => {
    const c = client()
    const api = createAdminApi(c)
    await expect(api.createProduct({ title: 'A', video_url: 'javascript:alert(1)' })).rejects.toThrow(INVALID)
    await expect(api.saveProduct('x', { video_url: 'www.instagram.com/p/1' }, row)).rejects.toThrow(INVALID)
    expect(c.sent).toHaveLength(0)
  })
})

describe('Enlace de video en /admin', () => {
  it('Nuevo producto: un esquema inválido avisa y no sube nada; corregido, se guarda', async () => {
    const api = fakeApi()
    await newProduct(api)
    expect(screen.getByText(/Opcional\. Si lo dejas vacío/)).toBeInTheDocument()
    await userEvent.type(videoField(), 'javascript:alert(1)')
    expect(videoField()).toHaveAttribute('aria-invalid', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'Guardar borrador' }))
    expect(screen.getAllByText(INVALID).length).toBeGreaterThan(0)
    expect(api.uploadImages).not.toHaveBeenCalled()
    await userEvent.clear(videoField())
    await userEvent.type(videoField(), 'https://youtu.be/a')
    expect(videoField()).not.toHaveAttribute('aria-invalid')
    await userEvent.click(screen.getByRole('button', { name: 'Guardar borrador' }))
    await waitFor(() => expect(api.createProduct).toHaveBeenCalledWith(expect.objectContaining({ video_url: 'https://youtu.be/a' }), 'draft'))
  })

  it('Revisión rápida: no aprueba con un enlace inválido', async () => {
    const api = fakeApi({ listDrafts: vi.fn(async () => [draftRow({ video_url: 'ftp://x' })]) })
    renderAdmin('/admin/catalogo/revision', { api })
    await userEvent.click(await screen.findByRole('button', { name: /Falta: El enlace de video/ }, { timeout: 5000 }))
    expect(api.publish).not.toHaveBeenCalled()
  })
})

describe('"Ver video" en la ficha', () => {
  const show = (url) => render(<MemoryRouter><VideoLink url={url} /></MemoryRouter>)

  it.each([null, undefined, '', '  ', 'javascript:alert(1)'])('%j → no dibuja nada', (url) => {
    expect(show(url).container).toBeEmptyDOMElement()
  })

  it.each([
    ['https://www.instagram.com/p/1', 'Instagram ↗'], ['https://www.facebook.com/x', 'Facebook ↗'], ['https://www.tiktok.com/@a', 'TikTok ↗'],
    ['https://youtu.be/1', 'YouTube ↗'], ['https://vimeo.com/1', 'Abrir enlace ↗'],
  ])('%s despliega "%s" al costado', async (url, name) => {
    show(url)
    const button = screen.getByRole('button', { name: 'Ver video' })
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('link')).toBeNull()
    await userEvent.click(button)
    expect(button).toHaveAttribute('aria-expanded', 'true')
    const link = screen.getByRole('link', { name })
    expect(link).toHaveAttribute('href', url)
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    expect(link.parentElement).toBe(button.parentElement)
    await userEvent.click(button)
    expect(screen.queryByRole('link')).toBeNull()
  })
})

describe('códigos de 8 dígitos en la tienda', () => {
  const p = { ...draftRow({ code: '10000007', status: 'published' }), published_at: '2026-12-23T00:00:00Z' }

  it('buscador, URL canónica y sitemap', () => {
    expect(searchProducts([draftRow(), p], '10000007')[0].code).toBe('10000007')
    expect(productCanonical('10000007')).toMatch(/\/p\/10000007$/)
    expect(sitemapXml([p])).toContain('/p/10000007<')
  })

  it('functions/p/[code].js lo consulta tal cual', async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, json: async () => [] }))
    vi.stubGlobal('fetch', fetchMock)
    const page = { headers: new Headers(), status: 200 }
    await onRequest({ request: { method: 'GET', url: 'https://x.test/p/10000007' }, env: { VITE_SUPABASE_URL: 'https://db.test', VITE_SUPABASE_ANON_KEY: 'k' }, next: async () => page })
      .finally(() => vi.unstubAllGlobals())
    expect(fetchMock.mock.calls[0][0]).toContain('code=eq.10000007&')
  })
})
