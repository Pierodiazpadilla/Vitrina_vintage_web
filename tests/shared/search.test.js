import { SORT_IDS, sortOptions, searchProducts, filterProducts, sortProducts, filtersFromParams, filtersToParams } from '../../src/shared/search.js'
import { NAV_ITEMS } from '../../src/shared/navigation.js'
import { PRODUCTS as P } from '../fixtures/products.js'

const codes = (list) => list.map((p) => p.code)

describe('searchProducts', () => {
  it('puts the exact code first, case-insensitive', () => {
    expect(searchProducts(P, 'db1082')[0].code).toBe('DB1082')
    expect(searchProducts(P, ' DB1082 ')[0].code).toBe('DB1082')
  })
  it('matches all tokens across title, editorial and year', () => {
    expect(codes(searchProducts(P, 'navarrete 1999'))).toEqual(['DB1082'])
    expect(codes(searchProducts(P, 'stranger 3 reyes'))).toEqual(['VR1111'])
  })
  it('ignores accents both ways', () => {
    expect(codes(searchProducts(P, 'pokemon'))).toContain('PK1511')
    expect(codes(searchProducts(P, 'pokémon'))).toContain('PK1511')
    expect(codes(searchProducts(P, 'album tapa dura copa'))).toContain('VR1149')
  })
  it('matches the category label', () => {
    expect(codes(searchProducts(P, 'caballeros'))).toContain('CZ0010')
    expect(codes(searchProducts(P, 'futbol'))).toContain('VR1149')
  })
  it('returns everything for an empty query and nothing for gibberish', () => {
    expect(searchProducts(P, '').length).toBe(P.length)
    expect(searchProducts(P, 'zzqqxx')).toEqual([])
  })
})

describe('filterProducts', () => {
  it('hides sold products unless asked', () => {
    expect(filterProducts(P, {}).some((p) => p.status === 'sold')).toBe(false)
    expect(filterProducts(P, { sold: true }).some((p) => p.status === 'sold')).toBe(true)
  })
  it('never shows hidden or draft products', () => {
    const extra = [...P, { ...P[0], code: 'HID1', status: 'hidden' }, { ...P[0], code: 'DRA1', status: 'draft' }]
    expect(codes(filterProducts(extra, { sold: true }))).not.toEqual(expect.arrayContaining(['HID1']))
    expect(codes(filterProducts(extra, { sold: true }))).not.toContain('DRA1')
  })
  it('filters by category (any of)', () => {
    expect(filterProducts(P, { cat: ['pokemon', 'digimon'] }).every((p) => ['pokemon', 'digimon'].includes(p.category))).toBe(true)
  })
  it('filters original vs replica', () => {
    expect(filterProducts(P, { orig: 'remasterizado' }).every((p) => p.is_original === false)).toBe(true)
    expect(filterProducts(P, { orig: 'original' }).every((p) => p.is_original === true)).toBe(true)
  })
  it('filters era, tags (all of), preorder and discount', () => {
    expect(filterProducts(P, { era: 'retro' }).every((p) => p.era === 'retro')).toBe(true)
    expect(codes(filterProducts(P, { tags: ['combo', 'sobres'] }))).toEqual(expect.arrayContaining(['DB1082', 'PK1511']))
    expect(filterProducts(P, { tags: ['combo', 'sobres'] }).every((p) => p.tags.includes('combo') && p.tags.includes('sobres'))).toBe(true)
    expect(filterProducts(P, { preorder: true }).every((p) => p.is_preorder)).toBe(true)
    expect(filterProducts(P, { discount: true }).every((p) => p.discount_percent > 0)).toBe(true)
  })
  it('filters by final price range and drops price-on-request items', () => {
    const r = filterProducts(P, { min: 60, max: 170 })
    expect(codes(r)).toContain('VR1149') // 250 → 162.50
    expect(codes(r)).not.toContain('DB1082')
    expect(codes(r)).not.toContain('PV0001')
  })
  it('applies the text query too', () => {
    expect(codes(filterProducts(P, { q: 'db1082' }))).toEqual(['DB1082'])
  })
})

