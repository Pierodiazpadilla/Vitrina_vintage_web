import { isOriginalFor, licenseFromBool, licenseOf } from '../../src/shared/license.js'
import { translator } from '../../src/shared/i18n/index.js'
import { licenseName, licenseOptions, publicLicenseOptions, syncBuiltinFilters } from '../../src/shared/taxonomy.js'
import { filterProducts, filtersFromParams, filtersToParams } from '../../src/shared/search.js'

describe('licencia de 3 opciones', () => {
  it('license_type manda; sin ella se usa el booleano legado', () => {
    expect(licenseOf({ license_type: 'licenciado', is_original: null })).toBe('licenciado')
    expect(licenseOf({ license_type: 'remasterizado', is_original: true })).toBe('remasterizado')
    expect(licenseOf({ is_original: true })).toBe('original')
    expect(licenseOf({ is_original: false })).toBe('remasterizado')
    expect(licenseOf({ license_type: 'edicion', is_original: null })).toBe('edicion')
    expect(licenseOf({ license_type: 'No Es Slug', is_original: null })).toBeNull()
  })
  it('booleano legado de cada licencia (igual que el trigger de la base)', () => {
    expect(isOriginalFor('original')).toBe(true)
    expect(isOriginalFor('remasterizado')).toBe(false)
    expect(isOriginalFor('licenciado')).toBeNull()
    expect(licenseFromBool(true)).toBe('original')
    expect(licenseFromBool(false)).toBe('remasterizado')
    expect(licenseFromBool(null)).toBeNull()
  })
  it('el filtro de licencia acepta las 3 opciones y viaja en la URL', () => {
    const base = { status: 'published', stock: 1, category: 'anime' }
    const P = [
      { ...base, code: 'O', license_type: 'original', is_original: true },
      { ...base, code: 'R', license_type: 'remasterizado', is_original: false },
      { ...base, code: 'L', license_type: 'licenciado', is_original: null },
      { ...base, code: 'LEG', is_original: true },
    ]
    expect(filterProducts(P, { orig: 'licenciado' }).map((p) => p.code)).toEqual(['L'])
    expect(filterProducts(P, { orig: 'original' }).map((p) => p.code)).toEqual(['O', 'LEG'])
    expect(filterProducts(P, { orig: 'remasterizado' }).map((p) => p.code)).toEqual(['R'])
    expect(filtersFromParams(filtersToParams({ orig: 'licenciado' }))).toEqual({ orig: 'licenciado' })
  })
})

describe('licencias del gestor de filtros', () => {
  const lic = (slug, sort_order, extra = {}) => ({ id: `f-${slug}`, filter_group: 'licencia', slug, name_es: slug.toUpperCase(), name_en: null, sort_order, is_active: true, ...extra })
  const FILTERS = [lic('edicion', 30, { name_es: 'Edición', name_en: 'Edition' }), lic('original', 10), lic('sin-licencia', 1), lic('vieja', 5, { is_active: false }),
    { id: 'x', filter_group: 'epoca', slug: 'retro', name_es: 'Retro', sort_order: 0, is_active: true }]

  it('panel: activas en su orden, más el valor actual aunque ya no exista', () => {
    expect(licenseOptions(FILTERS, 'original')).toEqual(['sin-licencia', 'original', 'edicion'])
    expect(licenseOptions(FILTERS, 'licenciado')).toEqual(['sin-licencia', 'original', 'edicion', 'licenciado'])
    expect(licenseOptions([], null)).toEqual(['original', 'remasterizado', 'licenciado'])
  })
  it('tienda: solo las activas del gestor; las de respaldo, si no se pudo leer', () => {
    expect(publicLicenseOptions(FILTERS)).toEqual(['sin-licencia', 'original', 'edicion'])
    expect(publicLicenseOptions([])).toEqual(['original', 'remasterizado', 'licenciado'])
  })
  it('nombre: gestor (con idioma) → texto anterior → slug', () => {
    expect(licenseName(translator('en'), 'edicion', FILTERS, 'en')).toBe('Edition')
    expect(licenseName(translator('es'), 'remasterizado', FILTERS, 'es')).toBe('Remasterizado')
    expect(licenseName(translator('es'), 'fuera-de-lista', FILTERS, 'es')).toBe('Fuera de lista')
  })
  it('sincronizar no borra el filtro de una licencia renombrada, pero sí el de una que se cambió', () => {
    const ids = ['f-edicion']
    expect(syncBuiltinFilters({ license_type: 'licenciado', filter_ids: ids }, FILTERS)).toBe(ids)
    expect(syncBuiltinFilters({ license_type: 'original', filter_ids: ids }, FILTERS)).toEqual(['f-original'])
    expect(syncBuiltinFilters({ license_type: null, filter_ids: ids }, FILTERS)).toEqual([])
  })
})
