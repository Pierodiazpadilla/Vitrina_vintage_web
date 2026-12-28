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
  it('se ve apenas abre la página, editable y con su nota', async () => {
    renderAdmin('/admin/catalogo/nuevo', { api: fakeApi() })
    await screen.findByTestId('file-input', {}, { timeout: 5000 })
    await waitFor(() => expect(codeField()).toHaveValue('10000007'))
    expect(codeField()).not.toHaveAttribute('readonly')
    expect(screen.getByText('Generado automáticamente (puedes escribir otro: letras, números y guiones)')).toBeInTheDocument()
  })

  it('sin tocarlo se guarda el generado, sin consultar duplicados de más', async () => {
    const api = fakeApi()
    await newProduct(api)
    api.findDuplicates.mockClear()
    await userEvent.click(screen.getByRole('button', { name: 'Guardar borrador' }))
    await waitFor(() => expect(api.createProduct).toHaveBeenCalledWith(expect.objectContaining({ code: '10000007' }), 'draft'))
    expect(api.uploadImages.mock.calls[0][0]).toBe('10000007')
    expect(api.findDuplicates).not.toHaveBeenCalled()
  })

  const retype = async (text) => {
    await userEvent.clear(codeField())
    if (text) await userEvent.type(codeField(), text)
  }
  const saveDraft = () => userEvent.click(screen.getByRole('button', { name: 'Guardar borrador' }))

  it('se puede cambiar: recorta espacios y crea el producto y sus fotos con ese código', async () => {
    const api = fakeApi()
    await newProduct(api)
    await retype(' 20001234 ')
    await saveDraft()
    await waitFor(() => expect(api.createProduct).toHaveBeenCalledWith(expect.objectContaining({ code: '20001234' }), 'draft'))
    expect(api.uploadImages.mock.calls[0][0]).toBe('20001234')
  })

  it.each(['', 'AB', 'DB 1082', 'DB_1', 'DB--1'])('«%s» no es válido: avisa y no guarda', async (text) => {
    const api = fakeApi()
    await newProduct(api)
    await retype(text)
    expect(codeField()).toHaveAttribute('aria-invalid', 'true')
    await saveDraft()
    expect(screen.getAllByText('El código admite de 3 a 32 letras, números o guiones, sin espacios ni símbolos.').length).toBeGreaterThan(1)
    expect(api.uploadImages).not.toHaveBeenCalled()
    expect(api.createProduct).not.toHaveBeenCalled()
  })

  it('un código repetido se avisa antes de subir las fotos', async () => {
    const api = fakeApi({ findDuplicates: vi.fn(async ({ code }) => (code === '20001234' ? [draftRow({ code })] : [])) })
    await newProduct(api)
    await retype('20001234')
    await saveDraft()
    expect(await screen.findByText('Ya existe otro producto con el código 20001234. Escribe uno distinto.')).toBeInTheDocument()
    expect(api.uploadImages).not.toHaveBeenCalled()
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
  const open = async (status, code = 'DB1082') => {
    const api = fakeApi({ listAll: vi.fn(async () => [draftRow({ code, status })]) })
    renderAdmin('/admin/catalogo/productos', { api })
    const row = await screen.findByTestId(`row-${code}`, {}, { timeout: 5000 })
    await userEvent.click(within(row).getByRole('button', { name: 'Editar' }))
    return api
  }
  const save = () => userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
  const retype = async (text) => {
    await userEvent.clear(codeField())
    await userEvent.type(codeField(), text)
  }
  afterEach(() => vi.restoreAllMocks())

  it('borrador: se cambia sin confirmación y queda en mayúsculas', async () => {
    const confirm = vi.spyOn(window, 'confirm')
    const api = await open('draft')
    await retype('vr-2001')
    await save()
    await waitFor(() => expect(api.saveProduct).toHaveBeenCalledWith('id-DB1082', expect.objectContaining({ code: 'VR-2001' }), expect.objectContaining({ code: 'DB1082' })))
    expect(confirm).not.toHaveBeenCalled()
  })

  it('publicado: pide confirmación con las consecuencias; al cancelar no guarda', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    const api = await open('published')
    await retype('VR-2001')
    await save()
    expect(confirm.mock.calls[0][0]).toMatch(/\/p\/DB1082 dejará de funcionar.*carritos.*pedidos anteriores conservan/)
    expect(api.saveProduct).not.toHaveBeenCalled()
    await save()
    await waitFor(() => expect(api.saveProduct).toHaveBeenCalledTimes(1))
  })

  it('un código antiguo con otro formato no se marca como error ni pide confirmación si no se toca', async () => {
    const confirm = vi.spyOn(window, 'confirm')
    const api = await open('published', 'COD. PK1500')
    expect(codeField()).not.toHaveAttribute('aria-invalid')
    await save()
    await waitFor(() => expect(api.saveProduct).toHaveBeenCalled())
    expect(confirm).not.toHaveBeenCalled()
  })

  it('Revisión rápida: también se puede cambiar', async () => {
    const api = fakeApi({ listDrafts: vi.fn(async () => [draftRow({ code: 'TMP-3F9A1C2B', license_type: 'original' })]) })
    renderAdmin('/admin/catalogo/revision', { api })
    await screen.findByRole('textbox', { name: /Código/ }, { timeout: 5000 })
    await retype('DB-77')
    await userEvent.click(screen.getByRole('button', { name: 'Aprobar y siguiente' }))
    await waitFor(() => expect(api.publish).toHaveBeenCalledWith('id-TMP-3F9A1C2B', expect.objectContaining({ code: 'DB-77' }), expect.objectContaining({ code: 'TMP-3F9A1C2B' })))
  })
})

