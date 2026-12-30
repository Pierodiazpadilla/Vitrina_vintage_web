import {
  DEFAULT_PANEL, buildPanel, clearOption, inRange, selectionOf, toggleChild, toggleOption, withCategories,
} from '../../src/shared/filterPanel.js'
import { filterProducts, filtersFromParams, filtersToParams } from '../../src/shared/search.js'
import { parseTaxonForm, syncBuiltinFilters } from '../../src/shared/taxonomy.js'
import { MESSAGES } from '../../src/shared/i18n/index.js'

const f = (id, filter_group, slug, sort_order, extra = {}) => ({ id, filter_group, slug, name_es: slug, sort_order, is_active: true, ...extra })
const GROUPS = [
  { slug: 'categoria', name_es: 'Categoría', source: 'category', is_system: true, sort_order: 10 },
  { slug: 'licencia', name_es: 'Edición', source: 'license', is_system: true, sort_order: 20 },
  { slug: 'epoca', name_es: 'Época', source: 'era', is_system: true, sort_order: 30, in_panel: false },
  { slug: 'anio', name_es: 'Año', source: 'year', is_system: true, sort_order: 40 },
  { slug: 'estado', name_es: 'Estado', source: 'tags', is_system: true, sort_order: 50 },
  { slug: 'compra', name_es: 'Compra', source: 'purchase', is_system: true, sort_order: 60 },
  { slug: 'editorial', name_es: 'Editorial', source: 'custom', sort_order: 70 },
  { slug: 'presupuesto', name_es: 'Presupuesto', source: 'price', sort_order: 80 },
]
const FILTERS = [
  f('ori', 'licencia', 'original', 10), f('lic', 'licencia', 'licenciado', 20),
  f('nav', 'licencia', 'licenciado-navarrete', 10, { parent_id: 'lic' }), f('pan', 'licencia', 'licenciado-panini', 20, { parent_id: 'lic' }),
  f('ret', 'epoca', 'retro', 10), f('mod', 'epoca', 'moderna', 20),
  f('y0', 'anio', 'antes-de-1990', 10, { range_max: 1989 }), f('y1', 'anio', '1990-1999', 20, { range_min: 1990, range_max: 1999 }), f('y2', 'anio', '2020-en-adelante', 30, { range_min: 2020 }),
  f('com', 'estado', 'completo', 10), f('dur', 'estado', 'tapa-dura', 20),
  f('pre', 'compra', 'preventas', 10), f('ofe', 'compra', 'ofertas', 20),
  f('ed-nav', 'editorial', 'navarrete', 10), f('ed-pan', 'editorial', 'panini', 20), f('ed-pan-pe', 'editorial', 'panini-peru', 10, { parent_id: 'ed-pan' }),
  f('p1', 'presupuesto', 'hasta-50', 10, { range_max: 50 }),
]
const PANEL = buildPanel(GROUPS, FILTERS)
const p = (code, extra) => ({ code, status: 'published', price: 100, tags: [], filter_ids: [], ...extra })
const P = [
  p('L-NAV', { license_type: 'licenciado', filter_ids: ['nav'], year: 1996, era: 'retro', tags: ['completo'], category: 'futbol' }),
  p('L-PAN', { license_type: 'licenciado', filter_ids: ['pan'], year: 2006, tags: ['completo', 'tapa-dura'], category: 'variado', subcategory: 'anime' }),
  p('L-SIN', { license_type: 'licenciado', year: 1989, price: 50, category: 'variado', subcategory: 'marvel' }),
  p('ORI', { license_type: 'original', year: 2020, is_preorder: true, filter_ids: ['ed-nav'], category: 'digimon' }),
  p('SUELTO', { license_type: 'original', filter_ids: ['nav', 'ed-pan-pe'], year: null, discount_percent: 10, price: null, category: 'variado' }),
]
const codes = (filters, panel = PANEL) => filterProducts(P, filters, undefined, panel).map((x) => x.code)
const url = (qs) => codes(filtersFromParams(new URLSearchParams(qs)))
const NAV = 'licencia.licenciado-navarrete'
const PAN = 'licencia.licenciado-panini'

