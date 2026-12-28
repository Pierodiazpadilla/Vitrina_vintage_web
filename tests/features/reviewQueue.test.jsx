import { screen, waitFor, within, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { draftRow, fakeApi, renderAdmin } from './adminHelpers.jsx'

const rows = () => [
  draftRow({ code: 'DB1082' }),
  draftRow({ code: 'TMP-3F9A1C2B', code_is_temp: true, title: 'Album WALT DISNEY', price: 60, ocr_warnings: ['code_missing'], source_files: ['_6 VARIADO/SIN LICENCIA/RETRO/VITRINAvarr (62).jpg'], category: 'variado', is_original: false }),
  draftRow({ code: 'PK1511', title: 'POKEMON binder', category: 'pokemon', source_files: ['_2 POKÉMON/LICENCIADOS/VITRINApokemonlic (1).jpg'] }),
]

async function setup(list = rows(), apiOverrides = {}) {
  const api = fakeApi({ listDrafts: vi.fn(async () => list), ...apiOverrides })
  renderAdmin('/admin/catalogo/revision', { api })
  await screen.findByRole('textbox', { name: 'Título' }, { timeout: 5000 })
  return api
}

const title = () => screen.getByRole('textbox', { name: 'Título' })
const counter = () => screen.getByTestId('counter').textContent

describe('Revisión rápida', () => {
  it('muestra el primer borrador prellenado, el OCR plegable y el contador', async () => {
    await setup()
    expect(title()).toHaveValue('Dragon Ball Z 3 álbum')
    expect(screen.getByRole('textbox', { name: /Código/ })).toHaveValue('DB1082')
    expect(screen.getByTestId('raw-ocr').closest('details')).not.toHaveAttribute('open')
    expect(counter()).toBe('1 / 3')
  })

  it('Ctrl+Enter aprueba (publish) y pasa al siguiente', async () => {
    const api = await setup()
    title().focus()
    await userEvent.keyboard('{Control>}{Enter}{/Control}')
    await waitFor(() => expect(api.publish).toHaveBeenCalledWith('id-DB1082', expect.objectContaining({ code: 'DB1082' }), expect.objectContaining({ id: 'id-DB1082' })))
    await waitFor(() => expect(title()).toHaveValue('Album WALT DISNEY'))
    expect(counter()).toBe('1 / 2')
  })

  it('Enter en un campo de una línea aprueba', async () => {
    const api = await setup()
    await userEvent.type(title(), ' original{Enter}')
    await waitFor(() => expect(api.publish).toHaveBeenCalledWith('id-DB1082', expect.objectContaining({ title: 'Dragon Ball Z 3 álbum original' }), expect.objectContaining({ id: 'id-DB1082' })))
  })

  it('en un textarea, S y H escriben y no disparan atajos', async () => {
    const api = await setup()
    const extras = screen.getByRole('textbox', { name: 'Incluye (extras)' })
    await userEvent.type(extras, 'sobres H')
    expect(extras).toHaveValue('sobres H')
    expect(api.hide).not.toHaveBeenCalled()
    expect(counter()).toBe('1 / 3')
  })

  it('fuera de campos: S y → saltan, ← vuelve, H oculta, 2 muestra la segunda foto', async () => {
    const api = await setup()
    document.body.focus()
    await userEvent.keyboard('s')
    expect(counter()).toBe('2 / 3')
    await userEvent.keyboard('{ArrowRight}')
    expect(counter()).toBe('3 / 3')
    await userEvent.keyboard('{ArrowLeft}')
    expect(counter()).toBe('2 / 3')
    await userEvent.keyboard('2')
    expect(screen.getByAltText('Foto 2 de 2')).toBeInTheDocument()
    await userEvent.keyboard('h')
    await waitFor(() => expect(api.hide).toHaveBeenCalledWith('id-TMP-3F9A1C2B'))
    await waitFor(() => expect(counter()).toBe('2 / 2'))
  })

  it('muestra avisos del OCR; el código temporal antiguo se puede corregir', async () => {
    await setup()
    await userEvent.keyboard('s')
    expect(within(screen.getByTestId('warnings')).getByText('No se leyó el código')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: /Código/ })).not.toHaveAttribute('readonly')
  })

  it('un producto inválido muestra lo que falta y no avanza', async () => {
    const api = await setup([draftRow({ code: 'X1', price: null, is_original: null })])
    const btn = screen.getByRole('button', { name: /^Falta:/ })
    expect(btn).toHaveTextContent('el precio')
    expect(btn).toHaveTextContent('la licencia')
    fireEvent.click(btn)
    expect(api.publish).not.toHaveBeenCalled()
    expect(await screen.findByText('Para publicar falta:')).toBeInTheDocument()
    expect(counter()).toBe('1 / 1')
  })

  it('el filtro por carpeta reduce la cola', async () => {
    await setup()
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Carpeta' }), '_2 POKÉMON/LICENCIADOS')
    expect(counter()).toBe('1 / 1')
    expect(title()).toHaveValue('POKEMON binder')
  })

  it('sin borradores invita a subir uno nuevo', async () => {
    renderAdmin('/admin/catalogo/revision', { api: fakeApi() })
    expect(await screen.findByText('No hay borradores por revisar', {}, { timeout: 5000 })).toBeInTheDocument()
  })
})

