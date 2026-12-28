import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../../src/App.jsx'
import { LANG_KEY } from '../../src/lib/locale.jsx'
import { createAdminApi } from '../../src/features/admin/adminApi.js'
import { PRODUCTS } from '../fixtures/products.js'
import { renderApp } from './helpers.jsx'
import { draftRow, fakeApi, renderAdmin } from './adminHelpers.jsx'

vi.mock('../../src/features/admin/browserOcr.js', () => ({
  read: vi.fn(async () => ({ text: '250 soles. Dragon Ball Z 3 álbum. Navarrete original. (Cod. DB1082)', confidence: 88 })),
}))
vi.mock('../../src/features/admin/browserImages.js', () => ({ md5OfFile: vi.fn(async () => '3f9a1c2b00000000') }))

const LIST = [
  { id: 'c1', title_es: 'Mica protectora', title_en: 'Protective sleeve', conditions_es: 'Por compras desde S/ 100', conditions_en: null, image_url: 'https://x.test/m.webp', sort_order: 0, is_active: true, product: null },
  { id: 'c2', title_es: 'Sobre sorpresa', title_en: null, conditions_es: '', image_url: null, sort_order: 1, is_active: true, product: { id: 'p', code: 'PK0001', title: 'Sobre' } },
  { id: 'c3', title_es: 'Cortesía oculta', conditions_es: '', image_url: null, sort_order: 2, is_active: false, product: null },
]
const open = (path, courtesies = LIST) => render(
  <MemoryRouter initialEntries={[path]}><App catalog={{ products: PRODUCTS, loading: false, error: null }} courtesies={courtesies} /></MemoryRouter>,
)

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

