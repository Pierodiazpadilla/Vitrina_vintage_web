import { createAdminApi, folderOf, toPatch, ValidationError } from '../../src/features/admin/adminApi.js'

/** Cliente de Supabase falso: registra la cadena de llamadas y responde `result`. */
function fakeClient(result = { data: {}, error: null }) {
  const calls = []
  const storageCalls = []
  const chain = (table) => {
    const q = { table, ops: [] }
    calls.push(q)
    const proxy = new Proxy({}, {
      get(_t, prop) {
        if (prop === 'then') return (resolve, reject) => Promise.resolve(typeof result === 'function' ? result(q) : result).then(resolve, reject)
        return (...args) => {
          q.ops.push([prop, ...args])
          return proxy
        }
      },
    })
    return proxy
  }
  const client = {
    from: (table) => chain(table),
    storage: {
      from: (bucket) => ({
        upload: async (path, body, opts) => { storageCalls.push(['upload', bucket, path, opts]); return { error: null } },
        remove: async (paths) => { storageCalls.push(['remove', bucket, paths]); return { error: null } },
        getPublicUrl: (path) => ({ data: { publicUrl: `https://cdn.test/${path}` } }),
      }),
    },
  }
  const op = (q, name) => q.ops.find(([n]) => n === name)
  return { client, calls, storageCalls, op }
}

const valid = { code: 'pk0001', title: 'Album', price: 100, category: 'pokemon', is_original: true, stock: 1, is_preorder: false }