vi.mock('../../src/features/admin/browserImages.js', () => ({
  md5OfFile: vi.fn(async (f) => `md5-${f.name}`),
}))

vi.mock('../../src/features/admin/browserOcr.js', () => ({
  read: vi.fn(async () => ({ text: 'Álbum suelto (Cod. DB0200) 40 soles', confidence: 90 })),
}))

const photosEditor = () => screen.getByRole('region', { name: 'Fotos del producto' })
const upload = (name = 'c.jpg') =>
  fireEvent.change(screen.getByTestId('add-photos'), { target: { files: [new File(['x'], name, { type: 'image/jpeg' })] } })

describe('Revisión rápida: fotos', () => {
  afterEach(() => vi.restoreAllMocks())

  it('la miniatura elegida se ve en grande y quitar una foto se guarda al saltar (sin tocar el resto)', async () => {
    const api = await setup()
    await userEvent.click(within(photosEditor()).getByRole('button', { name: 'Ver foto 2' }))
    expect(screen.getByAltText('Foto 2 de 2')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Quitar foto 2' }))
    await userEvent.type(title(), ' cambiado')
    await userEvent.click(screen.getByRole('button', { name: 'Saltar' }))
    await waitFor(() => expect(counter()).toBe('2 / 3'))
    expect(api.saveProduct).toHaveBeenCalledWith(
      'id-DB1082',
      { images: [expect.objectContaining({ path: 'products/DB1082/a' })], file_hashes: ['m1'] },
      expect.objectContaining({ id: 'id-DB1082' }),
    )
    // volver muestra la fila guardada: una sola foto y el título original
    await userEvent.click(screen.getByRole('button', { name: 'Anterior' }))
    await waitFor(() => expect(counter()).toBe('1 / 3'))
    expect(within(photosEditor()).getAllByRole('listitem')).toHaveLength(1)
    expect(title()).toHaveValue('Dragon Ball Z 3 álbum')
  })

  it('saltar sin cambios de fotos no guarda nada', async () => {
    const api = await setup()
    await userEvent.click(screen.getByRole('button', { name: 'Saltar' }))
    await waitFor(() => expect(counter()).toBe('2 / 3'))
    expect(api.saveProduct).not.toHaveBeenCalled()
  })

  it('agregar una foto (webp) y aprobar la publica con la foto nueva y su md5', async () => {
    const api = await setup()
    upload()
    await waitFor(() => expect(api.uploadImages).toHaveBeenCalledWith('DB1082', [expect.objectContaining({ md5: 'md5-c.jpg' })], expect.any(Function)))
    await within(photosEditor()).findByAltText('Foto 3')
    await userEvent.click(screen.getByRole('button', { name: 'Aprobar y siguiente' }))
    await waitFor(() => expect(api.publish).toHaveBeenCalledWith(
      'id-DB1082',
      expect.objectContaining({ images: expect.arrayContaining([expect.objectContaining({ path: 'p' })]), file_hashes: ['m1', 'md5-c.jpg'] }),
      expect.objectContaining({ id: 'id-DB1082' }),
    ))
    expect(api.removeImageFiles).not.toHaveBeenCalled()
  })

  it('una foto subida que no se guarda (ocultar) se borra de Storage', async () => {
    const api = await setup()
    upload()
    await within(photosEditor()).findByAltText('Foto 3')
    await userEvent.click(screen.getByRole('button', { name: 'Ocultar' }))
    await waitFor(() => expect(api.removeImageFiles).toHaveBeenCalledWith([expect.objectContaining({ path: 'p' })]))
  })

  it('una foto subida y quitada antes de aprobar se borra de Storage', async () => {
    const api = await setup()
    upload()
    await within(photosEditor()).findByAltText('Foto 3')
    await userEvent.click(screen.getByRole('button', { name: 'Quitar foto 3' }))
    await userEvent.click(screen.getByRole('button', { name: 'Aprobar y siguiente' }))
    await waitFor(() => expect(api.publish).toHaveBeenCalled())
    await waitFor(() => expect(api.removeImageFiles).toHaveBeenCalledWith([expect.objectContaining({ path: 'p' })]))
  })

  it('"Separar" crea un borrador nuevo al final de la cola y saca la foto', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const splitImage = vi.fn(async (row, image) => ({
      original: { ...row, images: row.images.filter((i) => i.path !== image.path), file_hashes: [] },
      created: draftRow({ code: 'TMP-B', title: 'Foto separada', images: [image] }),
    }))
    await setup(rows(), { splitImage })
    await userEvent.click(screen.getByRole('button', { name: 'Separar la foto 2 como producto nuevo' }))
    await waitFor(() => expect(splitImage).toHaveBeenCalledWith(expect.objectContaining({ id: 'id-DB1082' }), expect.objectContaining({ path: 'products/DB1082/b' }), expect.any(Object)))
    await waitFor(() => expect(counter()).toBe('1 / 4'))
    expect(within(photosEditor()).getAllByRole('listitem')).toHaveLength(1)
    expect(screen.getByText('Foto separada como borrador TMP-B.')).toBeInTheDocument()
  })
})