describe('adminApi: errores de la base en español', () => {
  const failing = (error) => createAdminApi({ from: () => {
    const chain = new Proxy({}, { get: (_t, prop) => (prop === 'then' ? (ok) => Promise.resolve({ data: null, error }).then(ok) : () => chain) })
    return chain
  } })
  it('23505 → código repetido; licencia que ya no existe → lo explica', async () => {
    await expect(failing({ code: '23505', message: 'duplicate key' }).createProduct({ title: 'x', code: '20001234' }))
      .rejects.toThrow('Ya existe otro producto con ese código.')
    await expect(failing({ code: '23503', message: 'violates foreign key constraint "products_license_type_fkey"' }).createProduct({ title: 'x', license_type: 'edicion' }))
      .rejects.toThrow('ya no existe en el gestor')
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

  it('el UPDATE lleva el código solo si cambió, limpio y válido', async () => {
    const c = client()
    const api = createAdminApi(c)
    await api.saveProduct('x', { ...row, code: ' otro-1 ' }, row)
    await api.publish('x', { ...row, code: 'OTRO-1' }, row)
    expect(c.sent.map(([, patch]) => patch.code)).toEqual(['OTRO-1', 'OTRO-1'])
    await expect(api.saveProduct('x', { ...row, code: 'A B' }, row)).rejects.toThrow('sin espacios')
    expect(c.sent).toHaveLength(2)
    const old = { ...row, code: '(COD. VR1679)' }
    await api.saveProduct('x', old, old)
    await api.publish('x', row, row)
    for (const [, patch] of c.sent.slice(2)) {
      expect(patch).not.toHaveProperty('code')
      expect(patch).not.toHaveProperty('code_is_temp')
    }
  })

  it('editar en el gestor nunca manda el slug', async () => {
    const c = client()
    await createAdminApi(c).updateTaxon('category', 'c1', { name_es: 'DRAGON BALL', slug: 'otro', sort_order: '3' })
    expect(c.sent[0][1]).toMatchObject({ name_es: 'DRAGON BALL', sort_order: 3 })
    expect(c.sent[0][1]).not.toHaveProperty('slug')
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