describe('adminApi', () => {
  it('publish con un producto inválido rechaza con los mensajes y no llama al cliente', async () => {
    const { client, calls } = fakeClient()
    const api = createAdminApi(client)
    const err = await api.publish('id1', { ...valid, price: 0, is_original: null }).catch((e) => e)
    expect(err).toBeInstanceOf(ValidationError)
    expect(err.errors).toEqual(expect.arrayContaining(['Falta el precio', 'Indica la licencia']))
    expect(calls).toHaveLength(0)
  })

  it('publish válido: published, published_at y admin_edited', async () => {
    const { client, calls, op } = fakeClient()
    await createAdminApi(client).publish('id1', valid)
    const patch = op(calls[0], 'update')[1]
    expect(patch).toMatchObject({ status: 'published', admin_edited: true })
    expect(patch).not.toHaveProperty('code') // inmutable: nunca viaja en un UPDATE
    expect(patch.published_at).toBeTruthy()
    expect(op(calls[0], 'eq')).toEqual(['eq', 'id', 'id1'])
  })

  it('decrementStock sobre stock 1 envía { stock: 0, status: "sold" }', async () => {
    const { client, calls, op } = fakeClient()
    await createAdminApi(client).decrementStock('id1', 1)
    expect(op(calls[0], 'update')[1]).toMatchObject({ stock: 0, status: 'sold' })
  })

  it('decrementStock sobre stock 5 deja 4', async () => {
    const { client, calls, op } = fakeClient()
    await createAdminApi(client).decrementStock('id1', 5)
    expect(op(calls[0], 'update')[1]).toEqual({ stock: 4, admin_edited: true })
  })

  it('saveProduct siempre incluye admin_edited: true', async () => {
    const { client, calls, op } = fakeClient()
    await createAdminApi(client).saveProduct('id1', { title: 'Nuevo' })
    expect(op(calls[0], 'update')[1]).toEqual({ title: 'Nuevo', admin_edited: true })
  })

  it('restock de un vendido lo vuelve a publicar', async () => {
    const { client, calls, op } = fakeClient()
    await createAdminApi(client).restock({ id: 'id1', status: 'sold', published_at: '2026-01-01' }, 3)
    expect(op(calls[0], 'update')[1]).toEqual({ stock: 3, status: 'published', admin_edited: true })
  })

  it('restock sin cantidad de un vendido con stock 0 lo publica con stock 1', async () => {
    const { client, calls, op } = fakeClient()
    await createAdminApi(client).restock({ id: 'id1', status: 'sold', stock: 0, published_at: '2026-01-01' })
    expect(op(calls[0], 'update')[1]).toEqual({ stock: 1, status: 'published', admin_edited: true })
  })

  it('restock de un publicado con stock 0 asegura stock 1', async () => {
    const { client, calls, op } = fakeClient()
    await createAdminApi(client).restock({ id: 'id1', status: 'published', stock: 0, published_at: '2026-01-01' })
    expect(op(calls[0], 'update')[1]).toEqual({ stock: 1, status: 'published', admin_edited: true })
  })

  it('restock no publica borradores ni ocultos', async () => {
    const { client, calls, op } = fakeClient()
    await createAdminApi(client).restock({ id: 'id1', status: 'hidden', stock: 0 }, 2)
    expect(op(calls[0], 'update')[1]).toEqual({ stock: 2, admin_edited: true })
  })

  it('saveProduct de vendido a Publicado valida, pone status y stock ≥ 1', async () => {
    const { client, calls, op } = fakeClient()
    await createAdminApi(client).saveProduct('id1', { ...valid, stock: 0, status: 'published' }, { status: 'sold', published_at: '2026-01-01' })
    expect(op(calls[0], 'update')[1]).toMatchObject({ status: 'published', stock: 1, admin_edited: true })
  })

  it('saveProduct a Publicado con datos incompletos rechaza sin llamar al cliente', async () => {
    const { client, calls } = fakeClient()
    const err = await createAdminApi(client).saveProduct('id1', { ...valid, price: 0, status: 'published' }, { status: 'draft' }).catch((e) => e)
    expect(err).toBeInstanceOf(ValidationError)
    expect(calls).toHaveLength(0)
  })

  it('saveProduct a Vendido deja el stock en 0', async () => {
    const { client, calls, op } = fakeClient()
    await createAdminApi(client).saveProduct('id1', { ...valid, stock: 3, status: 'sold' }, { status: 'published' })
    expect(op(calls[0], 'update')[1]).toMatchObject({ status: 'sold', stock: 0 })
  })

  it('deleteProduct borra fotos full y thumb y luego la fila', async () => {
    const { client, calls, storageCalls, op } = fakeClient()
    await createAdminApi(client).deleteProduct({ id: 'id1', images: [{ path: 'products/X/a' }] })
    expect(storageCalls[0]).toEqual(['remove', 'catalog', ['products/X/a-full.webp', 'products/X/a-thumb.webp']])
    expect(op(calls[0], 'delete')).toBeTruthy()
  })

  it('uploadImages sube full y thumb webp por foto', async () => {
    const { client, storageCalls } = fakeClient()
    const api = createAdminApi(client, { toWebpVariants: async () => ({ full: 'F', thumb: 'T', w: 1200, h: 800 }) })
    const images = await api.uploadImages('db1', [{ file: {}, md5: 'abcdef0123456789' }])
    expect(storageCalls.map((c) => c[2])).toEqual(['products/DB1/abcdef012345-full.webp', 'products/DB1/abcdef012345-thumb.webp'])
    expect(images[0]).toEqual({ path: 'products/DB1/abcdef012345', full: 'https://cdn.test/products/DB1/abcdef012345-full.webp', thumb: 'https://cdn.test/products/DB1/abcdef012345-thumb.webp', w: 1200, h: 800 })
  })

  it('uploadImages: si Supabase rechaza la subida, el error dice qué foto y por qué', async () => {
    const { client } = fakeClient()
    client.storage.from = () => ({ upload: async () => ({ error: { message: 'new row violates row-level security policy' } }), getPublicUrl: () => ({ data: {} }) })
    const api = createAdminApi(client, { toWebpVariants: async () => ({ full: 'F', thumb: 'T', w: 1, h: 1 }) })
    await expect(api.uploadImages('db1', [{ file: { name: 'IMG_1.jpg' }, md5: 'abcdef0123456789' }]))
      .rejects.toThrow('No se pudo subir «IMG_1.jpg» a Supabase: new row violates row-level security policy')
  })

  it('uploadImages: si el navegador creó JPEG (sin webp), el contentType dice image/jpeg', async () => {
    const { client, storageCalls } = fakeClient()
    const jpeg = new Blob(['j'], { type: 'image/jpeg' })
    const api = createAdminApi(client, { toWebpVariants: async () => ({ full: jpeg, thumb: jpeg, w: 1, h: 1 }) })
    await api.uploadImages('db1', [{ file: {}, md5: 'abcdef0123456789' }])
    expect(storageCalls.map((c) => c[3].contentType)).toEqual(['image/jpeg', 'image/jpeg'])
  })

  it('findDuplicates busca por código real y por MD5', async () => {
    const { client, calls } = fakeClient({ data: [{ id: 'x' }], error: null })
    const found = await createAdminApi(client).findDuplicates({ code: 'db1082', md5s: ['m1'] })
    expect(found).toEqual([{ id: 'x' }])
    expect(calls[0].ops).toContainEqual(['eq', 'code', 'DB1082'])
    expect(calls[1].ops).toContainEqual(['overlaps', 'file_hashes', ['m1']])
  })

  it('findDuplicates ignora códigos temporales', async () => {
    const { client, calls } = fakeClient({ data: [], error: null })
    await createAdminApi(client).findDuplicates({ code: 'TMP-1', md5s: [] })
    expect(calls).toHaveLength(0)
  })

  it('un código repetido se explica en español', async () => {
    const { client } = fakeClient({ data: null, error: { code: '23505', message: 'duplicate key' } })
    await expect(createAdminApi(client).createProduct({ code: '10000007', title: 'X' })).rejects.toThrow('Ya existe otro producto con ese código.')
  })
})

