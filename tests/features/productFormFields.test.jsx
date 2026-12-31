// Formulario de producto (Nuevo, Editar y Revisión rápida): 3 colores, gestor de etiquetas, Nuevo/Usado y Editorial/Marca.
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TAXONOMY, draftRow, fakeApi, renderAdmin } from './adminHelpers.jsx'
import { toPatch } from '../../src/features/admin/adminApi.js'
import { renderApp } from './helpers.jsx'
import { PRODUCTS } from '../fixtures/products.js'

/** Api con un gestor de filtros en memoria: lo que se crea, renombra o elimina se ve al recargar. */
function liveApi(products, overrides = {}) {
  const db = structuredClone(TAXONOMY)
  return fakeApi({
    listAll: vi.fn(async () => products),
    listDrafts: vi.fn(async () => products),
    listFilterUsage: vi.fn(async () => products),
    listTaxonomy: vi.fn(async () => structuredClone(db)),
    createTaxon: vi.fn(async (kind, form) => {
      const row = { ...form, id: 'f-new', slug: 'con-poster', is_active: true }
      db.filters.push(row)
      return row
    }),
    updateTaxon: vi.fn(async (kind, id, form) => Object.assign(db.filters.find((f) => f.id === id), { name_es: form.name_es, name_en: form.name_en })),
    deleteTaxon: vi.fn(async (kind, id) => { db.filters = db.filters.filter((f) => f.id !== id) }),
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
const colors = (row, name) => within(row.getByRole('radiogroup', { name })).getAllByRole('radio')

describe('Colores de las etiquetas bajo el precio', () => {
  it('ofrece solo ámbar, rojo y verde; turquesa aparece como verde', async () => {
    const { row } = await edit({ custom_badges: [{ text_es: '5 en stock', text_en: '', variant: 'teal_solid' }] })
    const radios = colors(row, 'Color de la etiqueta 1')
    expect(radios.map((r) => r.getAttribute('aria-label'))).toEqual(['Ámbar', 'Rojo coral', 'Verde menta'])
    expect(radios[2]).toBeChecked()
    expect(row.getByText(/^Sin elegir: usa el de siempre \(Blanco\)/)).toBeInTheDocument()
  })

  it('un color retirado se avisa, se conserva al guardar y se puede cambiar', async () => {
    const custom_badges = [{ text_es: 'Raro', text_en: '', variant: 'navy_solid' }]
    const first = await edit({ custom_badges, show_auto_badge: false })
    expect(colors(first.row, 'Color de la etiqueta 1').some((r) => r.checked)).toBe(false)
    expect(first.row.getByTestId('retired-color')).toHaveTextContent(/Azul marino: color anterior/)
    await userEvent.type(first.row.getByLabelText('Texto de la etiqueta 1'), '!')
    await userEvent.click(first.row.getByRole('radio', { name: 'Rojo coral' }))
    expect(first.row.queryByTestId('retired-color')).toBeNull()
    expect((await save(first)).custom_badges).toEqual([{ text_es: 'Raro!', text_en: '', variant: 'coral_red' }])
  })

  it('guardar otro dato no cambia un color retirado', async () => {
    const custom_badges = [{ text_es: 'Raro', text_en: '', variant: 'amber_soft' }]
    const form = await edit({ custom_badges, auto_badge_variant: 'amber_red' })
    await userEvent.type(form.row.getByRole('textbox', { name: 'Título' }), ' 2')
    expect(await save(form)).toMatchObject({ custom_badges, auto_badge_variant: 'amber_red' })
  })
})

describe('Estado: Nuevo / Usado', () => {
  const select = (row) => row.getByRole('combobox', { name: 'Estado', hidden: true })

  it('un texto anterior queda elegido, no se pierde al guardar otro dato y se puede volver a él', async () => {
    const form = await edit({ condition: 'Set completo a pegar' })
    const box = select(form.row)
    expect([...box.options].map((o) => o.text)).toEqual(['Sin especificar', 'Nuevo', 'Usado', 'Set completo a pegar (anterior)'])
    expect(box).toHaveValue('Set completo a pegar')
    await userEvent.selectOptions(box, 'usado')
    await userEvent.selectOptions(box, 'Set completo a pegar')
    await userEvent.type(form.row.getByRole('textbox', { name: 'Título' }), ' 2')
    expect((await save(form)).condition).toBe('Set completo a pegar')
  })

  it('"NUEVO" cuenta como Nuevo y se puede cambiar', async () => {
    const form = await edit({ condition: 'NUEVO' })
    expect(select(form.row)).toHaveValue('nuevo')
    expect(select(form.row).options).toHaveLength(3)
    await userEvent.selectOptions(select(form.row), 'Usado')
    expect((await save(form)).condition).toBe('usado')
  })
})

describe('Editorial / Marca', () => {
  it('cambia el nombre del campo y se guarda', async () => {
    const form = await edit({})
    const type = form.row.getByRole('combobox', { name: 'Cómo se llama este dato en la ficha' })
    expect(type).toHaveValue('editorial')
    expect(form.row.getByRole('textbox', { name: 'Editorial' })).toHaveValue('Navarrete')
    await userEvent.selectOptions(type, 'marca')
    expect(form.row.getByRole('textbox', { name: 'Marca' })).toHaveValue('Navarrete')
    expect(await save(form)).toMatchObject({ publisher_label: 'marca', editorial: 'Navarrete' })
  })
})

describe('Ficha pública', () => {
  const facts = () => [...document.querySelectorAll('dl dt')].map((dt) => [dt.textContent, dt.nextElementSibling?.textContent])
  const open = async (lang, patch) => {
    localStorage.setItem('vv:lang:v1', JSON.stringify(lang))
    renderApp(`/p/${PRODUCTS[0].code.toLowerCase()}`, { products: [{ ...PRODUCTS[0], ...patch }] })
    await waitFor(() => expect(facts().length).toBeGreaterThan(0), { timeout: 5000 })
  }
  afterEach(() => localStorage.clear())

  it('español: Marca y Nuevo', async () => {
    await open('es', { editorial: 'Funko', publisher_label: 'marca', condition: 'NUEVO' })
    expect(facts()).toEqual(expect.arrayContaining([['Marca', 'Funko'], ['Estado', 'Nuevo']]))
  })

  it('inglés: Brand y Used; sin la columna sigue siendo Publisher', async () => {
    await open('en', { editorial: 'Funko', publisher_label: 'marca', condition: 'Usado' })
    expect(facts()).toEqual(expect.arrayContaining([['Brand', 'Funko'], ['Condition', 'Used']]))
  })

  it('un producto sin publisher_label sigue diciendo Publisher', async () => {
    await open('en', { editorial: 'Panini', publisher_label: undefined, condition: null })
    expect(facts()).toEqual(expect.arrayContaining([['Publisher', 'Panini']]))
  })
})

describe('Gestionar etiquetas', () => {
  const product = { tags: ['sellado'], filter_ids: ['f-sellado'] }
  const openManager = async (row) => {
    await userEvent.click(row.getByText('Etiquetas y estado'))
    await userEvent.click(row.getByRole('button', { name: /^Gestionar etiquetas/ }))
    return within(row.getByTestId('tag-manager'))
  }

  it('crea en catalog_filters (grupo "estado") y la pastilla aparece sin perder lo escrito', async () => {
    const form = await edit(product)
    await userEvent.type(form.row.getByRole('textbox', { name: 'Título' }), ' BORRADOR')
    const tags = await openManager(form.row)
    const create = within(tags.getByRole('group', { name: 'Nueva etiqueta' }))
    await userEvent.type(create.getByLabelText('Nombre (ES)'), 'Con póster{Enter}')
    const pill = await form.row.findByRole('checkbox', { name: 'Con póster' })
    expect(form.api.createTaxon).toHaveBeenCalledWith('filter', expect.objectContaining({ filter_group: 'estado', name_es: 'Con póster', in_panel: true, sort_order: 30 }))
    expect(form.row.getByRole('textbox', { name: 'Título' })).toHaveValue('Dragon Ball Z 3 álbum BORRADOR')
    await userEvent.click(pill)
    expect(await save(form)).toMatchObject({ tags: ['sellado', 'con-poster'], filter_ids: ['f-sellado', 'f-new', 'f-original'] })
  })

  it('renombrar no toca productos: solo el nombre de la opción', async () => {
    const form = await edit(product)
    const tags = await openManager(form.row)
    await userEvent.click(tags.getByRole('button', { name: 'Renombrar Sellado' }))
    const group = within(tags.getByRole('group', { name: 'Renombrar Sellado' }))
    await userEvent.clear(group.getByLabelText('Nombre (ES)'))
    await userEvent.type(group.getByLabelText('Nombre (ES)'), 'Sellado de fábrica')
    await userEvent.click(group.getByRole('button', { name: 'Guardar' }))
    expect(await form.row.findByRole('checkbox', { name: 'Sellado de fábrica' })).toBeChecked()
    expect(form.api.updateTaxon).toHaveBeenCalledWith('filter', 'f-sellado', expect.objectContaining({ slug: 'sellado', name_es: 'Sellado de fábrica' }))
    expect(form.api.saveProduct).not.toHaveBeenCalled()
  })

  it('en uso: muestra cuántos productos y no deja eliminar', async () => {
    const { row } = await edit(product)
    const tags = await openManager(row)
    expect(await tags.findByText('No se puede eliminar: 1 producto la usa. Quítala de él primero.')).toBeInTheDocument()
    expect(tags.getByRole('button', { name: 'Eliminar Sellado' })).toBeDisabled()
  })

  it('sin uso: pide confirmación y, al eliminar, la quita también del formulario abierto', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    const form = await edit(product)
    const tags = await openManager(form.row)
    await userEvent.click(form.row.getByRole('checkbox', { name: 'Completo' }))
    const remove = tags.getByRole('button', { name: 'Eliminar Completo' })
    await waitFor(() => expect(remove).toBeEnabled())
    await userEvent.click(remove)
    expect(form.api.deleteTaxon).not.toHaveBeenCalled()
    await userEvent.click(remove)
    await waitFor(() => expect(form.row.queryByRole('checkbox', { name: 'Completo' })).toBeNull())
    expect(form.api.deleteTaxon).toHaveBeenCalledWith('filter', 'f-completo')
    expect(await save(form)).toMatchObject({ tags: ['sellado'], filter_ids: ['f-sellado', 'f-original'] })
    confirm.mockRestore()
  })

  it('si la base lo rechaza, se explica y no se pierde nada', async () => {
    const form = await edit(product, { createTaxon: vi.fn(async () => { throw new Error('Ya existe otro registro con ese slug.') }) })
    const tags = await openManager(form.row)
    const create = within(tags.getByRole('group', { name: 'Nueva etiqueta' }))
    await userEvent.type(create.getByLabelText('Nombre (ES)'), 'Sellado')
    await userEvent.click(create.getByRole('button', { name: 'Crear etiqueta' }))
    expect(await tags.findByRole('alert')).toHaveTextContent('Ya existe otro registro')
    expect(create.getByLabelText('Nombre (ES)')).toHaveValue('Sellado')
  })

  it('en la revisión rápida, Enter en el gestor crea la etiqueta y no publica el producto', async () => {
    const api = liveApi([draftRow(product)])
    renderAdmin('/admin/catalogo/revision', { api })
    await screen.findByRole('textbox', { name: 'Título' }, { timeout: 5000 })
    const tags = await openManager(screen)
    await userEvent.type(within(tags.getByRole('group', { name: 'Nueva etiqueta' })).getByLabelText('Nombre (ES)'), 'Con póster{Enter}')
    expect(await screen.findByRole('checkbox', { name: 'Con póster' })).toBeInTheDocument()
    expect(api.publish).not.toHaveBeenCalled()
  })
})

it('toPatch: publisher_label solo admite editorial o marca', () => {
  expect(toPatch({ publisher_label: 'marca' })).toEqual({ publisher_label: 'marca' })
  expect(toPatch({ publisher_label: 'x' })).toEqual({ publisher_label: 'editorial' })
  expect(toPatch({ title: 'A' })).toEqual({ title: 'A' })
})