describe('cruce padre + subopción', () => {
  it('solo el padre: todos sus productos, también el que no tiene editorial', () => {
    expect(codes({ orig: 'licenciado' })).toEqual(['L-NAV', 'L-PAN', 'L-SIN'])
  })
  it('una subopción restringe, esté o no marcado el padre', () => {
    expect(codes({ f: [NAV] })).toEqual(['L-NAV'])
    expect(codes({ orig: 'licenciado', f: [NAV] })).toEqual(['L-NAV'])
    expect(codes({ orig: 'licenciado', f: [NAV, PAN] })).toEqual(['L-NAV', 'L-PAN'])
  })
  it('opciones distintas del mismo nivel se suman; la restricción solo afecta a su padre', () => {
    expect(codes({ orig: ['original', 'licenciado'] })).toEqual(['L-NAV', 'L-PAN', 'L-SIN', 'ORI', 'SUELTO'])
    expect(codes({ orig: ['original', 'licenciado'], f: [NAV] })).toEqual(['L-NAV', 'ORI', 'SUELTO'])
  })
  it('un subfiltro suelto (el producto ya no es Licenciado) no cuenta', () => {
    expect(codes({ f: [NAV] })).not.toContain('SUELTO')
  })
  it('grupos distintos se cruzan; Estado exige todas', () => {
    expect(codes({ orig: 'licenciado', tags: ['completo'] })).toEqual(['L-NAV', 'L-PAN'])
    expect(codes({ tags: ['completo', 'tapa-dura'] })).toEqual(['L-PAN'])
    expect(codes({ f: [NAV, PAN, 'anio.1990-1999'] })).toEqual(['L-NAV'])
  })
  it('Compra suma preventas y ofertas', () => {
    expect(codes({ preorder: true, discount: true })).toEqual(['ORI', 'SUELTO'])
    expect(codes({ preorder: true })).toEqual(['ORI'])
  })
  it('grupo propio: la opción incluye a quien solo tiene su subfiltro', () => {
    expect(codes({ f: ['editorial.panini'] })).toEqual(['SUELTO'])
    expect(codes({ f: ['editorial.navarrete', 'editorial.panini-peru'] })).toEqual(['ORI', 'SUELTO'])
  })
  it('categoría y subcategoría siguen la misma regla', () => {
    const cats = [{ slug: 'variado', name_es: 'V', subcategories: [{ slug: 'anime', name_es: 'A' }, { slug: 'marvel', name_es: 'M' }] }, { slug: 'futbol', name_es: 'F' }]
    const panel = withCategories(PANEL, cats)
    expect(codes({ cat: ['variado'] }, panel)).toEqual(['L-PAN', 'L-SIN', 'SUELTO'])
    expect(codes({ cat: ['variado', 'futbol'], sub: ['anime'] }, panel)).toEqual(['L-NAV', 'L-PAN'])
  })
})

describe('rangos', () => {
  it('extremos abiertos e incluidos; sin valor no entra en ninguno', () => {
    const [antes, noventas, desde2020] = PANEL.find((g) => g.slug === 'anio').options
    expect([1930, 1989, 1990].map((y) => inRange(y, antes))).toEqual([true, true, false])
    expect([1989, 1990, 1999, 2000].map((y) => inRange(y, noventas))).toEqual([false, true, true, false])
    expect([2019, 2020, 2031].map((y) => inRange(y, desde2020))).toEqual([false, true, true])
    for (const empty of [null, undefined, '', 'abc']) expect(inRange(empty, antes)).toBe(false)
    expect(codes({ f: ['anio.antes-de-1990', 'anio.2020-en-adelante'] })).toEqual(['L-SIN', 'ORI'])
  })
  it('sin filtro de año sí salen los productos sin año', () => {
    expect(codes({})).toContain('SUELTO')
    expect(codes({ f: ['anio.antes-de-1990', 'anio.1990-1999', 'anio.2020-en-adelante'] })).not.toContain('SUELTO')
  })
  it('un grupo propio puede tener rangos de precio', () => {
    expect(codes({ f: ['presupuesto.hasta-50'] })).toEqual(['L-SIN'])
  })
})

