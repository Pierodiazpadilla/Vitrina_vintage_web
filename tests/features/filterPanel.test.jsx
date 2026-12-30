// Panel "Filtros": la tienda lo dibuja desde el gestor, y /admin lo edita y asigna sus subfiltros a los productos.
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from './helpers.jsx'
import { PANEL_TAXONOMY, draftRow, fakeApi, renderAdmin } from './adminHelpers.jsx'
import { fetchFilterPanel } from '../../src/lib/filterPanel.js'
import { PRODUCTS } from '../fixtures/products.js'

vi.mock('../../src/features/admin/browserOcr.js', () => ({ read: vi.fn(async () => ({ text: '250 soles. Dragon Ball Z 3 álbum. original (Cod. DB1082)', confidence: 88 })) }))
vi.mock('../../src/features/admin/browserImages.js', () => ({ md5OfFile: vi.fn(async () => '3f9a1c2b00000000') }))

afterEach(() => { localStorage.clear(); vi.restoreAllMocks() })

const aside = () => screen.getByRole('complementary', { name: 'Filtros' })
const groupNames = () => within(aside()).getAllByRole('group').map((g) => g.querySelector('legend').textContent)
const labels = (name) => within(within(aside()).getByRole('group', { name })).getAllByRole('checkbox').map((c) => c.closest('label').querySelector('span').textContent)
const cards = () => within(screen.getByTestId('catalog-results')).getAllByTestId(/^card-/).map((el) => el.dataset.testid.slice(5))

const withEdits = (groupEdits = {}, filterEdits = {}) => ({
  groups: PANEL_TAXONOMY.groups.map((g) => ({ ...g, ...groupEdits[g.slug] })),
  filters: PANEL_TAXONOMY.filters.map((f) => ({ ...f, ...filterEdits[f.id] })),
})
const products = [
  { ...PRODUCTS[0], code: 'NAV1', license_type: 'licenciado', filter_ids: ['f-nav'], tags: ['sellado'], status: 'published' },
  { ...PRODUCTS[0], code: 'PAN1', license_type: 'licenciado', filter_ids: ['f-pan'], tags: [], status: 'published' },
  { ...PRODUCTS[0], code: 'SIN1', license_type: 'licenciado', filter_ids: [], tags: [], status: 'published' },
  { ...PRODUCTS[0], code: 'ORI1', license_type: 'original', filter_ids: ['f-holo'], tags: [], status: 'published' },
]

