import { complementaryFor, recommendationsFor } from '../../src/shared/related.js'

const row = (code, extra = {}) => ({
  id: `id-${code}`, code, category: 'variado', status: 'published', stock: 1, published_at: '2026-11-01T00:00:00Z', ...extra,
})

describe('complementaryFor', () => {
  const all = [
    row('A', { complementary_product_ids: ['id-M1', 'id-SOLD', 'id-NOSTOCK', 'id-DRAFT', 'id-M2', 'id-M1', 'id-A', 'id-X'] }),
    row('M1'), row('M2'),
    row('SOLD', { status: 'sold' }), row('NOSTOCK', { stock: 0 }), row('DRAFT', { status: 'draft' }),
  ]
  it('solo publicados con stock, en el orden configurado, sin duplicados ni el propio producto', () => {
    expect(complementaryFor(all[0], all).map((p) => p.code)).toEqual(['M1', 'M2'])
  })
  it('sin ids configurados devuelve []', () => {
    expect(complementaryFor(row('B'), all)).toEqual([])
    expect(complementaryFor(row('C', { complementary_product_ids: undefined }), all)).toEqual([])
  })
})

describe('recommendationsFor', () => {
  const current = row('CUR', { category: 'futbol' })
  const all = [
    current,
    row('F1', { category: 'futbol', published_at: '2026-11-02T00:00:00Z' }),
    row('F2', { category: 'futbol', published_at: '2026-11-05T00:00:00Z' }),
    row('FS', { category: 'futbol', status: 'sold' }),
    row('O1', { published_at: '2026-11-10T00:00:00Z' }),
    row('O2', { published_at: '2026-11-09T00:00:00Z' }),
    row('O3', { published_at: '2026-11-08T00:00:00Z' }),
    row('COMP', { category: 'futbol' }),
  ]
  it('misma categoría primero (más nuevos), completa con otros publicados y excluye actual y complementos', () => {
    const recs = recommendationsFor(current, all, { exclude: [all.at(-1)] })
    expect(recs.map((p) => p.code)).toEqual(['F2', 'F1', 'O1', 'O2'])
  })
  it('nunca devuelve más de 4', () => {
    expect(recommendationsFor(current, all)).toHaveLength(4)
  })
})