describe('Revisión rápida: licencia, complementarios y diseño compacto', () => {
  it('la licencia sale del gestor de filtros, en su orden y solo activas; "Sin definir" no deja publicar', async () => {
    const api = await setup()
    const select = screen.getByRole('combobox', { name: 'Licencia (¿Original?)' })
    expect([...select.options].map((o) => o.textContent)).toEqual(['Sin definir', 'Sin Licencia', 'Original', 'Remasterizado', 'Edición'])
    expect(select).toHaveValue('original')
    await userEvent.selectOptions(select, '')
    expect(screen.getByRole('button', { name: /^Falta:/ })).toHaveTextContent('la licencia')
    await userEvent.selectOptions(select, 'edicion')
    await userEvent.click(screen.getByRole('button', { name: 'Aprobar y siguiente' }))
    await waitFor(() => expect(api.publish).toHaveBeenCalledWith('id-DB1082', expect.objectContaining({ license_type: 'edicion', is_original: null }), expect.anything()))
  })

  it('un valor que ya no está en el gestor se conserva: marcado en el selector y con su filtro intacto al guardar', async () => {
    const api = await setup([draftRow({ license_type: 'edicion-vieja', is_original: null, filter_ids: ['f-remaster'] })])
    const select = screen.getByRole('combobox', { name: 'Licencia (¿Original?)' })
    expect(select).toHaveValue('edicion-vieja')
    expect(select.selectedOptions[0]).toHaveTextContent('Edicion vieja (valor anterior)')
    await userEvent.click(screen.getByRole('button', { name: 'Aprobar y siguiente' }))
    await waitFor(() => expect(api.publish).toHaveBeenCalled())
    const sent = api.publish.mock.calls[0][1]
    expect(sent.license_type).toBe('edicion-vieja')
    expect(sent.filter_ids).toContain('f-remaster')
  })

  it('busca complementarios (sin el actual), Enter elige sin aprobar y se guardan al aprobar', async () => {
    const all = [
      draftRow({ code: 'DB1082', status: 'draft' }),
      draftRow({ code: 'MICA01', title: 'Micas protectoras x10', status: 'published', stock: 20 }),
      draftRow({ code: 'MICA02', title: 'Micas premium', status: 'hidden' }),
    ]
    const api = await setup(rows(), { listAll: vi.fn(async () => all) })
    const editor = screen.getByTestId('complements-editor')
    await userEvent.click(within(editor).getByText('Productos complementarios'))
    const search = within(editor).getByRole('combobox', { name: 'Buscar producto complementario' })
    await userEvent.type(search, 'mica')
    const options = await within(editor).findAllByRole('option')
    expect(options.map((o) => o.textContent)).toEqual([
      expect.stringContaining('MICA01'),
      expect.stringContaining('MICA02'),
    ])
    expect(options[1]).toHaveTextContent('no visible en la tienda')
    await userEvent.keyboard('{Enter}')
    expect(api.publish).not.toHaveBeenCalled()
    expect(within(editor).getByRole('button', { name: 'Quitar MICA01' })).toBeInTheDocument()
    await userEvent.type(search, 'DB10')
    expect(await within(editor).findByText('Sin resultados')).toBeInTheDocument() // el actual no se ofrece
    await userEvent.clear(search)
    await userEvent.click(screen.getByRole('button', { name: 'Aprobar y siguiente' }))
    await waitFor(() => expect(api.publish).toHaveBeenCalledWith('id-DB1082', expect.objectContaining({ complementary_product_ids: ['id-MICA01'] }), expect.anything()))
  })

  it('el formulario usa campos compactos y la barra de acciones queda fija', async () => {
    await setup()
    expect(title()).toHaveClass('vv-input-compact')
    expect(screen.getByRole('textbox', { name: 'Incluye (extras)' })).toHaveAttribute('rows', '2')
    expect(screen.getByTestId('complements-editor')).not.toHaveAttribute('open')
    expect(screen.getByTestId('english-fields')).not.toHaveAttribute('open')
    expect(screen.getByTestId('review-actions')).toHaveClass('lg:sticky')
  })
})