describe('URL', () => {
  it('los enlaces antiguos siguen dando lo mismo, aunque el grupo esté oculto', () => {
    expect(url('orig=licenciado')).toEqual(['L-NAV', 'L-PAN', 'L-SIN'])
    expect(url('era=retro')).toEqual(['L-NAV'])
    expect(url('year=1996')).toEqual(['L-NAV'])
    expect(url('cat=futbol')).toEqual(['L-NAV'])
    expect(url('cat=futbol&sub=anime')).toEqual(['L-NAV', 'L-PAN'])
    expect(url('tags=completo,tapa-dura')).toEqual(['L-PAN'])
    expect(url('preorder=1')).toEqual(['ORI'])
    expect(url('discount=1')).toEqual(['SUELTO'])
  })
  it('un valor suelto se escribe como siempre; varios, separados por coma; f va y vuelve', () => {
    expect(filtersToParams({ orig: 'licenciado', era: 'retro' }).toString()).toBe('orig=licenciado&era=retro')
    for (const state of [{ orig: ['original', 'licenciado'] }, { era: ['retro', 'moderna'] }, { f: [NAV, 'anio.1990-1999'] }]) {
      expect(filtersFromParams(filtersToParams(state))).toEqual(state)
    }
  })
  it('ignora basura y opciones que ya no existen', () => {
    expect(filtersFromParams(new URLSearchParams('f=hola,a.b.c,Año.X,.x&era=jurasica,retro'))).toEqual({ era: 'retro' })
    expect(url('f=anio.borrado,nada.que-ver')).toHaveLength(P.length)
  })
})

describe('casillas', () => {
  const lic = PANEL.find((g) => g.slug === 'licencia')
  const parent = lic.options.find((o) => o.slug === 'licenciado')
  it('marcar un subfiltro no toca al padre; desmarcar el padre se lleva sus subfiltros', () => {
    let s = toggleOption({}, lic, parent)
    expect(s).toEqual({ orig: 'licenciado' })
    s = toggleChild(s, lic, parent, parent.children[0])
    expect(selectionOf(lic, s)).toEqual({ tops: ['licenciado'], subs: ['licenciado-navarrete'] })
    s = toggleOption(s, lic, parent)
    expect(selectionOf(lic, s)).toEqual({ tops: [], subs: [] })
    expect(filtersToParams(s).toString()).toBe('')
  })
  it('categoría y subcategoría se excluyen; Compra usa sus parámetros de siempre', () => {
    const cat = withCategories(PANEL, [{ slug: 'variado', name_es: 'V', subcategories: [{ slug: 'anime', name_es: 'A' }] }])[0]
    const v = cat.options[0]
    expect(filtersToParams(toggleChild({ cat: ['variado'] }, cat, v, v.children[0])).toString()).toBe('sub=anime')
    expect(filtersToParams(toggleOption({ sub: ['anime'] }, cat, v)).toString()).toBe('cat=variado')
    const buy = PANEL.find((g) => g.slug === 'compra')
    const on = toggleOption({}, buy, buy.options[0])
    expect(filtersToParams(on).toString()).toBe('preorder=1')
    expect(filtersToParams(clearOption(on, buy, 'preventas')).toString()).toBe('')
  })
})

describe('enlaces antiguos con el panel nuevo', () => {
  it.each([
    ['preorder=1', ['ORI']], ['discount=1', ['SUELTO']], ['cat=futbol', ['L-NAV']], ['sub=anime', ['L-PAN']],
    ['orig=licenciado&f=licencia.licenciado-navarrete', ['L-NAV']], ['f=anio.1990-1999', ['L-NAV']], ['tags=tapa-dura', ['L-PAN']], ['max=50', ['L-SIN']],
  ])('?%s filtra igual', (qs, expected) => {
    expect(codes(filtersFromParams(new URLSearchParams(qs)), DEFAULT_PANEL.map((g) => PANEL.find((x) => x.is_system && x.slug === g.slug) ?? g))).toEqual(expected)
  })
})

