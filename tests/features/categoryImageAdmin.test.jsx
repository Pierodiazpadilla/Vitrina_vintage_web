import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { fakeApi, renderAdmin } from './adminHelpers.jsx'
import { createAdminApi } from '../../src/features/admin/adminApi.js'
import {
  CATEGORY_ASPECT_CLASS, CATEGORY_IMAGE_SPEC, categoryImageError, categoryImagePath, categoryImageWarnings, isWebpHeader,
} from '../../src/shared/categoryImage.js'
import * as probe from '../../src/features/admin/imageProbe.js'

vi.mock('../../src/features/admin/imageProbe.js', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, readImageSize: vi.fn(async () => ({ width: 600, height: 1217 })) }
})

const WEBP_HEAD = [0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50]
const PNG_HEAD = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]
/** Archivo con cabecera real y relleno hasta `size` bytes. */
const fileOf = (name, type, head, size = 2048) => {
  const bytes = new Uint8Array(size)
  bytes.set(head)
  return new File([bytes], name, { type })
}
const webp = (size) => fileOf('poster.webp', 'image/webp', WEBP_HEAD, size)

describe('Especificación compartida de la imagen de categoría', () => {
  it('600 × 1217 px (600:1217), ≤ 1 MB, .webp; la portada usa la misma proporción', () => {
    expect(CATEGORY_IMAGE_SPEC).toMatchObject({ width: 600, height: 1217, ratioText: '600:1217', maxBytes: 1048576, mime: 'image/webp', ext: '.webp' })
    expect(CATEGORY_ASPECT_CLASS).toBe('aspect-[600/1217]')
    // las ilustraciones publicadas tienen exactamente la medida recomendada
    expect(categoryImageWarnings(600, 1217)).toEqual([])
    expect(categoryImageWarnings(1787, 3625)).toEqual([]) // originales: misma proporción
  })

  it('valida WebP real: MIME, extensión y cabecera RIFF…WEBP; bloquea por peso', () => {
    expect(isWebpHeader(new Uint8Array(WEBP_HEAD))).toBe(true)
    expect(isWebpHeader(new Uint8Array(PNG_HEAD))).toBe(false)
    const ok = { name: 'a.webp', type: 'image/webp', size: 1000 }
    expect(categoryImageError(ok, new Uint8Array(WEBP_HEAD))).toBeNull()
    expect(categoryImageError({ ...ok, name: 'a.png', type: 'image/png' }, new Uint8Array(PNG_HEAD))).toBe('admin.categories.image.notWebp')
    expect(categoryImageError({ ...ok, name: 'a.jpg', type: 'image/jpeg' }, new Uint8Array(WEBP_HEAD))).toBe('admin.categories.image.notWebp')
    // renombrado a .webp pero es un PNG
    expect(categoryImageError(ok, new Uint8Array(PNG_HEAD))).toBe('admin.categories.image.notWebp')
    expect(categoryImageError({ ...ok, size: 1048577 }, new Uint8Array(WEBP_HEAD))).toBe('admin.categories.image.tooHeavy')
  })

  it('advierte proporción > 5 % distinta o resolución menor a la mínima', () => {
    expect(categoryImageWarnings(1200, 741).map((w) => w.key)).toEqual(['admin.categories.image.warnRatio'])
    expect(categoryImageWarnings(300, 609).map((w) => w.key)).toEqual(['admin.categories.image.warnSmall'])
    expect(categoryImageWarnings(620, 1217)).toEqual([]) // 3 % de desvío: tolerado
  })

  it('ruta única categories/<slug>-<timestamp>.webp', () => {
    expect(categoryImagePath('dragon-ball', 1700000000000)).toBe('categories/dragon-ball-1700000000000.webp')
    expect(categoryImagePath('Tazos Raros!', 5)).toBe('categories/tazos-raros-5.webp')
  })
})

/** Cliente de Supabase falso: registra update y storage. */
function fakeClient() {
  const updates = []
  const storage = []
  const client = {
    from: (table) => {
      const q = { table, patch: null, id: null }
      const chain = {
        update: (patch) => { q.patch = patch; return chain },
        eq: (_c, id) => { q.id = id; return chain },
        select: () => chain,
        single: async () => { updates.push(q); return { data: { id: q.id, slug: 'pokemon', ...q.patch }, error: null } },
      }
      return chain
    },
    storage: {
      from: (bucket) => ({
        upload: async (path, body, opts) => { storage.push(['upload', bucket, path, opts.contentType]); return { error: null } },
        remove: async (paths) => { storage.push(['remove', bucket, paths]); return { error: null } },
        getPublicUrl: (path) => ({ data: { publicUrl: `https://x.supabase.co/storage/v1/object/public/catalog/${path}` } }),
      }),
    },
  }
  return { client, updates, storage }
}