describe('Revisión rápida — taxonomía dinámica', () => {
  const form = () => within(screen.getByRole('region', { name: 'Datos del producto' }))

  it('categorías de la base (sin Anime), subcategoría dependiente, tipo, filtros y "más solicitados" viajan al aprobar', async () => {
    const api = await setup()
    const category = form().getByRole('combobox', { name: 'Categoría' })
    const options = within(category).getAllByRole('option').map((o) => o.textContent)
    expect(options).toContain('Fútbol')
    expect(options).not.toContain('Anime')

    // Dragon Ball no tiene subcategorías: el selector queda deshabilitado
    const sub = form().getByRole('combobox', { name: /Subcategoría/ })
    expect(sub).toBeDisabled()
    await userEvent.selectOptions(category, 'variado')
    expect(sub).toBeEnabled()
    expect(within(sub).getAllByRole('option').map((o) => o.textContent)).toEqual(['Sin subcategoría', 'Para ella', 'Musical'])
    await userEvent.selectOptions(sub, 's-mus')

    await userEvent.selectOptions(form().getByRole('combobox', { name: 'Tipo de producto' }), 'tazo')
    // En "Filtros adicionales" solo están los creados aparte: estado, licencia y época no se repiten
    const filtersBox = within(screen.getByTestId('filters-accordion'))
    expect(filtersBox.queryByRole('checkbox', { name: 'Sellado' })).toBeNull()
    expect(filtersBox.queryByRole('checkbox', { name: 'Original' })).toBeNull()
    await userEvent.click(filtersBox.getByRole('checkbox', { name: 'Holográfico' }))
    await userEvent.click(screen.getByRole('switch', { name: /Los más solicitados/ }))
    // Época "Retro" agrega su filtro en segundo plano
    await userEvent.selectOptions(form().getByRole('combobox', { name: 'Época' }), 'retro')

    await userEvent.click(screen.getByRole('button', { name: 'Aprobar y siguiente' }))
    await waitFor(() => expect(api.publish).toHaveBeenCalled())
    const sent = api.publish.mock.calls[0][1]
    expect(sent).toMatchObject({ category: 'variado', subcategory_id: 's-mus', product_type: 'tazo', is_most_requested: true })
    // sellado (etiqueta), original (licencia) y retro (época) se sincronizan solos; holográfico se eligió a mano
    expect([...sent.filter_ids].sort()).toEqual(['f-holo', 'f-original', 'f-retro', 'f-sellado'])
  })

  it('quitar una etiqueta quita su filtro; las barras plegables muestran un resumen', async () => {
    const api = await setup()
    const tagsBar = screen.getByTestId('tags-accordion')
    expect(tagsBar).not.toHaveAttribute('open')
    expect(within(tagsBar).getByTestId('tags-accordion-summary')).toHaveTextContent('Sellado')
    expect(within(screen.getByTestId('filters-accordion')).getByTestId('filters-accordion-summary')).toHaveTextContent('Nada elegido')
    await userEvent.click(within(tagsBar).getByText('Etiquetas y estado'))
    await userEvent.click(within(tagsBar).getByRole('checkbox', { name: 'Sellado' }))
    await userEvent.click(screen.getByRole('button', { name: 'Aprobar y siguiente' }))
    await waitFor(() => expect(api.publish).toHaveBeenCalled())
    expect(api.publish.mock.calls[0][1].filter_ids).toEqual(['f-original'])
  })

  it('cambiar de categoría limpia la subcategoría elegida', async () => {
    const api = await setup([draftRow({ code: 'VR0001', category: 'variado', subcategory_id: 's-ella' })])
    const sub = form().getByRole('combobox', { name: /Subcategoría/ })
    expect(sub).toHaveValue('s-ella')
    await userEvent.selectOptions(form().getByRole('combobox', { name: 'Categoría' }), 'pokemon')
    expect(sub).toHaveValue('')
    await userEvent.click(screen.getByRole('button', { name: 'Aprobar y siguiente' }))
    await waitFor(() => expect(api.publish).toHaveBeenCalledWith('id-VR0001', expect.objectContaining({ category: 'pokemon', subcategory_id: null }), expect.anything()))
  })
})
