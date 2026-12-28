import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { draftRow, fakeApi, renderAdmin } from './adminHelpers.jsx'

const list = () => [
  draftRow({ code: 'DB1082', status: 'published', stock: 1 }),
  draftRow({ code: 'VR1111', title: 'Album STRANGER THINGS', status: 'published', stock: 5, category: 'variado' }),
  draftRow({ code: 'TMP-ABCDEF12', title: 'Borrador sin revisar', status: 'draft' }),
  draftRow({ code: 'HID001', title: 'Oculto viejo', status: 'hidden' }),
  draftRow({ code: 'SOLD01', title: 'Vendido ya', status: 'sold', stock: 0 }),
]

async function setup(overrides = {}) {
  const api = fakeApi({ listAll: vi.fn(async () => list()), ...overrides })
  renderAdmin('/admin/catalogo/productos', { api })
  await screen.findByTestId('row-DB1082', {}, { timeout: 5000 })
  return api
}

vi.mock('../../src/features/admin/browserImages.js', () => ({
  md5OfFile: vi.fn(async (f) => `md5-${f.name}`),
}))

vi.mock('../../src/features/admin/browserOcr.js', () => ({
  read: vi.fn(async () => ({ text: 'Álbum vacío DRAGON BALL Super - Editorial Navarrete /año 2018 (Cod. DB0106) 30 soles\n=====\nSOLO SE ACEPTAN RECLAMOS', confidence: 90 })),
}))

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('Productos (admin)', () => {
  it('la búsqueda incluye borradores y ocultos', async () => {
    await setup()
    await userEvent.type(screen.getByRole('searchbox'), 'borrador')
    expect(screen.getByTestId('row-TMP-ABCDEF12')).toBeInTheDocument()
    await userEvent.clear(screen.getByRole('searchbox'))
    await userEvent.type(screen.getByRole('searchbox'), 'oculto')
    expect(screen.getByTestId('row-HID001')).toBeInTheDocument()
    expect(screen.queryByTestId('row-DB1082')).toBeNull()
  })

  it('stock 1 → "Marcar como vendido" y no "−1 vendido"', async () => {
    const api = await setup()
    const row = screen.getByTestId('row-DB1082')
    expect(within(row).queryByRole('button', { name: '−1 vendido' })).toBeNull()
    await userEvent.click(within(row).getByRole('button', { name: 'Marcar como vendido' }))
    expect(api.markSold).toHaveBeenCalledWith('id-DB1082')
  })

  it('stock 5 → "−1 vendido" y campo para reponer', async () => {
    const api = await setup()
    const row = screen.getByTestId('row-VR1111')
    await userEvent.click(within(row).getByRole('button', { name: '−1 vendido' }))
    expect(api.decrementStock).toHaveBeenCalledWith('id-VR1111', 5)
    await userEvent.type(within(row).getByRole('spinbutton', { name: 'Reponer stock de VR1111' }), '8')
    await userEvent.click(within(row).getByRole('button', { name: 'Reponer' }))
    expect(api.restock).toHaveBeenCalledWith(expect.objectContaining({ id: 'id-VR1111' }), '8')
  })

  it('vendido → solo "Reponer" habilitado, sin campo vacío ni "Marcar vendido", y vuelve a publicado', async () => {
    const restock = vi.fn(async (row) => ({ ...row, status: 'published', stock: 1 }))
    await setup({ restock })
    const row = screen.getByTestId('row-SOLD01')
    expect(within(row).queryByRole('button', { name: 'Marcar como vendido' })).toBeNull()
    expect(within(row).queryByRole('spinbutton')).toBeNull()
    const btn = within(row).getByRole('button', { name: 'Reponer' })
    expect(btn).toBeEnabled()
    await userEvent.click(btn)
    expect(restock).toHaveBeenCalledWith(expect.objectContaining({ code: 'SOLD01', status: 'sold' }))
    await waitFor(() => expect(within(screen.getByTestId('row-SOLD01')).getByText(/Publicado/)).toBeInTheDocument())
    expect(within(screen.getByTestId('row-SOLD01')).getByRole('button', { name: 'Marcar como vendido' })).toBeInTheDocument()
  })

  it('"Editar" permite cambiar el Estado y lo envía al guardar', async () => {
    const api = await setup()
    const row = screen.getByTestId('row-SOLD01')
    await userEvent.click(within(row).getByRole('button', { name: 'Editar' }))
    await userEvent.selectOptions(within(row).getByRole('combobox', { name: 'Estado de SOLD01' }), 'published')
    await userEvent.click(within(row).getByRole('button', { name: 'Guardar cambios' }))
    await waitFor(() => expect(api.saveProduct).toHaveBeenCalled())
    const [, patch, current] = api.saveProduct.mock.calls[0]
    expect(patch.status).toBe('published')
    expect(current.status).toBe('sold')
  })

  it('"Destacar" pide la posición y llama setFeatured', async () => {
    vi.spyOn(window, 'prompt').mockReturnValue('2')
    const api = await setup()
    await userEvent.click(within(screen.getByTestId('row-DB1082')).getByRole('button', { name: 'Destacar' }))
    expect(window.prompt).toHaveBeenCalled()
    expect(api.setFeatured).toHaveBeenCalledWith('id-DB1082', 2)
  })

  it('"Eliminar" pide confirmación antes de borrar', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const api = await setup()
    const del = () => within(screen.getByTestId('row-DB1082')).getByRole('button', { name: 'Eliminar' })
    await userEvent.click(del())
    expect(api.deleteProduct).not.toHaveBeenCalled()
    confirm.mockReturnValue(true)
    await userEvent.click(del())
    await waitFor(() => expect(api.deleteProduct).toHaveBeenCalledWith(expect.objectContaining({ id: 'id-DB1082' })))
    await waitFor(() => expect(screen.queryByTestId('row-DB1082')).toBeNull())
  })

  it('reordenar fotos guarda images con la nueva portada', async () => {
    const api = await setup()
    const row = screen.getByTestId('row-DB1082')
    await userEvent.click(within(row).getByRole('button', { name: 'Editar' }))
    await userEvent.click(within(row).getByRole('button', { name: 'Mover foto 2 antes' }))
    await userEvent.click(within(row).getByRole('button', { name: 'Guardar cambios' }))
    await waitFor(() => expect(api.saveProduct).toHaveBeenCalled())
    const [, patch] = api.saveProduct.mock.calls[0]
    expect(patch.images.map((i) => i.path)).toEqual(['products/DB1082/b', 'products/DB1082/a'])
    // image_url = images[0].full lo calcula toPatch dentro de saveProduct
    const { toPatch } = await import('../../src/features/admin/adminApi.js')
    expect(toPatch(patch).image_url).toBe('/b-full.webp')
  })

  it('★ elige la portada sin desordenar el resto', async () => {
    const api = await setup()
    const row = screen.getByTestId('row-DB1082')
    await userEvent.click(within(row).getByRole('button', { name: 'Editar' }))
    expect(within(row).getByRole('button', { name: 'Usar foto 1 como portada' })).toBeDisabled()
    await userEvent.click(within(row).getByRole('button', { name: 'Usar foto 2 como portada' }))
    await userEvent.click(within(row).getByRole('button', { name: 'Guardar cambios' }))
    await waitFor(() => expect(api.saveProduct).toHaveBeenCalled())
    const [, patch, current] = api.saveProduct.mock.calls[0]
    expect(patch.images.map((i) => i.path)).toEqual(['products/DB1082/b', 'products/DB1082/a'])
    expect(current.images).toHaveLength(2) // la API compara contra esto para borrar las quitadas
  })

  it('agregar fotos en la edición las sube y las suma al final (con su md5)', async () => {
    const extra = { path: 'products/DB1082/c', full: '/c-full.webp', thumb: '/c-thumb.webp', w: 1, h: 1 }
    const api = await setup({ uploadImages: vi.fn(async () => [extra]) })
    const row = screen.getByTestId('row-DB1082')
    await userEvent.click(within(row).getByRole('button', { name: 'Editar' }))
    fireEvent.change(within(row).getByTestId('add-photos'), { target: { files: [new File(['x'], 'c.jpg', { type: 'image/jpeg' })] } })
    await waitFor(() => expect(within(row).getByAltText('Foto 3')).toBeInTheDocument())
    expect(api.uploadImages).toHaveBeenCalledWith('DB1082', [expect.objectContaining({ md5: 'md5-c.jpg' })], expect.any(Function))
    await userEvent.click(within(row).getByRole('button', { name: 'Guardar cambios' }))
    await waitFor(() => expect(api.saveProduct).toHaveBeenCalled())
    const [, patch] = api.saveProduct.mock.calls[0]
    expect(patch.images.map((i) => i.path)).toEqual(['products/DB1082/a', 'products/DB1082/b', 'products/DB1082/c'])
    expect(patch.file_hashes).toEqual(['m1', 'md5-c.jpg'])
    expect(api.removeImageFiles).not.toHaveBeenCalled()
  })

  // Como en un navegador real: `files` es una FileList viva que se vacía al hacer `input.value = ''`.
  function chooseRealFiles(input, files) {
    const list = [...files]
    Object.defineProperty(input, 'files', { configurable: true, get: () => list })
    Object.defineProperty(input, 'value', {
      configurable: true,
      get: () => (list.length ? 'C:\\fakepath\\x' : ''),
      set: (v) => { if (v === '') list.length = 0 },
    })
    fireEvent.change(input)
  }

  it('regresión: la FileList viva se vacía al limpiar el input y aun así la foto se sube', async () => {
    const extra = { path: 'products/DB1082/c', full: '/c-full.webp', thumb: '/c-thumb.webp', w: 1, h: 1 }
    const api = await setup({ uploadImages: vi.fn(async () => [extra]) })
    const row = screen.getByTestId('row-DB1082')
    await userEvent.click(within(row).getByRole('button', { name: 'Editar' }))
    chooseRealFiles(within(row).getByTestId('add-photos'), [new File(['x'], 'IMG_0001.JPG', { type: 'image/jpeg' })])
    await within(row).findByAltText('Foto 3')
    expect(api.uploadImages).toHaveBeenCalledWith('DB1082', [expect.objectContaining({ md5: 'md5-IMG_0001.JPG' })], expect.any(Function))
    expect(within(row).getByRole('status')).toHaveTextContent('Foto agregada')
  })

  it('mientras sube, el botón dice "Subiendo foto…" y queda deshabilitado', async () => {
    let finish
    const api = await setup({ uploadImages: vi.fn(() => new Promise((r) => { finish = r })) })
    const row = screen.getByTestId('row-DB1082')
    await userEvent.click(within(row).getByRole('button', { name: 'Editar' }))
    chooseRealFiles(within(row).getByTestId('add-photos'), [new File(['x'], 'c.jpg', { type: 'image/jpeg' })])
    expect(await within(row).findByText('Subiendo foto…')).toBeInTheDocument()
    expect(within(row).getByTestId('add-photos')).toBeDisabled()
    await waitFor(() => expect(api.uploadImages).toHaveBeenCalled())
    finish([{ path: 'products/DB1082/c', full: '/c', thumb: '/c', w: 1, h: 1 }])
    expect(await within(row).findByText('+ Agregar fotos')).toBeInTheDocument()
    expect(within(row).getByTestId('add-photos')).not.toBeDisabled()
  })

  it('si la subida falla, el error se ve junto al botón (nunca falla en silencio)', async () => {
    await setup({ uploadImages: vi.fn(async () => { throw new Error('No se pudo subir «c.jpg» a Supabase: Bucket not found') }) })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const row = screen.getByTestId('row-DB1082')
    await userEvent.click(within(row).getByRole('button', { name: 'Editar' }))
    chooseRealFiles(within(row).getByTestId('add-photos'), [new File(['x'], 'c.jpg', { type: 'image/jpeg' })])
    const alert = await within(row).findByRole('alert')
    expect(alert).toHaveTextContent('No se pudo subir «c.jpg» a Supabase: Bucket not found')
    expect(within(row).queryByAltText('Foto 3')).toBeNull()
    expect(within(row).getByText('+ Agregar fotos')).toBeInTheDocument()
  })

  it('un archivo que no es imagen muestra un error claro y no llama a Storage', async () => {
    const api = await setup({ uploadImages: vi.fn() })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const row = screen.getByTestId('row-DB1082')
    await userEvent.click(within(row).getByRole('button', { name: 'Editar' }))
    chooseRealFiles(within(row).getByTestId('add-photos'), [new File(['x'], 'notas.pdf', { type: 'application/pdf' })])
    expect(await within(row).findByRole('alert')).toHaveTextContent('«notas.pdf» no es una imagen')
    expect(api.uploadImages).not.toHaveBeenCalled()
  })

  it('HEIC con type vacío (iPhone) se acepta y se manda a convertir', async () => {
    const api = await setup({ uploadImages: vi.fn(async () => [{ path: 'products/DB1082/h', full: '/h', thumb: '/h', w: 1, h: 1 }]) })
    const row = screen.getByTestId('row-DB1082')
    await userEvent.click(within(row).getByRole('button', { name: 'Editar' }))
    chooseRealFiles(within(row).getByTestId('add-photos'), [new File(['x'], 'IMG_0002.HEIC', { type: '' })])
    await within(row).findByAltText('Foto 3')
    expect(api.uploadImages).toHaveBeenCalledWith('DB1082', [expect.objectContaining({ md5: 'md5-IMG_0002.HEIC' })], expect.any(Function))
  })

  it('subir una foto y quitarla antes de guardar no la deja huérfana en Storage', async () => {
    const extra = { path: 'products/DB1082/c', full: '/c-full.webp', thumb: '/c-thumb.webp', w: 1, h: 1 }
    const api = await setup({ uploadImages: vi.fn(async () => [extra]) })
    const row = screen.getByTestId('row-DB1082')
    await userEvent.click(within(row).getByRole('button', { name: 'Editar' }))
    fireEvent.change(within(row).getByTestId('add-photos'), { target: { files: [new File(['x'], 'c.jpg', { type: 'image/jpeg' })] } })
    await userEvent.click(await within(row).findByRole('button', { name: 'Quitar foto 3' }))
    await userEvent.click(within(row).getByRole('button', { name: 'Guardar cambios' }))
    await waitFor(() => expect(api.removeImageFiles).toHaveBeenCalledWith([extra]))
  })

  it('cerrar sin guardar borra las fotos subidas en esa edición', async () => {
    const extra = { path: 'products/DB1082/c', full: '/c-full.webp', thumb: '/c-thumb.webp', w: 1, h: 1 }
    const api = await setup({ uploadImages: vi.fn(async () => [extra]) })
    const row = screen.getByTestId('row-DB1082')
    await userEvent.click(within(row).getByRole('button', { name: 'Editar' }))
    fireEvent.change(within(row).getByTestId('add-photos'), { target: { files: [new File(['x'], 'c.jpg', { type: 'image/jpeg' })] } })
    await within(row).findByAltText('Foto 3')
    await userEvent.click(within(row).getByRole('button', { name: 'Cerrar' }))
    await waitFor(() => expect(api.removeImageFiles).toHaveBeenCalledWith([extra]))
    expect(api.saveProduct).not.toHaveBeenCalled()
  })

  it('"Traducción al inglés" está plegada y guarda title_en / extras_en / condition_en', async () => {
    const api = await setup()
    const row = screen.getByTestId('row-DB1082')
    await userEvent.click(within(row).getByRole('button', { name: 'Editar' }))
    const details = within(row).getByTestId('english-fields')
    expect(details).not.toHaveAttribute('open')
    await userEvent.click(within(details).getByText('Traducción al inglés (opcional)'))
    expect(details).toHaveAttribute('open')
    await userEvent.type(within(details).getByLabelText('Título (EN)'), 'Dragon Ball Z 3 albums')
    await userEvent.type(within(details).getByLabelText('Estado (EN)'), 'Sealed')
    await userEvent.click(within(row).getByRole('button', { name: 'Guardar cambios' }))
    await waitFor(() => expect(api.saveProduct).toHaveBeenCalled())
    const [, patch] = api.saveProduct.mock.calls[0]
    expect(patch).toMatchObject({ title_en: 'Dragon Ball Z 3 albums', condition_en: 'Sealed' })
  })

  it('si ya tiene traducción, la sección abre sola', async () => {
    await setup({ listAll: vi.fn(async () => [draftRow({ code: 'DB1082', status: 'published', title_en: 'Saved title' })]) })
    const row = screen.getByTestId('row-DB1082')
    await userEvent.click(within(row).getByRole('button', { name: 'Editar' }))
    const details = within(row).getByTestId('english-fields')
    expect(details).toHaveAttribute('open')
    expect(within(details).getByLabelText('Título (EN)')).toHaveValue('Saved title')
  })

  it('"Separar" solo en fotos secundarias: crea un borrador con OCR y quita la foto sin borrarla', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ blob: async () => new Blob(['x']) })))
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const splitImage = vi.fn(async (row, image, form) => ({
      original: { ...row, images: row.images.filter((i) => i.path !== image.path) },
      created: { ...row, id: 'id-new', code: '10000008', title: form.title, status: 'draft', images: [image] },
    }))
    const api = await setup({ splitImage })
    const row = screen.getByTestId('row-DB1082')
    await userEvent.click(within(row).getByRole('button', { name: 'Editar' }))
    expect(within(row).queryByRole('button', { name: 'Separar la foto 1 como producto nuevo' })).toBeNull()
    await userEvent.click(within(row).getByRole('button', { name: 'Separar la foto 2 como producto nuevo' }))
    await waitFor(() => expect(splitImage).toHaveBeenCalled())
    const [, image, form] = splitImage.mock.calls[0]
    expect(image.path).toBe('products/DB1082/b')
    expect(form).toMatchObject({ banner_code: 'DB0106', price: 30 })
    expect(await within(row).findByRole('status')).toHaveTextContent('Foto separada como borrador 10000008.')
    expect(within(row).getAllByRole('img', { name: /^Foto \d/ })).toHaveLength(1)
    expect(screen.getByTestId('row-10000008')).toBeInTheDocument()
    expect(api.removeImageFiles).not.toHaveBeenCalled()
  })

  it('con una sola foto no aparece "Separar"', async () => {
    await setup({ listAll: vi.fn(async () => [draftRow({ images: [{ path: 'p/one', full: '/1.webp', thumb: '/1t.webp' }] })]) })
    const row = screen.getByTestId('row-DB1082')
    await userEvent.click(within(row).getByRole('button', { name: 'Editar' }))
    expect(within(row).queryByRole('button', { name: /Separar/ })).toBeNull()
  })

  it('"Editar": licencia en select y complementarios con chips; se guardan con "Guardar cambios"', async () => {
    const api = await setup()
    const row = screen.getByTestId('row-DB1082')
    await userEvent.click(within(row).getByRole('button', { name: 'Editar' }))
    await userEvent.selectOptions(within(row).getByRole('combobox', { name: 'Licencia (¿Original?)' }), 'remasterizado')
    const editor = within(row).getByTestId('complements-editor')
    expect(editor).toHaveAttribute('open') // fuera de la revisión rápida se ve abierto
    await userEvent.type(within(editor).getByRole('combobox', { name: 'Buscar producto complementario' }), 'stranger')
    await userEvent.click(await within(editor).findByRole('option', { name: /VR1111/ }))
    await userEvent.type(within(editor).getByRole('combobox', { name: 'Buscar producto complementario' }), 'oculto')
    await userEvent.click(await within(editor).findByRole('option', { name: /HID001/ }))
    await userEvent.click(within(editor).getByRole('button', { name: 'Quitar HID001' }))
    expect(within(editor).getByRole('list', { name: 'Complementos elegidos' })).toHaveTextContent('Album STRANGER THINGS')
    await userEvent.click(within(row).getByRole('button', { name: 'Guardar cambios' }))
    await waitFor(() => expect(api.saveProduct).toHaveBeenCalled())
    const [, patch] = api.saveProduct.mock.calls[0]
    expect(patch).toMatchObject({ license_type: 'remasterizado', is_original: false, complementary_product_ids: ['id-VR1111'] })
  })
})