describe('adminApi: subir, reemplazar y quitar la imagen de una categoría', () => {
  const old = { id: 'c-pk', slug: 'pokemon', image_url: 'https://x.supabase.co/storage/v1/object/public/catalog/categories/pokemon-1.webp' }

  it('acepta un .webp válido, lo sube con nombre único, guarda image_url y borra la anterior de categories/', async () => {
    const { client, updates, storage } = fakeClient()
    const api = createAdminApi(client, { now: () => 1234 })
    const saved = await api.uploadCategoryImage(old, webp())
    expect(storage[0]).toEqual(['upload', 'catalog', 'categories/pokemon-1234.webp', 'image/webp'])
    expect(updates[0]).toMatchObject({ table: 'categories', id: 'c-pk', patch: { image_url: 'https://x.supabase.co/storage/v1/object/public/catalog/categories/pokemon-1234.webp' } })
    expect(saved.image_url).toContain('pokemon-1234.webp')
    expect(storage[1]).toEqual(['remove', 'catalog', ['categories/pokemon-1.webp']])
  })

  it('rechaza PNG/JPG o un archivo que no es WebP real, sin subir nada', async () => {
    const { client, updates, storage } = fakeClient()
    const api = createAdminApi(client)
    await expect(api.uploadCategoryImage(old, fileOf('a.png', 'image/png', PNG_HEAD))).rejects.toThrow('admin.categories.image.notWebp')
    await expect(api.uploadCategoryImage(old, fileOf('a.jpg', 'image/jpeg', [0xff, 0xd8, 0xff]))).rejects.toThrow('admin.categories.image.notWebp')
    await expect(api.uploadCategoryImage(old, fileOf('falso.webp', 'image/webp', PNG_HEAD))).rejects.toThrow('admin.categories.image.notWebp')
    await expect(api.uploadCategoryImage(old, webp(CATEGORY_IMAGE_SPEC.maxBytes + 1))).rejects.toThrow('admin.categories.image.tooHeavy')
    expect(storage).toEqual([])
    expect(updates).toEqual([])
  })

  it('Quitar imagen: image_url = null y borra el archivo de categories/; una URL externa no se toca', async () => {
    const { client, updates, storage } = fakeClient()
    const api = createAdminApi(client)
    await api.removeCategoryImage(old)
    expect(updates[0].patch).toEqual({ image_url: null })
    expect(storage).toEqual([['remove', 'catalog', ['categories/pokemon-1.webp']]])
    const ext = fakeClient()
    await createAdminApi(ext.client).removeCategoryImage({ ...old, image_url: 'https://otro.test/foto.webp' })
    expect(ext.updates[0].patch).toEqual({ image_url: null })
    expect(ext.storage).toEqual([])
  })

  it('editar nombre u orden nunca pisa image_url con un valor viejo', async () => {
    const { client, updates } = fakeClient()
    await createAdminApi(client).updateTaxon('category', 'c-pk', { name_es: 'Pokémon', slug: 'pokemon', sort_order: '1', is_active: true, image_url: 'https://viejo.test/x.webp' })
    expect(updates[0].patch).not.toHaveProperty('image_url')
  })
})