describe('tienda', () => {
  it('sin red: la estructura inicial, sin Época ni la lista de años', () => {
    renderApp('/')
    expect(groupNames()).toEqual(['OCASIÓN', 'Precio (S/)', 'Categorías', 'Edición', 'Año', 'Estado'])
    expect(labels('Edición')).toEqual(['Original', 'Licenciado', 'Remasterizado', 'Sin Licencia'])
    expect(labels('OCASIÓN')).toEqual(['PREVENTAS', 'OFERTAS'])
    expect(within(aside()).queryByRole('combobox')).toBeNull()
    expect(within(aside()).queryByText('Época')).toBeNull()
  })

  it('grupos, nombres y orden salen del gestor tal como están escritos; lo oculto no aparece', () => {
    renderApp('/', { products, filterPanel: withEdits({ licencia: { name_es: 'eDICIÓN', sort_order: 1 }, precio: { in_panel: false }, tipo: { name_es: 'TIPO de carta' } }, { 'f-remaster': { in_panel: false }, 'f-original': { name_es: 'oRIGINAL' } }) })
    expect(groupNames()).toEqual(['eDICIÓN', 'Categoría', 'Año', 'Estado', 'Compra', 'TIPO de carta'])
    expect(labels('eDICIÓN')).toEqual(['Sin Licencia', 'oRIGINAL', 'Edición', 'Licenciado', 'Navarrete', 'Panini'])
    expect(aside().innerHTML).not.toMatch(/uppercase|capitalize/)
  })

  it('OFERTAS sale del panel; una campaña con nombre propio lo reemplaza y apagada lo quita', () => {
    const view = (settings) => { const { unmount } = renderApp('/', { products, settings }); const l = labels('OCASIÓN'); unmount(); return l }
    expect(view({ promo_section_title_es: 'Ofertas' })).toEqual(['PREVENTAS', 'OFERTAS'])
    expect(view({ promo_section_title_es: 'Navidad' })).toEqual(['PREVENTAS', 'Navidad'])
    expect(view({ promo_section_enabled: false })).toEqual(['PREVENTAS'])
  })

  it('en inglés: OCCASION, PREORDERS, DEALS y Categories', () => {
    localStorage.setItem('vv:lang:v1', JSON.stringify('en'))
    renderApp('/')
    const names = within(screen.getByRole('complementary')).getAllByRole('group').map((g) => g.querySelector('legend').textContent)
    expect(names.slice(0, 3)).toEqual(['OCCASION', 'Price (S/)', 'Categories'])
    expect(within(screen.getByRole('complementary')).getByRole('checkbox', { name: /^PREORDERS/ })).toBeInTheDocument()
    expect(within(screen.getByRole('complementary')).getByRole('checkbox', { name: /^DEALS/ })).toBeInTheDocument()
  })

  it('todos los contadores van en negrita y alineados, también subfiltros y grupos propios', () => {
    renderApp('/', { products, filterPanel: withEdits() })
    const boxes = within(aside()).getAllByRole('checkbox')
    const counts = within(aside()).getAllByTestId('filter-count')
    expect(counts).toHaveLength(boxes.length)
    for (const c of counts) {
      expect(c).toHaveClass('font-bold', 'tabular-nums')
      expect(c.previousElementSibling).not.toHaveClass('font-bold')
    }
    expect(within(within(aside()).getByTestId('subcats-licenciado')).getAllByTestId('filter-count')).toHaveLength(2)
    expect(within(within(aside()).getByRole('group', { name: 'Tipo' })).getAllByTestId('filter-count').length).toBeGreaterThan(0)
  })

  it('subfiltros anidados: marcar uno restringe aunque el padre esté marcado', async () => {
    renderApp('/?orig=licenciado', { products, filterPanel: withEdits() })
    expect(cards().sort()).toEqual(['NAV1', 'PAN1', 'SIN1'])
    const subs = within(aside()).getByTestId('subcats-licenciado')
    expect(within(subs).getAllByRole('checkbox').map((c) => c.closest('label').textContent)).toEqual(['Navarrete1', 'Panini1'])
    await userEvent.click(within(subs).getByRole('checkbox', { name: /Navarrete/ }))
    expect(cards()).toEqual(['NAV1'])
    expect(within(aside()).getByRole('checkbox', { name: /^Licenciado/ })).toBeChecked()
    expect(decodeURIComponent(screen.getByTestId('location').textContent)).toBe('/?orig=licenciado&f=licencia.licenciado-navarrete')
    await userEvent.click(within(subs).getByRole('checkbox', { name: /Panini/ }))
    expect(cards().sort()).toEqual(['NAV1', 'PAN1'])
    await userEvent.click(within(aside()).getByRole('checkbox', { name: /^Licenciado/ }))
    expect(screen.getByTestId('location').textContent).toBe('/')
  })

  it('un grupo oculto sigue atendiendo sus enlaces y su chip lleva el nombre del gestor', () => {
    renderApp('/?era=retro', { filterPanel: withEdits({}, { 'f-retro': { name_es: 'rETRO' } }) })
    expect(within(aside()).queryByRole('group', { name: 'Época' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Quitar filtro rETRO' })).toBeInTheDocument()
    expect(cards()).toContain('DB1082')
  })

  it('la ficha conserva las etiquetas de opciones y grupos ocultos', () => {
    renderApp('/p/NAV1', { products, filterPanel: withEdits({ licencia: { in_panel: false }, estado: { in_panel: false } }, { 'f-lic': { in_panel: false, name_es: 'LICENCIADO oficial' }, 'f-sellado': { in_panel: false, name_es: 'sELLADO' } }) })
    expect(screen.getAllByText('LICENCIADO oficial').length).toBeGreaterThan(0)
    expect(screen.getAllByText('sELLADO').length).toBeGreaterThan(0)
  })

  it('fetchFilterPanel lee grupos y opciones activas; con error lanza (queda el caché)', async () => {
    const calls = []
    const client = (error = null) => ({
      from: (table) => {
        const q = { select: () => q, eq: (...a) => { calls.push([table, ...a]); return q }, order: async () => ({ data: PANEL_TAXONOMY[table === 'filter_groups' ? 'groups' : 'filters'], error }) }
        return q
      },
    })
    const data = await fetchFilterPanel(client())
    expect(calls).toEqual([['catalog_filters', 'is_active', true]])
    expect(data.groups).toHaveLength(8)
    await expect(fetchFilterPanel(client({ message: 'sin tabla' }))).rejects.toThrow('sin tabla')
    expect(await fetchFilterPanel(null)).toBeNull()
  })
})

const USAGE = [
  { id: 1, license_type: 'licenciado', tags: ['sellado'], filter_ids: ['f-nav'], year: 1996, category: 'futbol' },
  { id: 2, license_type: 'original', tags: [], filter_ids: ['f-holo-oro'], year: null, category: 'futbol' },
]
async function openPanel(overrides = {}) {
  const api = fakeApi({ listTaxonomy: vi.fn(async () => structuredClone(PANEL_TAXONOMY)), listFilterUsage: vi.fn(async () => USAGE), ...overrides })
  renderAdmin('/admin/catalogo/categorias', { api })
  await userEvent.click(await screen.findByRole('button', { name: 'Panel de filtros' }, { timeout: 5000 }))
  await waitFor(() => expect(api.listFilterUsage).toHaveBeenCalled())
  await screen.findAllByText(/1 producto/)
  return api
}
const row = (kind, slug) => within(screen.getByTestId(`panel-${kind}-${slug}`))
const button = (name) => screen.getByRole('button', { name })

describe('/admin: Panel de filtros', () => {
  it('muestra los grupos en orden, también los ocultos, sin sumar pestañas al menú', async () => {
    await openPanel()
    expect(within(screen.getByRole('list', { name: 'Grupos del panel' })).getAllByRole('heading', { level: 2 }).map((h) => h.textContent.split(' · ')[0]))
      .toEqual(['Categoría', 'Licencia (¿Original?)', 'Época', 'Año', 'Estado', 'Compra', 'Precio', 'Tipo'])
    expect(button('Mostrar Época')).toBeInTheDocument()
    expect(button('Ocultar Año')).toBeInTheDocument()
    expect(row('group', 'categoria').getByText(/se editan en la pestaña Categorías/)).toBeInTheDocument()
    expect(within(screen.getByRole('navigation', { name: 'Subpestañas de Catálogo' })).getAllByRole('link')).toHaveLength(3)
  })

  it('eliminar: bloqueado si está en uso (opción, padre de un subfiltro usado o grupo); los del sistema no se eliminan', async () => {
    const api = await openPanel()
    for (const name of ['Sellado', 'Navarrete', 'Holográfico', 'Tipo', 'Licenciado']) expect(button(`Eliminar ${name}`)).toBeDisabled()
    expect(button('Eliminar Navarrete')).toHaveAttribute('title', expect.stringContaining('1 producto lo usa'))
    expect(screen.queryByRole('button', { name: 'Eliminar Época' })).toBeNull()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    await userEvent.click(button('Eliminar Panini'))
    await waitFor(() => expect(api.deleteTaxon).toHaveBeenCalledWith('filter', 'f-pan'))
    // un rango no se guarda en los productos: aunque tenga, se puede quitar
    expect(button('Eliminar 1990–1999')).toBeEnabled()
  })

  it('si no se pudo contar, nada se puede eliminar; si la base lo rechaza, se ve el motivo', async () => {
    const api = fakeApi({ listTaxonomy: vi.fn(async () => structuredClone(PANEL_TAXONOMY)), listFilterUsage: vi.fn(async () => { throw new Error('sin red') }) })
    renderAdmin('/admin/catalogo/categorias', { api })
    await userEvent.click(await screen.findByRole('button', { name: 'Panel de filtros' }, { timeout: 5000 }))
    expect(await screen.findByText(/No se pudo contar los productos \(sin red\)/)).toBeInTheDocument()
    expect(button('Eliminar Panini')).toBeDisabled()
  })

  it('ocultar y mostrar cambian in_panel, no is_active', async () => {
    const api = await openPanel()
    await userEvent.click(button('Mostrar Época'))
    await waitFor(() => expect(api.setTaxonFields).toHaveBeenCalledWith('group', 'g-era', { in_panel: true }))
    await waitFor(() => expect(button('Ocultar Sellado')).toBeEnabled())
    await userEvent.click(button('Ocultar Sellado'))
    await waitFor(() => expect(api.setTaxonFields).toHaveBeenCalledWith('filter', 'f-sellado', { in_panel: false }))
  })

  it('flechas de 44 px: reordenan su nivel y guardan solo lo que cambia', async () => {
    const api = await openPanel()
    const up = button('Subir Año')
    expect(up).toHaveClass('h-11', 'w-11')
    expect(button('Subir Categoría')).toBeDisabled()
    expect(button('Bajar Tipo')).toBeDisabled()
    await userEvent.click(up)
    await waitFor(() => expect(api.setTaxonFields.mock.calls).toEqual([['group', 'g-anio', { sort_order: 30 }], ['group', 'g-era', { sort_order: 40 }]]))
    api.setTaxonFields.mockClear()
    await waitFor(() => expect(button('Subir Panini')).toBeEnabled())
    await userEvent.click(button('Subir Panini'))
    await waitFor(() => expect(api.setTaxonFields.mock.calls).toEqual([['filter', 'f-pan', { sort_order: 10 }], ['filter', 'f-nav', { sort_order: 20 }]]))
  })

  it('editar: slug bloqueado, nombre tal cual y rango con extremo abierto', async () => {
    const api = await openPanel()
    await userEvent.click(button('Editar 1990–1999'))
    const form = within(screen.getByRole('form', { name: 'Editar 1990–1999' }))
    expect(form.getByLabelText('Slug')).toHaveAttribute('readonly')
    await userEvent.clear(form.getByLabelText('Nombre (ES)'))
    await userEvent.type(form.getByLabelText('Nombre (ES)'), 'hasta 1999')
    await userEvent.clear(form.getByLabelText('Desde'))
    await userEvent.click(form.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(api.updateTaxon).toHaveBeenCalledWith('filter', 'f-90', expect.objectContaining({ name_es: 'hasta 1999', range_min: '', range_max: 1999, sort_order: 10 })))
    expect(api.listTaxonomy).toHaveBeenCalledTimes(2)
  })

  it('crea grupo, rango y subfiltro; un subfiltro no admite otro nivel', async () => {
    const api = await openPanel()
    await userEvent.click(button('+ Nuevo grupo'))
    let form = within(screen.getByRole('form', { name: 'Nuevo grupo' }))
    await userEvent.type(form.getByLabelText('Nombre (ES)'), 'Editorial')
    await userEvent.click(form.getByRole('button', { name: 'Crear' }))
    await waitFor(() => expect(api.createTaxon).toHaveBeenCalledWith('group', expect.objectContaining({ name_es: 'Editorial', source: 'custom', sort_order: 90 })))

    await userEvent.click(button('Nuevo rango en Año'))
    form = within(screen.getByRole('form', { name: 'Nuevo rango en Año' }))
    await userEvent.type(form.getByLabelText('Nombre (ES)'), 'x')
    await userEvent.click(form.getByRole('button', { name: 'Crear' }))
    expect(form.getByRole('alert')).toHaveTextContent('Escribe desde, hasta o ambos.')
    await userEvent.type(form.getByLabelText('Hasta'), '1980')
    await userEvent.click(form.getByRole('button', { name: 'Crear' }))
    await waitFor(() => expect(api.createTaxon).toHaveBeenCalledWith('filter', expect.objectContaining({ filter_group: 'anio', range_max: '1980', range_min: '', parent_id: null })))

    await userEvent.click(button('Nuevo subfiltro en Licenciado'))
    form = within(screen.getByRole('form', { name: 'Nuevo subfiltro en Licenciado' }))
    await userEvent.type(form.getByLabelText('Nombre (ES)'), 'DKV')
    await userEvent.click(form.getByRole('button', { name: 'Crear' }))
    await waitFor(() => expect(api.createTaxon).toHaveBeenCalledWith('filter', expect.objectContaining({ filter_group: 'licencia', parent_id: 'f-lic', parent_slug: 'licenciado', sort_order: 30 })))
    expect(screen.queryByRole('button', { name: 'Nuevo subfiltro en Navarrete' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Nueva opción en Época' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Nueva opción en Compra' })).toBeNull()
  })

  it('Compra → Ofertas: su nombre se edita en Promos', async () => {
    await openPanel()
    expect(screen.queryByRole('button', { name: 'Editar Ofertas' })).toBeNull()
    const promo = row('filter', 'ofertas')
    expect(promo.getByText(/Se edita en Promos/)).toBeInTheDocument()
    expect(promo.getByRole('link')).toHaveAttribute('href', '/admin/promos/ofertas')
    expect(promo.getByRole('button', { name: 'Ocultar Ofertas' })).toBeInTheDocument()
  })
})

const EDITORS = {
  'Revisión rápida': async (product) => {
    const api = fakeApi({ listTaxonomy: vi.fn(async () => structuredClone(PANEL_TAXONOMY)), listDrafts: vi.fn(async () => [product]) })
    renderAdmin('/admin/catalogo/revision', { api })
    await screen.findByRole('textbox', { name: 'Título' }, { timeout: 5000 })
    return { api, save: async () => { await userEvent.click(button('Aprobar y siguiente')); await waitFor(() => expect(api.publish).toHaveBeenCalled()); return api.publish.mock.calls[0][1] } }
  },
  Editar: async (product) => {
    const api = fakeApi({ listTaxonomy: vi.fn(async () => structuredClone(PANEL_TAXONOMY)), listAll: vi.fn(async () => [{ ...product, status: 'published' }]) })
    renderAdmin('/admin/catalogo/productos', { api })
    await userEvent.click(await screen.findByRole('button', { name: /^Editar/ }, { timeout: 5000 }))
    await screen.findByRole('textbox', { name: 'Título' })
    return { api, save: async () => { await userEvent.click(button(/^Guardar/)); await waitFor(() => expect(api.saveProduct).toHaveBeenCalled()); return api.saveProduct.mock.calls[0][1] } }
  },
}
const license = () => screen.getByRole('combobox', { name: 'Licencia (¿Original?)' })

describe.each(Object.entries(EDITORS))('subfiltros en %s', (_name, open) => {
  it('elegir Licenciado muestra sus editoriales; cambiar a Original las limpia', async () => {
    const { save } = await open(draftRow({ license_type: 'original' }))
    expect(screen.queryByTestId('subfilters-licenciado')).toBeNull()
    await userEvent.selectOptions(license(), 'licenciado')
    await userEvent.click(within(screen.getByTestId('subfilters-licenciado')).getByRole('checkbox', { name: 'Navarrete' }))
    expect(within(screen.getByTestId('subfilters-licenciado')).getByRole('checkbox', { name: 'Navarrete' })).toBeChecked()
    await userEvent.selectOptions(license(), 'original')
    expect(screen.queryByTestId('subfilters-licenciado')).toBeNull()
    await userEvent.selectOptions(license(), 'licenciado')
    const panini = within(screen.getByTestId('subfilters-licenciado')).getByRole('checkbox', { name: 'Panini' })
    expect(within(screen.getByTestId('subfilters-licenciado')).getByRole('checkbox', { name: 'Navarrete' })).not.toBeChecked()
    await userEvent.click(panini)
    const sent = await save()
    expect(sent.license_type).toBe('licenciado')
    expect([...sent.filter_ids].sort()).toEqual(['f-lic', 'f-pan', 'f-sellado'])
  })

  it('abrir y guardar conserva la editorial; un vínculo suelto se limpia', async () => {
    const { save } = await open(draftRow({ license_type: 'licenciado', filter_ids: ['f-nav', 'f-holo-oro'] }))
    const sent = await save()
    expect(sent.filter_ids).toContain('f-nav')
    expect(sent.filter_ids).not.toContain('f-holo-oro')
  })
})

describe('formulario de producto', () => {
  it('Nuevo producto: mismo selector; etiquetas de Estado y grupos propios salen del gestor', async () => {
    const taxonomy = structuredClone(PANEL_TAXONOMY)
    taxonomy.filters.push({ id: 'f-troq', filter_group: 'estado', slug: 'troquelado', name_es: 'tROQUELADO', name_en: null, sort_order: 5, is_active: true, in_panel: false })
    globalThis.URL.createObjectURL = vi.fn(() => 'blob:x')
    globalThis.URL.revokeObjectURL = vi.fn()
    renderAdmin('/admin/catalogo/nuevo', { api: fakeApi({ listTaxonomy: vi.fn(async () => taxonomy) }) })
    fireEvent.change(await screen.findByTestId('file-input', {}, { timeout: 5000 }), { target: { files: [new File(['x'], 'a.jpg', { type: 'image/jpeg' })] } })
    const select = await screen.findByRole('combobox', { name: 'Licencia (¿Original?)' }, { timeout: 5000 })
    await waitFor(() => expect(within(select).getByRole('option', { name: 'Licenciado' })).toBeInTheDocument())
    await userEvent.selectOptions(select, 'licenciado')
    expect(within(screen.getByTestId('subfilters-licenciado')).getAllByRole('checkbox')).toHaveLength(2)

    const tags = within(screen.getByTestId('tags-accordion'))
    expect(tags.getAllByRole('checkbox', { hidden: true }).map((c) => c.closest('label').textContent)).toEqual(['tROQUELADO', 'Sellado', 'Completo'])

    const extra = within(screen.getByTestId('filters-accordion'))
    expect(extra.getAllByRole('checkbox', { hidden: true }).map((c) => c.closest('label').textContent)).toEqual(['Holográfico'])
    await userEvent.click(extra.getByRole('checkbox', { name: 'Holográfico', hidden: true }))
    expect(within(screen.getByTestId('subfilters-holografico')).getByText('Oro')).toBeInTheDocument()
  })
})