describe('toPatch y folderOf', () => {
  it('normaliza código, números, versiones y portada', () => {
    const p = toPatch({ code: ' tmp-ab ', price: '', year: '1999', variants: [{ label: 'Tapa dura', price: '90' }, { label: 'Tapa blanda', price: '60' }], images: [{ full: 'f1' }] })
    expect(p).not.toHaveProperty('code')
    expect(p).not.toHaveProperty('code_is_temp')
    expect(p).toMatchObject({ price: 60, year: 1999, image_url: 'f1' })
  })
  it('carpeta de origen', () => {
    expect(folderOf({ source_files: ['_1 DRAGON BALL/LICENCIADOS/x.jpg'] })).toBe('_1 DRAGON BALL/LICENCIADOS')
    expect(folderOf({ source_files: [] })).toBe('Cargados a mano')
  })
})

describe('adminApi — fotos y banners', () => {
  const img = (p) => ({ path: `products/DB1/${p}`, full: `/${p}-full.webp`, thumb: `/${p}-thumb.webp` })

  it('saveProduct borra de Storage solo las fotos quitadas, después de guardar', async () => {
    const saved = { id: 'id1', images: [img('b')] }
    const { client, storageCalls } = fakeClient({ data: saved, error: null })
    await createAdminApi(client).saveProduct('id1', { images: [img('b')] }, { images: [img('a'), img('b')] })
    expect(storageCalls).toEqual([['remove', 'catalog', ['products/DB1/a-full.webp', 'products/DB1/a-thumb.webp']]])
  })

  it('publish con la fila actual borra de Storage las fotos quitadas, después de publicar', async () => {
    const valid = { code: 'DB1', title: 'Album', price: 100, category: 'pokemon', license_type: 'original', stock: 1, is_preorder: false }
    const { client, storageCalls } = fakeClient({ data: { id: 'id1', images: [img('b')] }, error: null })
    await createAdminApi(client).publish('id1', { ...valid, images: [img('b')] }, { images: [img('a'), img('b')] })
    expect(storageCalls).toEqual([['remove', 'catalog', ['products/DB1/a-full.webp', 'products/DB1/a-thumb.webp']]])
  })

  it('toPatch guarda license_type y complementary_product_ids sin repetidos ni vacíos', () => {
    expect(toPatch({ license_type: 'licenciado', complementary_product_ids: ['a', 'b', 'a', '', null] }))
      .toEqual({ license_type: 'licenciado', complementary_product_ids: ['a', 'b'] })
  })

  it('saveProduct sin cambios de fotos no toca Storage; si falla el update tampoco', async () => {
    const ok = fakeClient({ data: { id: 'id1' }, error: null })
    await createAdminApi(ok.client).saveProduct('id1', { title: 'x' }, { images: [img('a')] })
    expect(ok.storageCalls).toEqual([])
    const bad = fakeClient({ data: null, error: { message: 'boom' } })
    await expect(createAdminApi(bad.client).saveProduct('id1', { images: [] }, { images: [img('a')] })).rejects.toThrow('boom')
    expect(bad.storageCalls).toEqual([])
  })

  it('deleteProduct borra full + thumb de cada foto', async () => {
    const { client, storageCalls } = fakeClient({ data: null, error: null })
    await createAdminApi(client).deleteProduct({ id: 'id1', images: [img('a')] })
    expect(storageCalls[0]).toEqual(['remove', 'catalog', ['products/DB1/a-full.webp', 'products/DB1/a-thumb.webp']])
  })

  it('toBannerPatch limpia textos y valida el enlace', async () => {
    const { toBannerPatch } = await import('../../src/features/admin/adminApi.js')
    expect(toBannerPatch({ title: '  Preventa ', subtitle: '', link_url: '/?cat=anime', is_active: 1, sort_order: '2', extra: 'x' }))
      .toEqual({ title: 'Preventa', subtitle: null, link_url: '/?cat=anime', is_active: true, sort_order: 2 })
    expect(() => toBannerPatch({ link_url: 'javascript:alert(1)' })).toThrow()
    expect(toBannerPatch({ edge_style: 'solid' })).toEqual({ edge_style: 'solid' })
    expect(toBannerPatch({ edge_style: '<script>' })).toEqual({ edge_style: 'blur' })
  })

  const bannerDeps = { toWebpVariants: vi.fn(async () => ({ full: 'blob', thumb: 'blob', w: 1600, h: 600 })), randomId: () => 'r1' }

  it('createBanner sube a catalog/banners/ y crea la fila con la URL pública', async () => {
    const { client, calls, storageCalls, op } = fakeClient((q) => ({ data: { id: 'b1', ...op(q, 'insert')?.[1] }, error: null }))
    const row = await createAdminApi(client, bannerDeps).createBanner({ title: 'Mundial', link_url: '/p/x', is_active: true, sort_order: 3 }, new Blob(['x']))
    expect(bannerDeps.toWebpVariants).toHaveBeenCalledWith(expect.anything(), {}, { fullMax: 1920 })
    expect(storageCalls[0]).toEqual(['upload', 'catalog', 'banners/r1.webp', { contentType: 'image/webp', upsert: false }])
    expect(calls[0].table).toBe('banners')
    expect(row).toMatchObject({ title: 'Mundial', link_url: '/p/x', sort_order: 3, image_url: 'https://cdn.test/banners/r1.webp' })
  })

  it('createBanner con enlace inválido no sube nada', async () => {
    const { client, storageCalls } = fakeClient()
    await expect(createAdminApi(client, bannerDeps).createBanner({ link_url: 'javascript:x' }, new Blob(['x']))).rejects.toThrow()
    await expect(createAdminApi(client, bannerDeps).createBanner({ title: 'x' }, null)).rejects.toThrow('Elige una imagen')
    expect(storageCalls).toEqual([])
  })

  it('createBanner: si falla la fila, borra la imagen subida', async () => {
    const { client, storageCalls } = fakeClient({ data: null, error: { message: 'rls' } })
    await expect(createAdminApi(client, bannerDeps).createBanner({ title: 'x' }, new Blob(['x']))).rejects.toThrow('rls')
    expect(storageCalls.map((c) => c[0])).toEqual(['upload', 'remove'])
    expect(storageCalls[1][2]).toEqual(['banners/r1.webp'])
  })

  it('deleteBanner borra la fila y solo imágenes de banners/', async () => {
    const { client, calls, storageCalls, op } = fakeClient({ data: null, error: null })
    const api = createAdminApi(client)
    await api.deleteBanner({ id: 'b1', image_url: 'https://x.supabase.co/storage/v1/object/public/catalog/banners/r1.webp' })
    expect(op(calls[0], 'delete')).toBeTruthy()
    expect(storageCalls).toEqual([['remove', 'catalog', ['banners/r1.webp']]])
    await api.deleteBanner({ id: 'b2', image_url: 'https://x.supabase.co/storage/v1/object/public/catalog/products/A/a-full.webp' })
    expect(storageCalls).toHaveLength(1)
  })

  it('reorderBanners actualiza solo las filas indicadas', async () => {
    const { client, calls, op } = fakeClient({ data: null, error: null })
    await createAdminApi(client).reorderBanners([{ id: 'a', sort_order: 1 }, { id: 'b', sort_order: 0 }])
    expect(calls.map((q) => [op(q, 'update')[1], op(q, 'eq')[2]])).toEqual([[{ sort_order: 1 }, 'a'], [{ sort_order: 0 }, 'b']])
  })
})