describe('/politicas#cortesias', () => {
  it('el hash activa la pestaña, baja a ella y muestra solo las activas', async () => {
    const scroll = vi.fn()
    const before = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = scroll
    open('/politicas#cortesias')
    expect(await screen.findByRole('tab', { name: 'Cortesías' }, { timeout: 5000 })).toHaveAttribute('aria-selected', 'true')
    const cards = screen.getAllByTestId('courtesy-card')
    expect(cards).toHaveLength(2)
    expect(cards[0]).toHaveTextContent('Mica protectora')
    expect(cards[0]).toHaveTextContent('Por compras desde S/ 100')
    expect(cards[0].querySelector('img')).toHaveAttribute('src', 'https://x.test/m.webp')
    expect(within(cards[1]).getByTestId('courtesy-placeholder')).toBeInTheDocument()
    expect(screen.queryByText('Cortesía oculta')).toBeNull()
    expect(screen.getByRole('heading', { name: 'Condiciones generales' })).toBeInTheDocument()
    await waitFor(() => expect(scroll.mock.contexts).toContain(screen.getByRole('tablist')))
    // elegir otra pestaña no mueve la página
    scroll.mockClear()
    await userEvent.click(screen.getByRole('tab', { name: 'Preventas' }))
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    expect(scroll.mock.contexts).not.toContain(screen.getByRole('tablist'))
    Element.prototype.scrollIntoView = before
  })

  it('la lupa abre la foto en el visor y se cierra con × y Escape; sin foto no hay lupa', async () => {
    open('/politicas#cortesias')
    const [withPhoto, without] = await screen.findAllByTestId('courtesy-card', {}, { timeout: 5000 })
    const zoom = within(withPhoto).getByRole('button', { name: 'Ampliar imagen de Mica protectora' })
    expect(within(without).queryByRole('button')).toBeNull()
    await userEvent.click(zoom)
    const viewer = screen.getByTestId('image-viewer')
    expect(within(viewer).getByRole('img')).toHaveAttribute('src', 'https://x.test/m.webp')
    await userEvent.click(within(viewer).getByRole('button', { name: 'Cerrar imagen ampliada' }))
    expect(screen.queryByTestId('image-viewer')).toBeNull()
    await userEvent.click(zoom)
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByTestId('image-viewer')).toBeNull()
    fireEvent.error(withPhoto.querySelector('img'))
    expect(within(withPhoto).queryByRole('button')).toBeNull()
  })

  it('una foto que ya no existe pasa a la carita, sin imagen rota', async () => {
    open('/politicas#cortesias')
    const card = (await screen.findAllByTestId('courtesy-card', {}, { timeout: 5000 }))[0]
    fireEvent.error(card.querySelector('img'))
    expect(card.querySelector('img')).toBeNull()
    expect(within(card).getByTestId('courtesy-placeholder')).toBeInTheDocument()
  })

  it('en inglés usa la traducción y, si falta, el español', async () => {
    localStorage.setItem(LANG_KEY, JSON.stringify('en'))
    open('/politicas#cortesias')
    const cards = await screen.findAllByTestId('courtesy-card', {}, { timeout: 5000 })
    expect(cards[0]).toHaveTextContent('Protective sleeve')
    expect(cards[0]).toHaveTextContent('Por compras desde S/ 100')
  })

  it('sin cortesías activas: estado vacío limpio', async () => {
    open('/politicas#cortesias', [LIST[2]])
    expect(await screen.findByTestId('courtesies-empty', {}, { timeout: 5000 })).toHaveTextContent('Por ahora no hay cortesías disponibles')
    expect(screen.queryByTestId('courtesy-card')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('Accesos a Cortesías', () => {
  it('barra de la portada, entre el título "Explora tu vitrina" y las tarjetas; ausente al buscar', async () => {
    const { unmount } = open('/')
    const strip = screen.getByTestId('courtesy-strip')
    expect(strip).toHaveAttribute('href', '/politicas#cortesias')
    expect(screen.getByTestId('courtesy-strip-text').textContent).toBe('¡Elige tu cortesía GRATIS, por compras mayores de 40 soles!')
    expect(strip.textContent.match(/GRATIS/g)).toHaveLength(1)
    expect(strip).not.toHaveTextContent('Desde')
    // un solo ícono de regalo a la izquierda: sin ojitos ni viñeta
    expect(strip).not.toHaveTextContent('^')
    expect(strip.querySelector('.vv-courtesy-ping')).toBeNull()
    expect(screen.getByTestId('courtesy-gift').querySelectorAll('svg')).toHaveLength(1)
    expect(screen.getByTestId('courtesy-gift')).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByTestId('courtesy-strip-cta').textContent.trim()).toBe('VER CONDICIONES')
    const explore = screen.getByTestId('explore')
    expect(explore).toContainElement(strip)
    const title = within(explore).getByRole('heading', { name: 'EXPLORA TU VITRINA' })
    expect(title.compareDocumentPosition(strip) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(strip.compareDocumentPosition(screen.getByTestId('explore-grid')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await userEvent.click(strip)
    expect(await screen.findByRole('tab', { name: 'Cortesías' }, { timeout: 5000 })).toHaveAttribute('aria-selected', 'true')
    unmount()
    open('/?q=dragon')
    expect(screen.queryByTestId('courtesy-strip')).toBeNull()
  })

  it('barra en inglés: la misma frase, con FREE resaltado una sola vez', () => {
    localStorage.setItem(LANG_KEY, JSON.stringify('en'))
    open('/')
    expect(screen.getByTestId('courtesy-strip-text').textContent).toBe('Choose your FREE gift, on orders over $11 USD!')
    expect(screen.getByTestId('courtesy-strip-text').querySelector('mark')).toHaveTextContent('FREE')
    expect(screen.getByTestId('courtesy-strip-cta').textContent.trim()).toBe('SEE CONDITIONS')
  })

  it('sin cortesías activas la franja se oculta; el footer y la pestaña siguen', async () => {
    open('/', [LIST[2]])
    expect(screen.getByTestId('explore')).toBeInTheDocument()
    expect(screen.queryByTestId('courtesy-strip')).toBeNull()
    await userEvent.click(within(screen.getByRole('contentinfo')).getByRole('link', { name: 'Política de cortesías' }))
    expect(await screen.findByRole('tab', { name: 'Cortesías' }, { timeout: 5000 })).toHaveAttribute('aria-selected', 'true')
  })

  it('footer: "Política de cortesías" en Información de la empresa', () => {
    renderApp('/')
    const link = within(screen.getByTestId('footer-company')).getByRole('link', { name: 'Política de cortesías' })
    expect(link).toHaveAttribute('href', '/politicas#cortesias')
  })
})

describe('/admin → Cortesías', () => {
  const setup = async (overrides = {}) => {
    const api = fakeApi({ listCourtesies: vi.fn(async () => structuredClone(LIST)), ...overrides })
    renderAdmin('/admin/promos/cortesias', { api })
    await screen.findByTestId('courtesy-row-0', {}, { timeout: 5000 })
    return api
  }
  const row = (i) => within(screen.getByTestId(`courtesy-row-${i}`))

  it('lista activas e inactivas, ligadas e independientes', async () => {
    await setup()
    expect(screen.getByRole('link', { name: 'Cortesías' })).toHaveAttribute('href', '/admin/promos/cortesias')
    expect(screen.getByTestId('courtesy-row-0')).toHaveTextContent('Independiente')
    expect(screen.getByTestId('courtesy-row-1')).toHaveTextContent('Ligada a PK0001')
    expect(screen.getByTestId('courtesy-row-2')).toHaveTextContent('Inactiva')
  })

  it('crea con imagen y al final del orden', async () => {
    const api = await setup()
    const form = within(screen.getByRole('form', { name: 'Nueva cortesía' }))
    const file = new File(['x'], 'm.png', { type: 'image/png' })
    await userEvent.type(form.getByLabelText('Título'), 'Póster')
    await userEvent.type(form.getByLabelText('Condiciones'), 'Uno por pedido')
    fireEvent.change(form.getByTestId('courtesy-file'), { target: { files: [file] } })
    await userEvent.click(form.getByRole('button', { name: 'Crear cortesía' }))
    await waitFor(() => expect(api.createCourtesy).toHaveBeenCalledWith(expect.objectContaining({ title_es: 'Póster', conditions_es: 'Uno por pedido', is_active: true, sort_order: 3 }), file))
    expect(await screen.findByTestId('courtesy-row-3')).toHaveTextContent('Póster')
    expect(form.getByLabelText('Título')).toHaveValue('')
  })

  it('edita, desactiva, reordena y elimina', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const api = await setup()
    await userEvent.click(row(0).getByRole('button', { name: 'Editar' }))
    const title = row(0).getByLabelText('Título')
    await userEvent.clear(title)
    await userEvent.type(title, 'Mica A4')
    await userEvent.click(row(0).getByRole('button', { name: 'Guardar cortesía' }))
    await waitFor(() => expect(row(0).getByText('Mica A4')).toBeInTheDocument())

    await userEvent.click(row(0).getByRole('button', { name: 'Desactivar' }))
    await waitFor(() => expect(api.updateCourtesy).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'c1' }), { is_active: false }))
    expect(await row(0).findByRole('button', { name: 'Activar' })).toBeInTheDocument()

    await userEvent.click(row(1).getByRole('button', { name: 'Subir Sobre sorpresa' }))
    await waitFor(() => expect(api.reorderCourtesies).toHaveBeenCalledWith([{ id: 'c2', sort_order: 0 }, { id: 'c1', sort_order: 1 }]))
    await waitFor(() => expect(screen.getByTestId('courtesy-row-0')).toHaveTextContent('Sobre sorpresa'))

    await userEvent.click(row(2).getByRole('button', { name: 'Eliminar' }))
    await waitFor(() => expect(api.deleteCourtesy).toHaveBeenCalledWith(expect.objectContaining({ id: 'c3' })))
    await waitFor(() => expect(screen.queryByTestId('courtesy-row-2')).toBeNull())
  })

  it('si guardar falla, avisa y no pierde lo escrito', async () => {
    await setup({ createCourtesy: vi.fn(async () => { throw new Error('sin red') }) })
    const form = within(screen.getByRole('form', { name: 'Nueva cortesía' }))
    await userEvent.type(form.getByLabelText('Título'), 'Póster')
    await userEvent.click(form.getByRole('button', { name: 'Crear cortesía' }))
    expect(await form.findByRole('alert')).toHaveTextContent('sin red')
    expect(form.getByLabelText('Título')).toHaveValue('Póster')
  })
})

describe('Editor de producto: cortesía y etiqueta', () => {
  const OFF = { enabled: false, conditions_es: '', conditions_en: '' }
  const rows = () => [
    draftRow({ code: 'DB1082', status: 'published', stock: 5, courtesy: OFF }),
    draftRow({ code: 'PK0001', status: 'published', stock: 5, courtesy: { ...OFF, enabled: true, conditions_es: 'Regalo' } }),
  ]
  const edit = async (code, overrides = {}) => {
    const api = fakeApi({ listAll: vi.fn(async () => rows()), ...overrides })
    renderAdmin('/admin/catalogo/productos', { api })
    const row = within(await screen.findByTestId(`row-${code}`, {}, { timeout: 5000 }))
    await userEvent.click(row.getByRole('button', { name: 'Editar' }))
    return { api, row }
  }

  it('la lista marca "Cortesía" solo en los etiquetados y el aviso sigue al guardar', async () => {
    const { api, row } = await edit('DB1082')
    expect(row.queryByText('Cortesía')).toBeNull()
    expect(within(screen.getByTestId('row-PK0001')).getByText('Cortesía')).toBeInTheDocument()
    await userEvent.click(row.getByRole('switch', { name: 'Mostrar en Cortesías' }))
    await userEvent.type(row.getByLabelText('Condiciones de la cortesía (opcional)'), 'Uno por persona')
    await userEvent.click(row.getByRole('button', { name: 'Guardar cambios' }))
    await waitFor(() => expect(api.saveProduct).toHaveBeenCalled())
    expect(api.saveProduct.mock.calls[0][1].courtesy).toEqual({ enabled: true, conditions_es: 'Uno por persona', conditions_en: '' })
    expect(await row.findByText('Cortesía')).toBeInTheDocument()
  })

  it('si el producto se guarda pero la cortesía no, lo dice', async () => {
    const { row } = await edit('PK0001', { saveProduct: vi.fn(async (id, p) => ({ ...p, id, courtesy_error: 'El producto se guardó, pero su cortesía no: sin red' })) })
    await userEvent.click(row.getByRole('button', { name: 'Guardar cambios' }))
    expect(await row.findByText(/su cortesía no: sin red/)).toBeInTheDocument()
  })

  it('etiquetas: automática con color, varias propias en orden y vista previa', async () => {
    const { api, row } = await edit('DB1082')
    const shown = () => within(row.getByTestId('badge-preview')).queryAllByTestId('price-badge').map((b) => b.textContent)
    expect(shown()).toEqual(['Quedan 5'])
    await userEvent.click(within(row.getByRole('radiogroup', { name: 'Color de la etiqueta automática' })).getByRole('radio', { name: 'Azul marino' }))
    await userEvent.click(row.getByRole('button', { name: '+ Agregar etiqueta' }))
    await userEvent.type(row.getByLabelText('Texto de la etiqueta 1'), 'Último lote')
    await userEvent.click(row.getByRole('button', { name: '+ Agregar etiqueta' }))
    await userEvent.type(row.getByLabelText('Texto de la etiqueta 2'), 'NUEVO')
    await userEvent.click(within(row.getByRole('radiogroup', { name: 'Color de la etiqueta 2' })).getByRole('radio', { name: 'Verde menta' }))
    await userEvent.click(row.getByRole('button', { name: 'Subir la etiqueta 2' }))
    expect(shown()).toEqual(['Quedan 5', 'NUEVO', 'Último lote'])
    await userEvent.click(row.getByRole('switch', { name: /Mostrar la automática/ }))
    expect(shown()).toEqual(['NUEVO', 'Último lote'])
    await userEvent.click(row.getByRole('button', { name: 'Guardar cambios' }))
    await waitFor(() => expect(api.saveProduct.mock.calls[0][1]).toMatchObject({
      show_auto_badge: false,
      auto_badge_variant: 'navy_solid',
      custom_badges: [{ text_es: 'NUEVO', text_en: '', variant: 'mint_green' }, { text_es: 'Último lote', text_en: '', variant: 'teal_solid' }],
    }))
  })

  it('un producto nuevo también puede nacer como cortesía', async () => {
    const api = fakeApi()
    renderAdmin('/admin/catalogo/nuevo', { api })
    fireEvent.change(await screen.findByTestId('file-input', {}, { timeout: 5000 }), { target: { files: [new File(['x'], 'a.jpg', { type: 'image/jpeg' })] } })
    await userEvent.click(await screen.findByRole('switch', { name: 'Mostrar en Cortesías' }, { timeout: 5000 }))
    await userEvent.click(screen.getByRole('button', { name: 'Guardar borrador' }))
    await waitFor(() => expect(api.createProduct).toHaveBeenCalledWith(expect.objectContaining({ courtesy: { enabled: true, conditions_es: '', conditions_en: '' } }), 'draft'))
  })
})

describe('adminApi: sincronización con public.courtesies', () => {
  /** Cliente falso: `existing` es la cortesía ligada que ya hay. */
  function client({ existing = null, courtesyError = null } = {}) {
    const calls = []
    const storage = []
    const from = (table) => {
      const q = { table, ops: [] }
      calls.push(q)
      const has = (n) => q.ops.find(([k]) => k === n)
      const result = () => {
        if (table === 'products') return { data: has('select') && !has('single') ? [{ id: 'p1', code: 'A' }, { id: 'p2', code: 'B' }] : { id: 'p1', title: 'Álbum', images: [{ full: 'https://x.test/products/A/a-full.webp' }] }, error: null }
        if (courtesyError) return { data: null, error: { message: courtesyError } }
        if (has('maybeSingle')) return { data: existing, error: null }
        if (has('insert') || has('update')) return { data: { id: 'c1', ...existing, ...(has('insert') ?? has('update'))[1] }, error: null }
        if (has('limit')) return { data: [{ sort_order: 4 }], error: null }
        return { data: existing ? [existing] : [], error: null }
      }
      const proxy = new Proxy({}, { get: (_t, p) => (p === 'then' ? (ok, no) => Promise.resolve(result()).then(ok, no) : (...a) => { q.ops.push([p, ...a]); return proxy }) })
      return proxy
    }
    const bucket = {
      upload: async (path) => { storage.push(['upload', path]); return { error: null } },
      remove: async (paths) => { storage.push(['remove', paths]); return { error: null } },
      getPublicUrl: (path) => ({ data: { publicUrl: `https://x.test/storage/v1/object/public/catalog/${path}` } }),
    }
    const write = (name) => calls.filter((c) => c.table === 'courtesies').flatMap((c) => c.ops).find(([n]) => n === name)?.[1]
    return { api: createAdminApi({ from, storage: { from: () => bucket } }, { toWebpVariants: async () => ({ full: 'F' }), randomId: () => 'new' }), calls, storage, write }
  }
  const ON = { enabled: true, conditions_es: 'Uno por persona', conditions_en: '' }
  const OFF = { ...ON, enabled: false }

  it('encendida sin fila: la crea ligada, activa y al final', async () => {
    const { api, write, calls } = client()
    const saved = await api.saveProduct('p1', { title: 'Álbum', courtesy: ON }, {})
    expect(write('insert')).toMatchObject({ product_id: 'p1', is_active: true, title_es: 'Álbum', conditions_es: 'Uno por persona', sort_order: 5 })
    expect(saved.courtesy).toEqual(ON)
    // la cortesía nunca viaja en la fila del producto
    expect(calls[0].ops.find(([n]) => n === 'update')[1]).toEqual({ title: 'Álbum', admin_edited: true })
  })

  it('encendida con fila inactiva: la reactiva sin duplicar', async () => {
    const { api, write } = client({ existing: { id: 'c1', is_active: false, title_es: 'Álbum', image_url: null } })
    await api.saveProduct('p1', { title: 'Álbum', courtesy: ON }, {})
    expect(write('insert')).toBeUndefined()
    expect(write('update')).toMatchObject({ is_active: true })
  })

  it('apagada: solo is_active = false, sin borrar ni tocar el producto', async () => {
    const { api, write } = client({ existing: { id: 'c1', is_active: true, title_es: 'Álbum' } })
    await api.saveProduct('p1', { title: 'Álbum', courtesy: OFF }, { courtesy: ON })
    expect(write('update')).toEqual({ is_active: false })
    expect(write('delete')).toBeUndefined()
  })

  it('sin cortesía antes ni ahora: no consulta la tabla', async () => {
    const { api, calls } = client()
    await api.saveProduct('p1', { title: 'Álbum', courtesy: OFF }, { courtesy: OFF })
    expect(calls.map((c) => c.table)).toEqual(['products'])
  })

  it('si la cortesía falla, el producto queda guardado y se avisa', async () => {
    const { api } = client({ courtesyError: 'sin red' })
    const saved = await api.createProduct({ title: 'Álbum', courtesy: ON }, 'draft')
    expect(saved.id).toBe('p1')
    expect(saved.courtesy_error).toContain('sin red')
  })

  it('listAll suma a cada producto el estado de su cortesía', async () => {
    const { api } = client({ existing: { id: 'c1', product_id: 'p1', is_active: true, conditions_es: 'X' } })
    const rows = await api.listAll()
    expect(rows.map((r) => r.courtesy.enabled)).toEqual([true, false])
  })

  it('cambiar la foto propia borra la anterior; la foto del producto nunca se borra', async () => {
    const own = 'https://x.test/storage/v1/object/public/catalog/courtesies/old.webp'
    const a = client({ existing: { id: 'c1' } })
    await a.api.updateCourtesy({ id: 'c1', image_url: own }, { title_es: 'A' }, {})
    expect(a.storage).toEqual([['upload', 'courtesies/new.webp'], ['remove', ['courtesies/old.webp']]])
    const b = client()
    await b.api.deleteCourtesy({ id: 'c1', image_url: 'https://x.test/storage/v1/object/public/catalog/products/A/a-full.webp' })
    expect(b.storage).toEqual([])
  })
})
