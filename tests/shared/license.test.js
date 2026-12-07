import { isOriginalFor, licenseFromBool, licenseOf } from '../../src/shared/license.js'
import { filterProducts, filtersFromParams, filtersToParams } from '../../src/shared/search.js'

describe('licencia de 3 opciones', () => {
  it('license_type manda; sin ella se usa el booleano legado', () => {
    expect(licenseOf({ license_type: 'licenciado', is_original: null })).toBe('licenciado')
    expect(licenseOf({ license_type: 'replica', is_original: true })).toBe('replica')
    expect(licenseOf({ is_original: true })).toBe('original')
    expect(licenseOf({ is_original: false })).toBe('replica')
    expect(licenseOf({ license_type: 'otra', is_original: null })).toBeNull()
  })
  it('booleano legado de cada licencia (igual que el trigger de la base)', () => {
    expect(isOriginalFor('original')).toBe(true)
    expect(isOriginalFor('replica')).toBe(false)
    expect(isOriginalFor('licenciado')).toBeNull()
    expect(licenseFromBool(true)).toBe('original')
    expect(licenseFromBool(false)).toBe('replica')
    expect(licenseFromBool(null)).toBeNull()
  })
  it('el filtro de licencia acepta las 3 opciones y viaja en la URL', () => {
    const base = { status: 'published', stock: 1, category: 'anime' }
    const P = [
      { ...base, code: 'O', license_type: 'original', is_original: true },
      { ...base, code: 'R', license_type: 'replica', is_original: false },
      { ...base, code: 'L', license_type: 'licenciado', is_original: null },
      { ...base, code: 'LEG', is_original: true },
    ]
    expect(filterProducts(P, { orig: 'licenciado' }).map((p) => p.code)).toEqual(['L'])
    expect(filterProducts(P, { orig: 'original' }).map((p) => p.code)).toEqual(['O', 'LEG'])
    expect(filterProducts(P, { orig: 'replica' }).map((p) => p.code)).toEqual(['R'])
    expect(filtersFromParams(filtersToParams({ orig: 'licenciado' }))).toEqual({ orig: 'licenciado' })
  })
})