describe('buildPanel', () => {
  it('orden del gestor, subfiltros dentro de su opción y nombres exactos', () => {
    const panel = buildPanel([{ ...GROUPS[1], name_es: ' eDICIÓN ' }], [f('b', 'licencia', 'b', 2), f('a', 'licencia', 'a', 1, { name_es: 'oRIGINAL' }), f('c', 'licencia', 'c', 1, { parent_id: 'a' })])
    expect(panel[0].name_es).toBe('eDICIÓN')
    expect(panel[0].options.map((o) => [o.name_es, o.children.map((c) => c.slug)])).toEqual([['oRIGINAL', ['c']], ['b', []]])
  })
  it('un grupo del sistema que falte se agrega oculto: los enlaces antiguos no se rompen', () => {
    const era = buildPanel([GROUPS[1]], []).find((g) => g.source === 'era')
    expect(era.in_panel).toBe(false)
    expect(codes({ era: 'retro' }, buildPanel([GROUPS[1]], []))).toEqual(['L-NAV'])
  })
  it('respaldo: la estructura inicial, con Época oculta y sin Incompleto ni Álbum vacío', () => {
    expect(DEFAULT_PANEL.filter((g) => g.in_panel).map((g) => g.name_es)).toEqual(['OCASIÓN', 'Precio', 'Categorías', 'Edición', 'Año', 'Estado'])
    expect(DEFAULT_PANEL.map((g) => g.slug)).toEqual(['compra', 'precio', 'categoria', 'licencia', 'epoca', 'anio', 'estado'])
    expect(DEFAULT_PANEL.slice(0, 3).map((g) => g.name_en)).toEqual(['OCCASION', 'Price', 'Categories'])
    expect(DEFAULT_PANEL[0].options.map((o) => [o.slug, o.name_es, o.name_en])).toEqual([['preventas', 'PREVENTAS', 'PREORDERS'], ['ofertas', 'OFERTAS', 'DEALS']])
    expect(DEFAULT_PANEL.find((g) => g.slug === 'estado').options.filter((o) => o.in_panel).map((o) => o.name_es))
      .toEqual(['Sellado', 'Completo', 'Set a pegar', 'Tapa dura', 'Tapa blanda', 'Combo', 'Sobres'])
  })
})

describe('producto: sincronizar subfiltros', () => {
  const sync = (product) => syncBuiltinFilters(product, FILTERS)
  it('se conservan con su padre y se limpian al cambiar de licencia', () => {
    expect(sync({ license_type: 'licenciado', filter_ids: ['lic', 'nav'] })).toEqual(['lic', 'nav'])
    expect(sync({ license_type: 'original', filter_ids: ['lic', 'nav', 'ed-nav'] })).toEqual(['ed-nav', 'ori'])
    expect(sync({ license_type: null, filter_ids: ['nav'] })).toEqual([])
  })
  it('en un grupo propio dependen de que su opción siga elegida; rangos y Compra nunca se guardan', () => {
    expect(sync({ filter_ids: ['ed-pan', 'ed-pan-pe'] })).toEqual(['ed-pan', 'ed-pan-pe'])
    expect(sync({ filter_ids: ['ed-pan-pe'] })).toEqual([])
    expect(sync({ filter_ids: ['y1', 'pre', 'p1', 'ed-nav'] })).toEqual(['ed-nav'])
  })
})

describe('formulario del panel', () => {
  const rangeForm = (range_min, range_max) => parseTaxonForm('filter', { name_es: 'x', filter_group: 'anio', ranged: true, range_min, range_max })
  it('rangos: un extremo puede quedar abierto; ni vacíos, ni al revés, ni decimales', () => {
    expect(rangeForm('', '1989').value).toMatchObject({ range_min: null, range_max: 1989 })
    expect(rangeForm('2020', '').value).toMatchObject({ range_min: 2020, range_max: null })
    expect(rangeForm('0', '0').value).toMatchObject({ range_min: 0, range_max: 0 })
    expect(rangeForm('', '').errors).toEqual(['admin.taxonomy.errors.rangeRequired'])
    expect(rangeForm('2000', '1990').errors).toEqual(['admin.taxonomy.errors.rangeOrder'])
    expect(rangeForm('19.5', '').errors).toEqual(['admin.taxonomy.errors.rangeInvalid'])
    for (const k of ['rangeRequired', 'rangeOrder', 'rangeInvalid']) for (const l of ['es', 'en']) expect(MESSAGES[l][`admin.taxonomy.errors.${k}`]).toBeTruthy()
  })
  it('subfiltro: su slug lleva el del padre; grupo: solo tipos propios', () => {
    expect(parseTaxonForm('filter', { name_es: 'Otros', filter_group: 'licencia', parent_id: 'lic', parent_slug: 'licenciado' }).value)
      .toMatchObject({ slug: 'licenciado-otros', parent_id: 'lic', name_es: 'Otros' })
    expect(parseTaxonForm('group', { name_es: 'Editorial', source: 'license', sort_order: 80 }).value)
      .toEqual({ name_es: 'Editorial', name_en: null, slug: 'editorial', sort_order: 80, source: 'custom', in_panel: true })
  })
})