describe('adminApi — traducciones y tipo de cambio', () => {
  it('toPatch acepta las traducciones al inglés y vacías quedan en null', () => {
    const patch = toPatch({ title: 'Álbum', title_en: '  World Cup album ', extras_en: '   ', condition_en: '' })
    expect(patch).toMatchObject({ title_en: 'World Cup album', extras_en: null, condition_en: null })
  })

  it('updateExchangeRate valida y actualiza solo la fila 1 de store_settings', async () => {
    const { client, calls, op } = fakeClient({ data: { id: 1, usd_exchange_rate: 3.8 }, error: null })
    const row = await createAdminApi(client).updateExchangeRate('3,80')
    expect(row.usd_exchange_rate).toBe(3.8)
    expect(calls[0].table).toBe('store_settings')
    expect(op(calls[0], 'update')).toEqual(['update', { usd_exchange_rate: 3.8 }])
    expect(op(calls[0], 'eq')).toEqual(['eq', 'id', 1])
  })

  it('updateExchangeRate con un valor inválido no llama al cliente', async () => {
    const { client, calls } = fakeClient()
    await expect(createAdminApi(client).updateExchangeRate('0')).rejects.toThrow(/mayor que 0/)
    await expect(createAdminApi(client).updateExchangeRate('abc')).rejects.toThrow(/números/)
    expect(calls).toHaveLength(0)
  })

  it('getSettings lee la fila 1', async () => {
    const { client, calls, op } = fakeClient({ data: { id: 1, usd_exchange_rate: '3.7500' }, error: null })
    expect(await createAdminApi(client).getSettings()).toEqual({ id: 1, usd_exchange_rate: '3.7500' })
    expect(calls[0].table).toBe('store_settings')
    expect(op(calls[0], 'eq')).toEqual(['eq', 'id', 1])
  })

  describe('splitImage (Separar)', () => {
    const row = {
      id: 'orig', code: 'DB0039', title: 'Album DBS', category: 'dragon-ball', is_original: true, era: null, discount_percent: 0,
      images: [
        { path: 'products/DB0039/aaaaaaaaaaaa', full: '/a.webp', thumb: '/a-t.webp' },
        { path: 'products/DB0039/bbbbbbbbbbbb', full: '/b.webp', thumb: '/b-t.webp' },
      ],
      file_hashes: ['aaaaaaaaaaaa1111', 'bbbbbbbbbbbb2222'],
    }

    it('crea un borrador con la foto y su MD5, y la quita del original sin borrar Storage', async () => {
      const { client, calls, storageCalls, op } = fakeClient((q) => ({ data: { id: q.ops[0][0] === 'insert' ? 'new' : 'orig', code: 'DB0106', file_hashes: ['aaaaaaaaaaaa1111'] }, error: null }))
      const { created } = await createAdminApi(client).splitImage(row, row.images[1], { code: 'db0106', title: 'Album vacío DBS', price: 30 })
      expect(created.id).toBe('new')
      const insert = op(calls[0], 'insert')[1]
      expect(insert).toMatchObject({
        status: 'draft', price: 30, category: 'dragon-ball', is_original: true,
        images: [row.images[1]], image_url: '/b.webp', file_hashes: ['bbbbbbbbbbbb2222'],
      })
      expect(insert).not.toHaveProperty('code') // lo asigna la base
      const update = op(calls[1], 'update')[1]
      expect(update).toEqual({ images: [row.images[0]], image_url: '/a.webp', file_hashes: ['aaaaaaaaaaaa1111'], admin_edited: true })
      expect(op(calls[1], 'eq')).toEqual(['eq', 'id', 'orig'])
      expect(storageCalls).toHaveLength(0)
    })

    it('sin título propio usa uno de respaldo, y el código queda para la base', async () => {
      const { client, calls, op } = fakeClient({ data: { id: 'x' }, error: null })
      await createAdminApi(client).splitImage(row, row.images[1], { code: 'DB0039', title: '' })
      expect(op(calls[0], 'insert')[1]).toMatchObject({ title: 'Album DBS (foto separada)' })
      expect(op(calls[0], 'insert')[1]).not.toHaveProperty('code')
    })

    it('si falla actualizar el original, borra el borrador creado', async () => {
      const { client, calls, op } = fakeClient((q) => (q.ops.some(([n]) => n === 'update') ? { data: null, error: { message: 'boom' } } : { data: { id: 'new' }, error: null }))
      await expect(createAdminApi(client).splitImage(row, row.images[1], {})).rejects.toThrow('boom')
      expect(op(calls[2], 'delete')).toBeTruthy()
      expect(op(calls[2], 'eq')).toEqual(['eq', 'id', 'new'])
    })

    it('no separa la única foto', async () => {
      const { client, calls } = fakeClient()
      await expect(createAdminApi(client).splitImage({ ...row, images: [row.images[0]] }, row.images[0], {})).rejects.toThrow()
      expect(calls).toHaveLength(0)
    })
  })
})

