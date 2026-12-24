import { screen, waitFor, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { fakeApi, renderAdmin } from './adminHelpers.jsx'

vi.mock('../../src/features/admin/browserOcr.js', () => ({
  read: vi.fn(async () => ({ text: '250 soles. Dragon Ball Z 3 álbum. Navarrete original, año 1999. (Cod. DB1082)', confidence: 88 })),
}))
vi.mock('../../src/features/admin/browserImages.js', () => ({
  md5OfFile: vi.fn(async (f) => (f.name === 'b.jpg' ? 'bbbbbbbbbbbbbbbb' : '3f9a1c2b00000000')),
}))

import * as browserOcr from '../../src/features/admin/browserOcr.js'

const photo = (name = 'a.jpg') => new File(['x'], name, { type: 'image/jpeg' })

async function pick(api, files = [photo()]) {
  renderAdmin('/admin/catalogo/nuevo', { api })
  const input = await screen.findByTestId('file-input', {}, { timeout: 5000 })
  fireEvent.change(input, { target: { files } })
  return screen.findByRole('textbox', { name: 'Título' }, { timeout: 5000 })
}

beforeEach(() => {
  globalThis.URL.createObjectURL = vi.fn(() => 'blob:x')
  globalThis.URL.revokeObjectURL = vi.fn()
})

describe('Nuevo producto', () => {
  it('lee la foto y prellena el formulario; el código es el generado, no el del banner', async () => {
    const title = await pick(fakeApi())
    expect(browserOcr.read).toHaveBeenCalled()
    expect(title).toHaveValue('Dragon Ball Z 3 álbum')
    expect(screen.getByRole('textbox', { name: /Código/ })).toHaveValue('10000007')
    expect(screen.getByRole('spinbutton', { name: /Precio/ })).toHaveValue(250)
    expect(screen.getByRole('textbox', { name: 'Editorial' })).toHaveValue('Navarrete')
  })

  it('si ya existe, ofrece agregar las fotos al producto existente', async () => {
    const existing = { id: 'e1', code: 'DB1082', title: 'Dragon Ball Z 3 álbum', status: 'published', images: [], file_hashes: [] }
    const api = fakeApi({ findDuplicates: vi.fn(async () => [existing]) })
    await pick(api)
    expect(api.findDuplicates).toHaveBeenCalledWith({ code: 'DB1082', md5s: ['3f9a1c2b00000000'] })
    await userEvent.click(screen.getByRole('button', { name: 'Agregar fotos al producto existente' }))
    await waitFor(() => expect(api.appendImages).toHaveBeenCalledWith(existing, expect.any(Array), ['3f9a1c2b00000000']))
    expect(await screen.findByText(/Fotos agregadas a DB1082/)).toBeInTheDocument()
  })

  it('"Guardar borrador" guarda como draft aunque falten datos', async () => {
    const api = fakeApi()
    await pick(api)
    await userEvent.click(screen.getByRole('button', { name: 'Guardar borrador' }))
    await waitFor(() => expect(api.createProduct).toHaveBeenCalledWith(expect.objectContaining({ code: '10000007', images: expect.any(Array) }), 'draft'))
  })

  it('"Publicar" respeta validateForPublish (falta categoría) y no sube nada', async () => {
    const api = fakeApi()
    await pick(api)
    await userEvent.click(screen.getByRole('button', { name: 'Publicar' }))
    expect(await screen.findByText('Falta la categoría')).toBeInTheDocument()
    expect(api.uploadImages).not.toHaveBeenCalled()
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Categoría' }), 'dragon-ball')
    await userEvent.click(screen.getByRole('button', { name: 'Publicar' }))
    await waitFor(() => expect(api.createProduct).toHaveBeenCalledWith(expect.objectContaining({ category: 'dragon-ball' }), 'published'))
  })

  it('sin código en el banner no avisa nada: el código ya está generado', async () => {
    browserOcr.read.mockResolvedValueOnce({ text: 'Album sin código ni precio', confidence: 90 })
    const api = fakeApi()
    await pick(api)
    expect(screen.getByRole('textbox', { name: /Código/ })).toHaveValue('10000007')
    expect(screen.queryByText('No se leyó el código')).toBeNull()
    expect(api.findDuplicates).toHaveBeenCalledWith({ code: null, md5s: ['3f9a1c2b00000000'] })
  })

  it('marcar "Preventa" permite publicar sin precio', async () => {
    browserOcr.read.mockResolvedValueOnce({ text: 'Álbum Dragon Ball Z portada metálica (Cod. PV0001) original', confidence: 90 })
    const api = fakeApi()
    await pick(api)
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Categoría' }), 'dragon-ball')
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Licencia (¿Original?)' }), 'original')
    await userEvent.click(screen.getByRole('checkbox', { name: 'Preventa' }))
    await userEvent.click(screen.getByRole('button', { name: 'Publicar' }))
    await waitFor(() => expect(api.createProduct).toHaveBeenCalledWith(expect.objectContaining({ is_preorder: true, price: '' }), 'published'))
  })

  it('★ portada y orden: se suben en el orden elegido; el OCR leyó la primera', async () => {
    const api = fakeApi()
    await pick(api, [photo('a.jpg'), photo('b.jpg')])
    expect(browserOcr.read).toHaveBeenCalledWith(expect.objectContaining({ name: 'a.jpg' }))
    await userEvent.click(screen.getByRole('button', { name: 'Usar foto 2 como portada' }))
    await userEvent.click(screen.getByRole('button', { name: 'Guardar borrador' }))
    await waitFor(() => expect(api.uploadImages).toHaveBeenCalled())
    expect(api.uploadImages.mock.calls[0][1].map((i) => i.file.name)).toEqual(['b.jpg', 'a.jpg'])
    await waitFor(() => expect(api.createProduct).toHaveBeenCalledWith(expect.objectContaining({ file_hashes: ['bbbbbbbbbbbbbbbb', '3f9a1c2b00000000'] }), 'draft'))
    expect(URL.revokeObjectURL).not.toHaveBeenCalled() // reordenar no rompe las vistas previas
  })

  it('agregar más fotos no vuelve a leer el OCR ni borra lo escrito; quitar actualiza los md5', async () => {
    const api = fakeApi()
    const title = await pick(api, [photo('a.jpg')])
    await userEvent.clear(title)
    await userEvent.type(title, 'Mi título')
    browserOcr.read.mockClear()
    fireEvent.change(screen.getByTestId('add-photos'), { target: { files: [photo('b.jpg'), photo('a.jpg')] } })
    expect(await screen.findByAltText('Foto 2')).toBeInTheDocument()
    expect(screen.queryByAltText('Foto 3')).toBeNull() // a.jpg repetida se ignora
    expect(browserOcr.read).not.toHaveBeenCalled()
    expect(screen.getByRole('textbox', { name: 'Título' })).toHaveValue('Mi título')
    await userEvent.click(screen.getByRole('button', { name: 'Quitar foto 1' }))
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(1)
    await userEvent.click(screen.getByRole('button', { name: 'Guardar borrador' }))
    await waitFor(() => expect(api.createProduct).toHaveBeenCalledWith(expect.objectContaining({ file_hashes: ['bbbbbbbbbbbbbbbb'] }), 'draft'))
  })

  it('licencia "Sin definir" no deja publicar; los complementarios viajan al crear', async () => {
    browserOcr.read.mockResolvedValueOnce({ text: 'Álbum Dragon Ball Z (Cod. PV0009) 90 soles', confidence: 90 })
    const api = fakeApi({ listAll: vi.fn(async () => [{ id: 'id-MICA', code: 'MICA01', title: 'Micas x10', status: 'published', stock: 3 }]) })
    await pick(api)
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Categoría' }), 'dragon-ball')
    expect(screen.getByRole('combobox', { name: 'Licencia (¿Original?)' })).toHaveValue('')
    await userEvent.click(screen.getByRole('button', { name: 'Publicar' }))
    expect(await screen.findByText('Indica la licencia: original, réplica o licenciado')).toBeInTheDocument()
    expect(api.createProduct).not.toHaveBeenCalled()
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Licencia (¿Original?)' }), 'licenciado')
    await userEvent.type(screen.getByRole('combobox', { name: 'Buscar producto complementario' }), 'mica')
    await userEvent.click(await screen.findByRole('option', { name: /MICA01/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Publicar' }))
    await waitFor(() => expect(api.createProduct).toHaveBeenCalledWith(
      expect.objectContaining({ license_type: 'licenciado', complementary_product_ids: ['id-MICA'] }),
      'published',
    ))
  })
})
