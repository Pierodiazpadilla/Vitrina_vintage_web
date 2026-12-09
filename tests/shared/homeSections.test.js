import { homeShelves, newArrivals, paginate, productTypeOf } from '../../src/shared/homeSections.js'
import { pageItems } from '../../src/features/catalog/Pagination.jsx'
import { normalizeCategories, fetchCategories, defaultCategories } from '../../src/lib/categories.js'
import { filtersFromParams, filtersToParams } from '../../src/shared/search.js'

const p = (code, extra = {}) => ({ code, status: 'published', stock: 1, published_at: `2026-11-${code}T10:00:00Z`, ...extra })

describe('portada', () => {
  it('newArrivals: publicados con stock, sin preventas, del más nuevo al más viejo', () => {
    const list = [p('10'), p('12', { is_preorder: true }), p('11'), p('13', { stock: 0 }), p('14', { status: 'sold' })]
    expect(newArrivals(list).map((x) => x.code)).toEqual(['11', '10'])
    expect(newArrivals(list, 1).map((x) => x.code)).toEqual(['11'])
  })

  it('homeShelves: orden fijo y sin estantes vacíos; sin tipo cuenta como álbum', () => {
    const list = [p('10', { product_type: 'carta' }), p('11'), p('12', { license_type: 'licenciado', is_most_requested: true })]
    expect(homeShelves(list).map((s) => [s.id, s.total])).toEqual([
      ['most-requested', 1], ['albums', 2], ['cards', 1], ['licensed', 1],
    ])
    expect(productTypeOf({})).toBe('album')
  })

  it('paginate: 16 por página y página fuera de rango ajustada', () => {
    const list = Array.from({ length: 33 }, (_, i) => i)
    expect(paginate(list, '2')).toMatchObject({ page: 2, pages: 3 })
    expect(paginate(list, '2').items).toHaveLength(16)
    expect(paginate(list, '9').page).toBe(3)
    expect(paginate(list, 'x').page).toBe(1)
    expect(paginate([], 1)).toEqual({ page: 1, pages: 1, items: [] })
  })

  it('pageItems pone "…" en los saltos', () => {
    expect(pageItems(1, 1)).toEqual([1])
    expect(pageItems(5, 9)).toEqual([1, 'gap-4', 4, 5, 6, 'gap-9', 9])
    expect(pageItems(2, 3)).toEqual([1, 2, 3])
  })

  it('type y most viajan en la URL; un tipo inválido se ignora', () => {
    expect(filtersFromParams(new URLSearchParams('type=tazo&most=1'))).toEqual({ type: 'tazo', most: true })
    expect(filtersFromParams(new URLSearchParams('type=pirata'))).toEqual({})
    expect(filtersToParams({ type: 'carta', most: true }).toString()).toBe('most=1&type=carta')
  })
})

describe('categorías públicas', () => {
  it('normaliza: ordena, descarta inválidas e inactivas', () => {
    expect(normalizeCategories([
      { slug: 'b', name_es: 'B', sort_order: 2 },
      { slug: 'Mal Slug', name_es: 'X' },
      { slug: 'a', name_es: 'A', sort_order: 1, name_en: '' },
      { slug: 'c', name_es: 'C', is_active: false },
    ]).map((c) => [c.slug, c.name_en])).toEqual([['a', null], ['b', null]])
    expect(normalizeCategories(null)).toEqual([])
  })

  it('fetchCategories pide solo activas; sin cliente o sin filas usa las fijas (sin Anime)', async () => {
    const ops = []
    const q = new Proxy({}, {
      get: (_t, prop) => (prop === 'then'
        ? (res) => res({ data: [{ id: '1', slug: 'futbol', name_es: 'Fútbol', sort_order: 1 }], error: null })
        : (...args) => { ops.push([prop, ...args]); return q }),
    })
    const list = await fetchCategories({ from: (t) => { ops.push(['from', t]); return q } })
    expect(list.map((c) => c.slug)).toEqual(['futbol'])
    expect(ops).toContainEqual(['from', 'categories'])
    expect(ops).toContainEqual(['eq', 'is_active', true])
    expect((await fetchCategories(null)).map((c) => c.slug)).not.toContain('anime')
    expect(defaultCategories().find((c) => c.slug === 'futbol').name_es).toBe('Fútbol')
  })
})

describe('subcategorías públicas', () => {
  it('normaliza las subcategorías activas en orden y deja las de Variados por defecto', async () => {
    const { normalizeCategories, subcategoryIndex, withSubcategorySlugs } = await import('../../src/lib/categories.js')
    const [variado] = normalizeCategories([{
      id: 'c6', slug: 'variado', name_es: 'Variados', sort_order: 60,
      subcategories: [
        { id: 's3', slug: 'infantiles', name_es: 'Infantiles', sort_order: 30 },
        { id: 's1', slug: 'musicales', name_es: 'Musicales', sort_order: 10 },
        { id: 's0', slug: 'para-ella', name_es: 'Para ella', sort_order: 5, is_active: false },
      ],
    }])
    expect(variado.subcategories.map((s) => s.slug)).toEqual(['musicales', 'infantiles'])
    const [p] = withSubcategorySlugs([{ code: 'X', subcategory_id: 's1' }], subcategoryIndex([variado]))
    expect(p.subcategory).toBe('musicales')
    expect(defaultCategories().find((c) => c.slug === 'variado').subcategories.map((s) => s.name_es))
      .toEqual(['Musicales', 'TV y Películas', 'Infantiles'])
  })
})
