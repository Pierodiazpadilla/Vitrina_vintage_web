import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { fakeApi, renderAdmin } from './adminHelpers.jsx'

async function setup(api = fakeApi()) {
  renderAdmin('/admin/catalogo/categorias', { api })
  await screen.findByRole('heading', { name: 'CATEGORÍAS Y FILTROS' }, { timeout: 5000 })
  return api
}

const tab = (name) => screen.getByRole('button', { name })
const newForm = (name) => within(screen.getByRole('form', { name }))

describe('/admin/catalogo/categorias', () => {
  it('aparece en la navegación y lista las categorías de la base', async () => {
    await setup()
    expect(within(screen.getByRole('navigation', { name: 'Subpestañas de Catálogo' })).getByRole('link', { name: 'Categorías y filtros' }))
      .toHaveAttribute('href', '/admin/catalogo/categorias')
    expect(tab('Categorías')).toHaveAttribute('aria-pressed', 'true')
    const list = within(screen.getByRole('list', { name: 'Categorías' }))
    expect(list.getByText('Fútbol')).toBeInTheDocument()
    expect(list.queryByText('Anime')).not.toBeInTheDocument()
  })

  it('crea una categoría (slug desde el nombre) y recarga', async () => {
    const api = await setup()
    const f = newForm('Nueva categoría')
    await userEvent.type(f.getByRole('textbox', { name: 'Nombre (ES)' }), 'Tazos')
    await userEvent.type(f.getByRole('textbox', { name: 'Nombre (EN)' }), 'Tazos')
    await userEvent.click(f.getByRole('button', { name: 'Crear' }))
    await waitFor(() => expect(api.createTaxon).toHaveBeenCalledWith('category', expect.objectContaining({ name_es: 'Tazos', name_en: 'Tazos' })))
    expect(await screen.findByText('“Tazos” creado.')).toHaveAttribute('role', 'status')
    expect(api.listTaxonomy).toHaveBeenCalledTimes(2)
  })

  it('sin nombre muestra el motivo traducido y no llama a la API', async () => {
    const api = await setup()
    await userEvent.click(newForm('Nueva categoría').getByRole('button', { name: 'Crear' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Escribe el nombre en español.')
    expect(api.createTaxon).not.toHaveBeenCalled()
  })

  it('edita nombre y orden, desactiva y elimina con confirmación', async () => {
    const api = await setup()
    const row = within(screen.getByTestId('taxon-futbol'))
    await userEvent.click(row.getByRole('button', { name: 'Editar' }))
    const edit = within(screen.getByRole('form', { name: 'Editar Fútbol' }))
    await userEvent.clear(edit.getByRole('spinbutton', { name: 'Orden' }))
    await userEvent.type(edit.getByRole('spinbutton', { name: 'Orden' }), '5')
    await userEvent.click(edit.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(api.updateTaxon).toHaveBeenCalledWith('category', 'c-ft', expect.objectContaining({ name_es: 'Fútbol', slug: 'futbol', sort_order: '5' })))

    await userEvent.click(within(screen.getByTestId('taxon-futbol')).getByRole('button', { name: 'Desactivar' }))
    await waitFor(() => expect(api.setTaxonFields).toHaveBeenCalledWith('category', 'c-ft', { is_active: false }))

    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    await userEvent.click(within(screen.getByTestId('taxon-futbol')).getByRole('button', { name: 'Eliminar Fútbol' }))
    expect(api.deleteTaxon).not.toHaveBeenCalled()
    await userEvent.click(within(screen.getByTestId('taxon-futbol')).getByRole('button', { name: 'Eliminar Fútbol' }))
    await waitFor(() => expect(api.deleteTaxon).toHaveBeenCalledWith('category', 'c-ft'))
    confirm.mockRestore()
  })

  it('si la base rechaza el borrado, muestra el motivo en la fila', async () => {
    const api = await setup(fakeApi({ deleteTaxon: vi.fn(async () => { throw new Error('Esta categoría tiene productos') }) }))
    vi.spyOn(window, 'confirm').mockReturnValueOnce(true)
    await userEvent.click(within(screen.getByTestId('taxon-variado')).getByRole('button', { name: 'Eliminar Variados' }))
    expect(await within(screen.getByTestId('taxon-variado')).findByRole('alert')).toHaveTextContent('tiene productos')
    expect(api.deleteTaxon).toHaveBeenCalled()
  })

  it('subcategorías: se filtran por categoría padre y se crean dentro de ella', async () => {
    const api = await setup()
    await userEvent.click(tab('Subcategorías'))
    expect(within(screen.getByRole('list', { name: 'Subcategorías' })).getAllByRole('listitem')).toHaveLength(2)
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Ver subcategorías de' }), 'c-ft')
    expect(screen.getByText('No hay registros todavía.')).toBeInTheDocument()

    const f = newForm('Nueva subcategoría')
    expect(f.getByRole('combobox', { name: 'Categoría padre' })).toHaveValue('c-ft')
    await userEvent.type(f.getByRole('textbox', { name: 'Nombre (ES)' }), 'Mundiales')
    await userEvent.click(f.getByRole('button', { name: 'Crear' }))
    await waitFor(() => expect(api.createTaxon).toHaveBeenCalledWith('subcategory', expect.objectContaining({ name_es: 'Mundiales', category_id: 'c-ft' })))
  })

  it('filtros: muestran su grupo y se crean con grupo', async () => {
    const api = await setup()
    await userEvent.click(tab('Filtros'))
    expect(within(screen.getByTestId('taxon-sellado')).getByText(/Estado/)).toBeInTheDocument()
    const f = newForm('Nuevo filtro')
    await userEvent.type(f.getByRole('textbox', { name: 'Nombre (ES)' }), 'Holográfico')
    await userEvent.type(f.getByRole('combobox', { name: /^Grupo/ }), 'tipo')
    await userEvent.click(f.getByRole('button', { name: 'Crear' }))
    await waitFor(() => expect(api.createTaxon).toHaveBeenCalledWith('filter', expect.objectContaining({ name_es: 'Holográfico', filter_group: 'tipo' })))
  })
})