describe('sortProducts', () => {
  it('newest first by default', () => {
    const r = sortProducts(filterProducts(P, {}), 'new')
    expect(r[0].code).toBe('PV0002')
  })
  it('price ascending uses the final price and leaves price-on-request last', () => {
    const r = sortProducts(filterProducts(P, {}), 'price-asc')
    expect(r[0].code).toBe('VR1111')
    expect(r.at(-1).code).toBe('PV0001')
  })
  it('price descending', () => {
    const r = sortProducts(filterProducts(P, {}), 'price-desc')
    expect(['DB1082', 'DG0018']).toContain(r[0].code)
  })
  it('discount first', () => {
    expect(sortProducts(filterProducts(P, {}), 'discount')[0].code).toBe('VR1149')
  })
  it('sold always at the end', () => {
    expect(sortProducts(P, 'price-asc').at(-1).status).toBe('sold')
    expect(sortProducts(P, 'new').at(-1).status).toBe('sold')
  })
  describe('antigüedad y nombre', () => {
    const row = (code, title, published_at, extra) => ({ code, title, published_at, status: 'published', ...extra })
    const order = (list, sort, lang) => sortProducts(list, sort, lang).map((p) => p.code)

    it('más antiguo ↔ reciente: compara el instante, no el texto; sin fecha, al final en ambos', () => {
      const list = [
        row('N', 'n', null),
        row('C', 'c', '2026-12-02T10:00:00.5+00:00'),
        row('A', 'a', '2026-12-01T10:00:00+00:00'),
        row('D', 'd', '2026-12-02T06:00:00-05:00'), // 11:00 UTC
        row('B', 'b', '2026-12-02T10:00:00+00:00'),
        row('X', 'x', 'no es fecha'),
      ]
      expect(order(list, 'old')).toEqual(['A', 'B', 'C', 'D', 'N', 'X'])
      expect(order(list, 'new')).toEqual(['D', 'C', 'B', 'A', 'N', 'X'])
    })

    it('a igual fecha desempata por código, sin depender del orden de llegada', () => {
      const same = '2026-12-01T10:00:00+00:00'
      const list = [row('P10', 'x', same), row('P2', 'x', same), row('P1', 'x', same)]
      for (const sort of ['new', 'old', 'name-asc', 'name-desc']) {
        expect(order(list, sort)).toEqual(['P1', 'P2', 'P10'])
        expect(order([...list].reverse(), sort)).toEqual(['P1', 'P2', 'P10'])
      }
    })

    const names = [row('1', 'Zorro'), row('2', 'ÁLBUM Naruto'), row('3', 'Ñandú'), row('4', 'album Bleach'), row('5', 'Nube'), row('6', 'Élite'), row('7', 'Dragon Ball'), row('8', 'Oliver')]
    it('A a Z junta las tildes con su vocal y la Ñ va tras la N; Z a A es el inverso', () => {
      const az = ['4', '2', '7', '6', '5', '3', '8', '1']
      expect(order(names, 'name-asc')).toEqual(az)
      expect(order(names, 'name-desc')).toEqual([...az].reverse())
    })

    it('en inglés ordena por el nombre traducido, y si falta por el original', () => {
      const list = [row('1', 'Zapato', null, { title_en: 'Apple' }), row('2', 'Barco'), row('3', 'Árbol', null, { title_en: 'Tree' })]
      expect(order(list, 'name-asc', 'es')).toEqual(['3', '2', '1'])
      expect(order(list, 'name-asc', 'en')).toEqual(['1', '2', '3'])
    })

    it('los vendidos siguen al final', () => {
      const list = [row('S', 'Aaa', '2020-01-01T00:00:00Z', { status: 'sold' }), row('1', 'Zzz', '2026-01-01T00:00:00Z')]
      for (const sort of SORT_IDS) expect(order(list, sort).at(-1)).toBe('S')
    })
  })
  it('does not mutate the input', () => {
    const copy = [...P]
    sortProducts(P, 'price-asc')
    expect(P).toEqual(copy)
  })
})