describe('adminApi — taxonomía, metadatos de producto y apariencia', () => {
  const bgDeps = { toWebpVariants: async () => ({ full: new Blob(['f']), thumb: new Blob(['t']), w: 1, h: 1 }), randomId: () => 'bg1' }

  it('toPatch limpia subcategoría, filtros, tipo y "más solicitados"', () => {
    expect(toPatch({ subcategory_id: '', filter_ids: ['a', 'a', null, 'b'], product_type: 'tazo', is_most_requested: 1 }))
      .toEqual({ subcategory_id: null, filter_ids: ['a', 'b'], product_type: 'tazo', is_most_requested: true })
    expect(toPatch({ product_type: 'pirata' }).product_type).toBe('album')
  })

  it('listTaxonomy trae las cinco tablas ordenadas', async () => {
    const { client, calls, op } = fakeClient({ data: [], error: null })
    expect(await createAdminApi(client).listTaxonomy()).toEqual({ categories: [], subcategories: [], filters: [], groups: [], conditions: [] })
    expect(calls.map((c) => c.table)).toEqual(['categories', 'subcategories', 'catalog_filters', 'filter_groups', 'product_conditions'])
    expect(op(calls[0], 'order')).toEqual(['order', 'sort_order', { ascending: true }])
  })

  it('sin la tabla de estados (migración pendiente), el resto de la taxonomía se lee igual', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { client } = fakeClient((q) => (q.table === 'product_conditions' ? { data: null, error: { code: 'PGRST205', message: 'no existe' } } : { data: [], error: null }))
    expect(await createAdminApi(client).listTaxonomy()).toEqual({ categories: [], subcategories: [], filters: [], groups: [], conditions: undefined })
    expect(warn).toHaveBeenCalled()
  })

  it('estados: van a product_conditions; el slug no viaja al renombrar y el motivo de la base se muestra tal cual', async () => {
    const { client, calls, op } = fakeClient({ data: {}, error: null })
    const api = createAdminApi(client)
    await api.createTaxon('condition', { name_es: ' Como nuevo ', name_en: 'Like new', sort_order: 30 })
    expect(calls[0].table).toBe('product_conditions')
    expect(op(calls[0], 'insert')[1]).toEqual({ name_es: 'Como nuevo', name_en: 'Like new', slug: 'como-nuevo', sort_order: 30 })
    await api.updateTaxon('condition', 'c1', { slug: 'nuevo', name_es: 'Nuevo de fábrica', sort_order: 10 })
    expect(op(calls[1], 'update')[1]).toEqual({ name_es: 'Nuevo de fábrica', name_en: null, sort_order: 10 })
    const message = '«Nuevo» está en uso en 92 producto(s): elige otro estado en ellos antes de eliminarlo.'
    const used = fakeClient({ data: null, error: { code: '23503', message } })
    await expect(createAdminApi(used.client).deleteTaxon('condition', 'c1')).rejects.toThrow(message)
    const dup = fakeClient({ data: null, error: { code: '23505', message: 'dup' } })
    await expect(createAdminApi(dup.client).createTaxon('condition', { name_es: 'Nuevo' })).rejects.toThrow('Ya existe un estado con ese nombre.')
  })

  it('createTaxon valida (claves de i18n) antes de tocar la base y genera el slug del nombre', async () => {
    const { client, calls, op } = fakeClient({ data: { id: 's1' }, error: null })
    const api = createAdminApi(client)
    const err = await api.createTaxon('subcategory', { name_es: '' }).catch((e) => e)
    expect(err).toBeInstanceOf(ValidationError)
    expect(err.errors).toEqual(['admin.taxonomy.errors.nameRequired', 'admin.taxonomy.errors.parentRequired'])
    expect(calls).toHaveLength(0)
    await api.createTaxon('subcategory', { name_es: 'Para Ella', category_id: 'c1', sort_order: '5' })
    expect(calls[0].table).toBe('subcategories')
    expect(op(calls[0], 'insert')[1]).toEqual({
      name_es: 'Para Ella', name_en: null, slug: 'para-ella', sort_order: 5, is_active: true, category_id: 'c1',
    })
  })

  it('deleteTaxon de una categoría con productos explica qué hacer', async () => {
    const { client } = fakeClient({ data: null, error: { code: '23503', message: 'fk' } })
    await expect(createAdminApi(client).deleteTaxon('category', 'c1')).rejects.toThrow('tiene productos')
    const dup = fakeClient({ data: null, error: { code: '23505', message: 'dup' } })
    await expect(createAdminApi(dup.client).createTaxon('filter', { name_es: 'Sellado', filter_group: 'estado' })).rejects.toThrow('slug')
  })

  it('un filtro en uso: se muestra el motivo que da la base, sin cambiarlo', async () => {
    const message = '«Navarrete» está en uso en 7 producto(s): quítalo de ellos antes de eliminarlo, u ocúltalo.'
    const { client } = fakeClient({ data: null, error: { code: '23503', message } })
    await expect(createAdminApi(client).deleteTaxon('filter', 'f1')).rejects.toThrow(message)
    await expect(createAdminApi(client).deleteTaxon('group', 'g1')).rejects.toThrow(message)
  })

  it('al editar un filtro o grupo nunca viajan slug, grupo, padre ni tipo', async () => {
    const { client, calls, op } = fakeClient({ data: {}, error: null })
    const api = createAdminApi(client)
    await api.updateTaxon('filter', 'f1', { name_es: 'los 90', slug: 'otro', filter_group: 'anio', parent_id: 'x', ranged: true, range_min: '1990', range_max: '', sort_order: 20, in_panel: true })
    expect(op(calls[0], 'update')[1]).toEqual({ name_es: 'los 90', name_en: null, sort_order: 20, is_active: true, in_panel: true, range_min: 1990, range_max: null })
    await api.updateTaxon('group', 'g1', { name_es: 'EDICIÓN', slug: 'licencia', source: 'license', sort_order: 20, in_panel: false })
    expect(calls[1].table).toBe('filter_groups')
    expect(op(calls[1], 'update')[1]).toEqual({ name_es: 'EDICIÓN', name_en: null, sort_order: 20, in_panel: false })
    await api.setTaxonFields('group', 'g1', { in_panel: 0, name_es: 'x' })
    expect(op(calls[2], 'update')[1]).toEqual({ in_panel: false })
  })

  it('setTaxonFields solo envía activo/orden', async () => {
    const { client, calls, op } = fakeClient({ data: {}, error: null })
    await createAdminApi(client).setTaxonFields('filter', 'f1', { is_active: 0, name_es: 'x' })
    expect(calls[0].table).toBe('catalog_filters')
    expect(op(calls[0], 'update')).toEqual(['update', { is_active: false }])
  })

  it('updateMascotVariant valida la versión', async () => {
    const { client, calls, op } = fakeClient({ data: { id: 1, mascot_variant: 'normal' }, error: null })
    const api = createAdminApi(client)
    await expect(api.updateMascotVariant('pirata')).rejects.toThrow()
    expect(calls).toHaveLength(0)
    await api.updateMascotVariant('normal')
    expect(op(calls[0], 'update')).toEqual(['update', { mascot_variant: 'normal' }])
  })

  it('createBackground sube webp a catalog/backgrounds/ y crea la fila inactiva (no predeterminada)', async () => {
    const { client, calls, storageCalls, op } = fakeClient({ data: { id: 'bg' }, error: null })
    await createAdminApi(client, bgDeps).createBackground(new File(['x'], 'Fondo Halloween.jpg'), '  ')
    expect(storageCalls[0]).toEqual(['upload', 'catalog', 'backgrounds/bg1.webp', { contentType: 'image/webp', upsert: false }])
    expect(calls[0].table).toBe('site_backgrounds')
    expect(op(calls[0], 'insert')).toEqual(['insert', { label: 'Fondo Halloween', image_url: 'https://cdn.test/backgrounds/bg1.webp', is_active: false, is_preset: false }])
  })

  it('createBackground: si falla la fila, borra la imagen subida', async () => {
    const { client, storageCalls } = fakeClient({ data: null, error: { message: 'rls' } })
    await expect(createAdminApi(client, bgDeps).createBackground(new Blob(['x']), 'X')).rejects.toThrow('rls')
    expect(storageCalls.at(-1)).toEqual(['remove', 'catalog', ['backgrounds/bg1.webp']])
  })

  it('activateBackground usa la función transaccional (id o null = fondo base) y devuelve la lista', async () => {
    const { client, calls } = fakeClient({ data: [], error: null })
    const rpc = vi.fn(async () => ({ error: null }))
    client.rpc = rpc
    const api = createAdminApi(client)
    await api.activateBackground('bg-1')
    await api.activateBackground(null)
    expect(rpc.mock.calls).toEqual([['set_active_site_background', { p_id: 'bg-1' }], ['set_active_site_background', { p_id: null }]])
    expect(calls.every((c) => c.table === 'site_backgrounds')).toBe(true)
  })

  it('activateBackground: un error de la base se muestra tal cual', async () => {
    const { client } = fakeClient()
    client.rpc = async () => ({ error: { message: 'Solo el administrador puede cambiar el fondo.' } })
    await expect(createAdminApi(client).activateBackground('x')).rejects.toThrow('Solo el administrador')
  })

  it('deleteBackground borra la fila y su imagen de backgrounds/; los predeterminados no se borran', async () => {
    const { client, calls, storageCalls, op } = fakeClient({ data: null, error: null })
    const api = createAdminApi(client)
    await expect(api.deleteBackground({ id: 'p', is_preset: true, image_url: '/images/FONDO%20NIEVE.webp' })).rejects.toThrow('predeterminados')
    expect(calls).toHaveLength(0)
    await api.deleteBackground({ id: 'c', is_preset: false, image_url: 'https://x.supabase.co/storage/v1/object/public/catalog/backgrounds/c.webp' })
    expect(op(calls[0], 'eq')).toEqual(['eq', 'id', 'c'])
    expect(storageCalls).toEqual([['remove', 'catalog', ['backgrounds/c.webp']]])
  })
})
