// Formulario de producto y ficha pública: "Gestionar estados" (product_conditions) y Procedencia (origin_country).
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TAXONOMY, draftRow, fakeApi, renderAdmin } from './adminHelpers.jsx'
import { toPatch } from '../../src/features/admin/adminApi.js'
import { productByCode } from '../../functions/_lib/catalog.js'
import { renderApp } from './helpers.jsx'
import { PRODUCTS } from '../fixtures/products.js'

/** Api con las opciones de Estado en memoria. */
function liveApi(products, overrides = {}) {
  const db = structuredClone(TAXONOMY)
  return fakeApi({
    listAll: vi.fn(async () => products),
    listDrafts: vi.fn(async () => products),
    listFilterUsage: vi.fn(async () => products),
    listTaxonomy: vi.fn(async () => structuredClone(db)),
    createTaxon: vi.fn(async (kind, form) => { db.conditions.push({ ...form, id: `co-${form.slug}` }) }),
    updateTaxon: vi.fn(async (kind, id, form) => Object.assign(db.conditions.find((c) => c.id === id), { name_es: form.name_es, name_en: form.name_en })),
    deleteTaxon: vi.fn(async (kind, id) => { db.conditions = db.conditions.filter((c) => c.id !== id) }),
    ...overrides,
  })
}
async function edit(product, overrides) {
  const api = liveApi([draftRow({ status: 'published', stock: 5, ...product })], overrides)
  renderAdmin('/admin/catalogo/productos', { api })
  const row = within(await screen.findByTestId('row-DB1082', {}, { timeout: 5000 }))
  await userEvent.click(row.getByRole('button', { name: 'Editar' }))
  return { api, row }
}
const save = async ({ api, row }) => {
  await userEvent.click(row.getByRole('button', { name: 'Guardar cambios' }))
  await waitFor(() => expect(api.saveProduct).toHaveBeenCalled())
  return api.saveProduct.mock.calls[0][1]
}
const select = (row) => row.getByRole('combobox', { name: 'Estado', hidden: true })
const texts = (box) => [...box.options].map((o) => o.text)
const openManager = async (row) => {
  await userEvent.click(row.getByText('Etiquetas y estado'))
  await userEvent.click(row.getByRole('button', { name: /^Gestionar estados/ }))
  return within(row.getByTestId('condition-manager'))
}

describe('Gestionar estados', () => {
  it('crea una opción (ES/EN) que aparece en el selector y se guarda por su código, sin perder lo escrito', async () => {
    const form = await edit({ condition: 'NUEVO' })
    await userEvent.type(form.row.getByRole('textbox', { name: 'Título' }), ' BORRADOR')
    const manager = await openManager(form.row)
    const create = within(manager.getByRole('group', { name: 'Nuevo estado' }))
    await userEvent.type(create.getByLabelText('Nombre (EN)'), 'Like new')
    await userEvent.type(create.getByLabelText('Nombre (ES)'), 'Como nuevo{Enter}')
    await waitFor(() => expect(texts(select(form.row))).toEqual(['Sin especificar', 'Nuevo', 'Usado', 'Como nuevo']))
    expect(form.api.createTaxon).toHaveBeenCalledWith('condition', expect.objectContaining({ slug: 'como-nuevo', name_es: 'Como nuevo', name_en: 'Like new', sort_order: 30 }))
    expect(form.api.createTaxon.mock.calls[0][1]).not.toHaveProperty('filter_group')
    await userEvent.selectOptions(select(form.row), 'Como nuevo')
    expect(await save(form)).toMatchObject({ condition: 'como-nuevo', title: 'Dragon Ball Z 3 álbum BORRADOR' })
  })

  it('renombrar se ve al instante en el selector, sin tocar el producto', async () => {
    const form = await edit({ condition: 'NUEVO' })
    const manager = await openManager(form.row)
    await userEvent.click(manager.getByRole('button', { name: 'Renombrar Nuevo' }))
    const group = within(manager.getByRole('group', { name: 'Renombrar Nuevo' }))
    await userEvent.clear(group.getByLabelText('Nombre (ES)'))
    await userEvent.type(group.getByLabelText('Nombre (ES)'), 'Nuevo de fábrica')
    await userEvent.click(group.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(texts(select(form.row))).toEqual(['Sin especificar', 'Nuevo de fábrica', 'Usado']))
    expect(select(form.row).selectedOptions[0].text).toBe('Nuevo de fábrica')
    expect(form.api.saveProduct).not.toHaveBeenCalled()
    expect((await save(form)).condition).toBe('NUEVO')
  })

  it('en uso (también por un "NUEVO" anterior): dice cuántos y no deja eliminar', async () => {
    const { row } = await edit({ condition: 'NUEVO' })
    const manager = await openManager(row)
    expect(await manager.findByText('No se puede eliminar: 1 producto lo usa. Elige otro estado en él primero.')).toBeInTheDocument()
    expect(manager.getByRole('button', { name: 'Eliminar Nuevo' })).toBeDisabled()
  })

  it('sin uso: lo elimina y lo quita del formulario si estaba elegido sin guardar', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const form = await edit({ condition: 'NUEVO' })
    const manager = await openManager(form.row)
    await userEvent.selectOptions(select(form.row), 'Usado')
    const remove = manager.getByRole('button', { name: 'Eliminar Usado' })
    await waitFor(() => expect(remove).toBeEnabled())
    await userEvent.click(remove)
    await waitFor(() => expect(texts(select(form.row))).toEqual(['Sin especificar', 'Nuevo']))
    expect(form.api.deleteTaxon).toHaveBeenCalledWith('condition', 'co-usado')
    expect(select(form.row)).toHaveValue('')
    window.confirm.mockRestore()
  })

  it('un texto anterior sigue marcado tras gestionar opciones; al crear su equivalente, pasa a ser esa opción', async () => {
    const form = await edit({ condition: 'Set completo a pegar' })
    const manager = await openManager(form.row)
    const name = within(manager.getByRole('group', { name: 'Nuevo estado' })).getByLabelText('Nombre (ES)')
    await userEvent.type(name, 'Restaurado{Enter}')
    await waitFor(() => expect(texts(select(form.row))).toEqual(['Sin especificar', 'Nuevo', 'Usado', 'Restaurado', 'Set completo a pegar (anterior)']))
    expect(select(form.row)).toHaveValue('Set completo a pegar')
    await userEvent.type(name, 'Set completo a pegar{Enter}')
    await waitFor(() => expect(texts(select(form.row))).toEqual(['Sin especificar', 'Nuevo', 'Usado', 'Restaurado', 'Set completo a pegar']))
    expect((await save(form)).condition).toBe('Set completo a pegar')
  })

  it('sin la tabla en la base: Nuevo y Usado siguen, sin el gestor', async () => {
    const { conditions: _, ...rest } = structuredClone(TAXONOMY)
    const { row } = await edit({ condition: 'NUEVO' }, { listTaxonomy: vi.fn(async () => rest) })
    await userEvent.click(row.getByText('Etiquetas y estado'))
    expect(await row.findByRole('button', { name: /^Gestionar etiquetas/ })).toBeInTheDocument()
    expect(row.queryByRole('button', { name: /^Gestionar estados/ })).toBeNull()
    expect(texts(select(row))).toEqual(['Sin especificar', 'Nuevo', 'Usado'])
  })
})