describe('URL params', () => {
  it('round-trips filters', () => {
    const f = { q: 'goku', cat: ['dragon-ball'], orig: 'original', sort: 'price-asc' }
    expect(filtersFromParams(filtersToParams(f))).toEqual(f)
    const g = { cat: ['pokemon', 'digimon'], tags: ['combo'], preorder: true, discount: true, min: 10, max: 200, sold: true, era: 'retro' }
    expect(filtersFromParams(filtersToParams(g))).toEqual(g)
  })
  it('?sort= conserva los enlaces antiguos y suma los nuevos', () => {
    expect(SORT_IDS).toEqual(['new', 'old', 'price-asc', 'price-desc', 'discount', 'name-asc', 'name-desc'])
    for (const sort of SORT_IDS) {
      expect(filtersFromParams(new URLSearchParams({ sort }))).toEqual({ sort })
      // el de por defecto deja la URL limpia; al buscar, los 7 son una elección y se escriben
      expect(filtersToParams({ sort }).toString()).toBe(sort === 'new' ? '' : `sort=${sort}`)
      expect(filtersToParams({ q: 'goku', sort }).toString()).toBe(`q=goku&sort=${sort}`)
    }
  })
  it('"Más relevantes" solo existe con búsqueda y nunca queda escrito en la URL', () => {
    expect(sortOptions({ q: 'goku' })).toEqual(['relevance', ...SORT_IDS])
    for (const f of [{}, { q: '' }, { q: '  ' }]) expect(sortOptions(f)).toEqual(SORT_IDS)
    expect(filtersFromParams(new URLSearchParams('q=goku&sort=relevance'))).toEqual({ q: 'goku' })
    expect(filtersToParams({ q: 'goku', sort: 'relevance' }).toString()).toBe('q=goku')
    expect(filtersToParams({ sort: 'relevance' }).toString()).toBe('')
  })
  it('quitar la búsqueda se lleva su orden, no los demás filtros', () => {
    const f = filtersFromParams(new URLSearchParams('q=goku&cat=digimon&sort=price-asc'))
    expect(filtersToParams({ ...f, q: undefined }).toString()).toBe('cat=digimon')
    expect(filtersToParams({ cat: ['digimon'], sort: 'price-asc' }).toString()).toBe('cat=digimon&sort=price-asc')
  })
  it('ignores unknown or invalid values', () => {
    const f = filtersFromParams(new URLSearchParams('orig=No%20v%C3%A1lido&min=abc&sort=bad&utm_source=ig'))
    expect(f).toEqual({})
  })
  it('acepta cualquier licencia del gestor', () => {
    expect(filtersFromParams(new URLSearchParams('orig=sin-licencia'))).toEqual({ orig: 'sin-licencia' })
  })
  it('omits empty values', () => {
    expect(filtersToParams({ q: '', cat: [] }).toString()).toBe('')
  })
})

describe('navigation', () => {
  it('keeps the menu order', () => {
    expect(NAV_ITEMS.map((i) => i.label)).toEqual([
      'Preventas', 'Dragon Ball', 'Pokémon', 'Caballeros del Zodiaco', 'Digimon',
      'Fútbol', 'Variados', 'Retro', 'Ofertas', 'Combos', 'Sobres',
    ])
  })
})

describe('subcategorías (Variados → Musicales, TV y Películas, Infantiles)', () => {
  const base = { status: 'published', price: 10, tags: [] }
  const list = [
    { ...base, code: 'M1', category: 'variado', subcategory: 'musicales' },
    { ...base, code: 'T1', category: 'variado', subcategory: 'tv-y-peliculas' },
    { ...base, code: 'I1', category: 'variado', subcategory: 'infantiles' },
    { ...base, code: 'V1', category: 'variado', subcategory: null },
    { ...base, code: 'F1', category: 'futbol', subcategory: null },
  ]

  it('filtra por una o varias subcategorías', () => {
    expect(codes(filterProducts(list, { sub: ['musicales'] }))).toEqual(['M1'])
    expect(codes(filterProducts(list, { sub: ['tv-y-peliculas', 'infantiles'] }))).toEqual(['T1', 'I1'])
  })

  it('la categoría entera incluye todas sus subcategorías; categoría y subcategoría se suman', () => {
    expect(codes(filterProducts(list, { cat: ['variado'] }))).toEqual(['M1', 'T1', 'I1', 'V1'])
    expect(codes(filterProducts(list, { cat: ['futbol'], sub: ['musicales'] }))).toEqual(['M1', 'F1'])
  })

  it('va y vuelve en la URL como sub=…', () => {
    const params = filtersToParams({ sub: ['musicales', 'infantiles'] })
    expect(params.toString()).toBe('sub=musicales%2Cinfantiles')
    expect(filtersFromParams(params)).toEqual({ sub: ['musicales', 'infantiles'] })
  })
})
