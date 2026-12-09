import {
  categoryOptions, fallbackTaxonomy, groupFilters, isSlug, parseTaxonForm, slugify, subcategoryOptions, taxonName,
  PRODUCT_TYPES, PRODUCT_TYPE_KEYS, MASCOT_VARIANTS, syncBuiltinFilters, isBuiltinFilter,
} from '../../src/shared/taxonomy.js'
import { MESSAGES } from '../../src/shared/i18n/index.js'

const cats = [
  { id: 'c2', slug: 'futbol', name_es: 'Fútbol', name_en: 'Football', sort_order: 50, is_active: true },
  { id: 'c1', slug: 'variado', name_es: 'Variados', name_en: null, sort_order: 60, is_active: true },
  { id: 'c3', slug: 'retro', name_es: 'Retro', sort_order: 10, is_active: false },
]
const subs = [
  { id: 's2', category_id: 'c1', slug: 'musical', name_es: 'Musical', sort_order: 20, is_active: true },
  { id: 's1', category_id: 'c1', slug: 'para-ella', name_es: 'Para ella', sort_order: 10, is_active: true },
  { id: 's3', category_id: 'c1', slug: 'vieja', name_es: 'Vieja', sort_order: 30, is_active: false },
  { id: 's4', category_id: 'c2', slug: 'mundiales', name_es: 'Mundiales', sort_order: 10, is_active: true },
]

describe('taxonomía', () => {
  it('slugify quita tildes, símbolos y espacios', () => {
    expect(slugify('  Para Ella ♥ ')).toBe('para-ella')
    expect(slugify('Fútbol / Mundiales')).toBe('futbol-mundiales')
    expect(isSlug('para-ella')).toBe(true)
    expect(isSlug('Para Ella')).toBe(false)
  })

  it('parseTaxonForm devuelve claves de i18n que existen en ES y EN', () => {
    const r = parseTaxonForm('filter', { name_es: '', filter_group: '***' })
    expect(r.ok).toBe(false)
    for (const key of r.errors) {
      expect(MESSAGES.es[key]).toBeTruthy()
      expect(MESSAGES.en[key]).toBeTruthy()
    }
    expect(parseTaxonForm('subcategory', { name_es: 'Musical' }).errors).toEqual(['admin.taxonomy.errors.parentRequired'])
  })

  it('parseTaxonForm normaliza valores', () => {
    expect(parseTaxonForm('category', { name_es: ' Tazos ', name_en: '', slug: '', sort_order: '-3', image_url: ' ' }))
      .toEqual({ ok: true, value: { name_es: 'Tazos', name_en: null, slug: 'tazos', sort_order: 0, is_active: true, image_url: null } })
    expect(parseTaxonForm('filter', { name_es: 'Holográfico', slug: 'Holo', filter_group: 'Tipo Especial', is_active: false }).value)
      .toMatchObject({ slug: 'holo', filter_group: 'tipo-especial', is_active: false })
  })

  it('categoryOptions: activas en orden + la actual aunque esté inactiva', () => {
    expect(categoryOptions(cats).map((c) => c.slug)).toEqual(['futbol', 'variado'])
    expect(categoryOptions(cats, 'retro').map((c) => c.slug)).toEqual(['retro', 'futbol', 'variado'])
  })

  it('subcategoryOptions depende de la categoría elegida', () => {
    expect(subcategoryOptions(cats, subs, 'variado').map((s) => s.slug)).toEqual(['para-ella', 'musical'])
    expect(subcategoryOptions(cats, subs, 'variado', 's3').map((s) => s.slug)).toEqual(['para-ella', 'musical', 'vieja'])
    expect(subcategoryOptions(cats, subs, 'futbol').map((s) => s.slug)).toEqual(['mundiales'])
    expect(subcategoryOptions(cats, subs, '')).toEqual([])
  })

  it('groupFilters agrupa por filter_group y omite inactivos no elegidos', () => {
    const filters = [
      { id: 'f1', filter_group: 'estado', slug: 'sellado', name_es: 'Sellado', sort_order: 10, is_active: true },
      { id: 'f2', filter_group: 'epoca', slug: 'retro', name_es: 'Retro', sort_order: 10, is_active: true },
      { id: 'f3', filter_group: 'estado', slug: 'vacio', name_es: 'Vacío', sort_order: 5, is_active: false },
    ]
    expect(groupFilters(filters).map((g) => [g.group, g.filters.map((f) => f.id)])).toEqual([['epoca', ['f2']], ['estado', ['f1']]])
    expect(groupFilters(filters, ['f3'])[1].filters.map((f) => f.id)).toEqual(['f3', 'f1'])
  })

  it('taxonName usa el inglés solo si existe', () => {
    expect(taxonName(cats[0], 'en')).toBe('Football')
    expect(taxonName(cats[1], 'en')).toBe('Variados')
    expect(taxonName(cats[0])).toBe('Fútbol')
  })

  it('la taxonomía de respaldo ya no tiene "Anime" y usa "Fútbol"', () => {
    const { categories } = fallbackTaxonomy()
    expect(categories.map((c) => c.slug)).not.toContain('anime')
    expect(categories.find((c) => c.slug === 'futbol').name_es).toBe('Fútbol')
  })

  it('tipos de producto y mascota con etiqueta en ES y EN', () => {
    expect(PRODUCT_TYPES).toEqual(['album', 'tazo', 'carta', 'otro'])
    for (const type of PRODUCT_TYPES) {
      expect(MESSAGES.es[PRODUCT_TYPE_KEYS[type]]).toBeTruthy()
      expect(MESSAGES.en[PRODUCT_TYPE_KEYS[type]]).toBeTruthy()
    }
    for (const v of MASCOT_VARIANTS) expect(MESSAGES.en[`admin.appearance.mascot.${v}`]).toBeTruthy()
  })

  it('syncBuiltinFilters alinea estado/licencia/época y conserva los filtros adicionales', () => {
    const filters = [
      { id: 'sel', filter_group: 'estado', slug: 'sellado', sort_order: 10 },
      { id: 'com', filter_group: 'estado', slug: 'completo', sort_order: 20 },
      { id: 'lic', filter_group: 'licencia', slug: 'licenciado', sort_order: 30 },
      { id: 'ori', filter_group: 'licencia', slug: 'original', sort_order: 10 },
      { id: 'ret', filter_group: 'epoca', slug: 'retro', sort_order: 10 },
      { id: 'holo', filter_group: 'tipo', slug: 'holografico', sort_order: 10 },
    ]
    const p = { tags: ['completo'], license_type: 'licenciado', era: null, filter_ids: ['sel', 'holo', 'ret'] }
    expect(syncBuiltinFilters(p, filters)).toEqual(['holo', 'com', 'lic'])
    // licencia legada (is_original) también cuenta
    expect(syncBuiltinFilters({ is_original: true, filter_ids: [] }, filters)).toEqual(['ori'])
    // sin cambios devuelve la misma lista; sin taxonomía no toca nada
    const same = ['holo', 'com', 'lic']
    expect(syncBuiltinFilters({ ...p, filter_ids: same }, filters)).toBe(same)
    expect(syncBuiltinFilters(p, [])).toBe(p.filter_ids)
    expect(isBuiltinFilter(filters[5])).toBe(false)
  })
})