describe('Procedencia', () => {
  const origin = (row) => row.getByRole('combobox', { name: 'Procedencia' })

  it('frecuentes arriba, luego todos los países, y se guarda el código sin tocar Edición', async () => {
    const form = await edit({ license_type: 'original' })
    const box = origin(form.row)
    expect(box).toHaveValue('')
    expect(box.options[0].text).toBe('Sin especificar')
    const [frequent, all] = box.querySelectorAll('optgroup')
    expect([...frequent.children].map((o) => o.text).slice(0, 2)).toEqual(['Perú', 'Japón'])
    expect(all.children).toHaveLength(249)
    expect([...all.children].map((o) => o.text)).toEqual(expect.arrayContaining(['Perú', 'Japón', 'Zimbabue']))
    await userEvent.selectOptions(box, within(frequent).getByRole('option', { name: 'Japón' }))
    expect(box).toHaveValue('JP')
    expect(await save(form)).toMatchObject({ origin_country: 'JP', license_type: 'original' })
  })

  it('se puede volver a "Sin especificar"', async () => {
    const form = await edit({ origin_country: 'PE' })
    expect(origin(form.row)).toHaveValue('PE')
    await userEvent.selectOptions(origin(form.row), 'Sin especificar')
    expect((await save(form)).origin_country).toBeNull()
  })

  it('toPatch solo deja pasar códigos de país', () => {
    expect(['pe', '', 'XX'].map((origin_country) => toPatch({ origin_country }).origin_country)).toEqual(['PE', null, null])
    expect(toPatch({ title: 'A' })).toEqual({ title: 'A' })
  })
})

describe('Ficha pública y vista rápida', () => {
  const facts = () => [...document.querySelectorAll('dl dt')].map((dt) => [dt.textContent, dt.nextElementSibling?.textContent])
  const conditions = [...TAXONOMY.conditions, { slug: 'como-nuevo', name_es: 'Como nuevo', name_en: 'Like new' }]
  const open = async (lang, patch) => {
    localStorage.setItem('vv:lang:v1', JSON.stringify(lang))
    renderApp(`/p/${PRODUCTS[0].code.toLowerCase()}`, { products: [{ ...PRODUCTS[0], ...patch }], conditions })
    await waitFor(() => expect(facts().length).toBeGreaterThan(0), { timeout: 5000 })
  }
  afterEach(() => localStorage.clear())

  it.each([
    ['es', [['Procedencia', 'Japón'], ['Estado', 'Como nuevo']]],
    ['en', [['Origin', 'Japan'], ['Condition', 'Like new']]],
  ])('%s: país y estado en su idioma', async (lang, rows) => {
    await open(lang, { origin_country: 'JP', condition: 'como-nuevo' })
    expect(facts()).toEqual(expect.arrayContaining(rows))
    expect(document.querySelector('meta[name="description"]')?.content ?? 'Como nuevo').toContain('Como nuevo')
  })

  it('sin país no hay fila; un texto anterior se muestra tal cual', async () => {
    await open('es', { origin_country: null, condition: 'Set completo a pegar' })
    expect(facts().map(([k]) => k)).not.toContain('Procedencia')
    expect(facts()).toContainEqual(['Estado', 'Set completo a pegar'])
  })

  it('metadatos del servidor: el nombre del estado, no su código; si no se pueden leer, el producto sale igual', async () => {
    const env = { VITE_SUPABASE_URL: 'https://db.test', VITE_SUPABASE_ANON_KEY: 'k' }
    const row = { code: 'A', condition: 'como-nuevo' }
    let fail = false
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      if (!url.includes('/product_conditions?')) return new Response(JSON.stringify([row]))
      return fail ? new Response('{}', { status: 404 }) : new Response(JSON.stringify(conditions))
    }))
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect((await productByCode(env, 'a')).condition).toBe('Como nuevo')
    fail = true
    expect((await productByCode(env, 'a')).condition).toBe('como-nuevo')
    row.condition = 'NUEVO'
    expect((await productByCode(env, 'a')).condition).toBe('Nuevo')
    vi.unstubAllGlobals()
  })
})