describe('/admin → Categorías: Imagen de portada', () => {
  async function editPokemon(api) {
    renderAdmin('/admin/catalogo/categorias', { api })
    await screen.findByRole('heading', { name: 'CATEGORÍAS Y FILTROS' }, { timeout: 5000 })
    await userEvent.click(within(screen.getByTestId('taxon-pokemon')).getByRole('button', { name: 'Editar' }))
    return within(screen.getByRole('form', { name: 'Editar Pokémon' }))
  }
  const choose = async (form, file) => {
    fireEvent.change(form.getByTestId('category-image-input'), { target: { files: [file] } })
    await new Promise((r) => setTimeout(r, 0))
  }

  it('muestra la especificación exacta (.webp + 600 × 1217 px), la nota de respaldo y la vista previa con la misma tarjeta', async () => {
    const form = await editPokemon(fakeApi())
    expect(form.getByTestId('category-image-spec')).toHaveTextContent('Formato obligatorio .webp · medida recomendada 600 × 1217 px (relación 600:1217) · peso máximo 1 MB.')
    expect(form.getByTestId('category-image-input')).toHaveAttribute('accept', 'image/webp')
    expect(form.getByText(/las categorías base vuelven a mostrar su ilustración predeterminada y las categorías nuevas muestran una foto de sus productos/)).toBeInTheDocument()
    const preview = form.getByTestId('category-image-preview')
    expect(preview).toHaveClass(CATEGORY_ASPECT_CLASS, 'vv-box')
    expect(preview.querySelector('img').getAttribute('src')).toContain('/images/categorias/Pokemon.webp') // predeterminada
    expect(form.getByText('Predeterminada')).toBeInTheDocument()
    expect(form.queryByRole('button', { name: 'Quitar imagen' })).toBeNull() // sin imagen propia no hay nada que quitar
  })

  it('acepta un .webp válido y al guardar actualiza categories.image_url', async () => {
    const api = fakeApi()
    const form = await editPokemon(api)
    const file = webp()
    await choose(form, file)
    expect(await form.findByText('Se subirá al guardar.')).toBeInTheDocument()
    expect(form.queryByRole('alert')).toBeNull()
    await userEvent.click(form.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(api.uploadCategoryImage).toHaveBeenCalledWith(expect.objectContaining({ id: 'c-pk', slug: 'pokemon' }), file))
  })

  it('rechaza .png/.jpg o un falso .webp con un mensaje claro y no sube nada', async () => {
    const api = fakeApi()
    const form = await editPokemon(api)
    for (const bad of [fileOf('a.png', 'image/png', PNG_HEAD), fileOf('a.jpg', 'image/jpeg', [0xff, 0xd8, 0xff]), fileOf('falso.webp', 'image/webp', PNG_HEAD)]) {
      await choose(form, bad)
      expect(await form.findByRole('alert')).toHaveTextContent('El archivo no es WebP: solo se aceptan imágenes .webp reales.')
    }
    await userEvent.click(form.getByRole('button', { name: 'Guardar' }))
    await new Promise((r) => setTimeout(r, 0))
    expect(api.uploadCategoryImage).not.toHaveBeenCalled()
  })

  it('bloquea si pesa más de 1 MB y advierte (sin bloquear) por proporción o resolución', async () => {
    const api = fakeApi()
    const form = await editPokemon(api)
    await choose(form, webp(CATEGORY_IMAGE_SPEC.maxBytes + 10))
    expect(await form.findByRole('alert')).toHaveTextContent('La imagen pesa más de 1 MB')

    probe.readImageSize.mockResolvedValueOnce({ width: 1200, height: 741 })
    await choose(form, webp())
    const warnings = await form.findByTestId('category-image-warnings')
    expect(warnings).toHaveTextContent('Proporción distinta: 1200 × 741 px no es 600:1217; la imagen se recortará en la tarjeta.')
    probe.readImageSize.mockResolvedValueOnce({ width: 300, height: 609 })
    await choose(form, webp())
    expect(await form.findByText(/Resolución baja: 300 × 609 px; se recomienda al menos 400 px/)).toBeInTheDocument()
    await userEvent.click(form.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(api.uploadCategoryImage).toHaveBeenCalledTimes(1)) // la advertencia no bloquea
  })

  it('"Quitar imagen" pide confirmación y limpia image_url (borrando el archivo previo en la API)', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const custom = 'https://cdn.test/storage/v1/object/public/catalog/categories/pokemon-1.webp'
    const api = fakeApi({
      listTaxonomy: vi.fn(async () => {
        const { TAXONOMY } = await import('./adminHelpers.jsx')
        const t = structuredClone(TAXONOMY)
        t.categories = t.categories.map((c) => (c.slug === 'pokemon' ? { ...c, image_url: custom } : c))
        return t
      }),
    })
    const form = await editPokemon(api)
    expect(form.getByTestId('category-image-preview').querySelector('img')).toHaveAttribute('src', custom)
    expect(form.getByText('Personalizada')).toBeInTheDocument()
    await userEvent.click(form.getByRole('button', { name: 'Quitar imagen' }))
    expect(window.confirm).toHaveBeenCalledWith('¿Quitar la imagen personalizada de "Pokémon"?')
    await waitFor(() => expect(api.removeCategoryImage).toHaveBeenCalledWith(expect.objectContaining({ id: 'c-pk', image_url: custom })))
    expect(await screen.findByText('Se quitó la imagen de Pokémon.')).toBeInTheDocument()
    vi.restoreAllMocks()
  })

  it('al crear una categoría con imagen, la sube con la categoría ya creada', async () => {
    const api = fakeApi()
    renderAdmin('/admin/catalogo/categorias', { api })
    const form = within(await screen.findByRole('form', { name: 'Nueva categoría' }, { timeout: 5000 }))
    await userEvent.type(form.getByRole('textbox', { name: 'Nombre (ES)' }), 'Tazos')
    const file = webp()
    await choose(form, file)
    await userEvent.click(form.getByRole('button', { name: 'Crear' }))
    await waitFor(() => expect(api.uploadCategoryImage).toHaveBeenCalledWith(expect.objectContaining({ id: 'new-category', name_es: 'Tazos' }), file))
  })
})
