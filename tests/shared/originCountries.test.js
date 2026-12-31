import { FREQUENT_ORIGINS, originCode, originCountries, originName } from '../../src/shared/originCountries.js'
import { COUNTRIES } from '../../src/shared/countries.js'
import { filterProducts, filtersFromParams, filtersToParams } from '../../src/shared/search.js'

describe('Procedencia: países', () => {
  it('los 249 países y territorios de ISO 3166-1, sin repetir, con nombre en los dos idiomas', () => {
    for (const lang of ['es', 'en']) {
      const list = originCountries(lang)
      expect(list).toHaveLength(249)
      expect(new Set(list.map((c) => c.code)).size).toBe(249)
      expect(new Set(list.map((c) => c.name)).size).toBe(249)
      expect(list.every((c) => /^[A-Z]{2}$/.test(c.code) && c.name.trim() && c.name !== c.code)).toBe(true)
      expect(list.map((c) => c.name)).toEqual(list.map((c) => c.name).sort((a, b) => a.localeCompare(b, lang)))
    }
  })

  it('nombres de los frecuentes, y los mismos que usa el envío', () => {
    expect(FREQUENT_ORIGINS.map((c) => originName(c))).toEqual(['Perú', 'Japón', 'Estados Unidos', 'Italia', 'Brasil', 'Argentina', 'Chile', 'México', 'España', 'China'])
    expect(['PE', 'JP', 'US', 'IT'].map((c) => originName(c, 'en'))).toEqual(['Peru', 'Japan', 'United States', 'Italy'])
    for (const c of COUNTRIES.filter((x) => x.code !== 'OTRO')) expect(originName(c.code)).toBe(c.name)
  })

  it('normaliza el código y descarta lo que no es un país', () => {
    expect(['pe', ' JP ', 'XX', 'PER', '', null, undefined].map(originCode)).toEqual(['PE', 'JP', null, null, null, null, null])
    expect(originName('XX')).toBe('')
  })

  it('no choca con ?orig=licenciado (Edición)', () => {
    const products = [
      { code: 'A', title: 'A', status: 'published', stock: 1, license_type: 'licenciado', origin_country: 'JP' },
      { code: 'B', title: 'B', status: 'published', stock: 1, license_type: 'original', origin_country: 'PE' },
    ]
    const filters = filtersFromParams(new URLSearchParams('orig=licenciado'))
    expect(filterProducts(products, filters).map((p) => p.code)).toEqual(['A'])
    expect(filtersToParams(filters).toString()).toBe('orig=licenciado')
  })
})
