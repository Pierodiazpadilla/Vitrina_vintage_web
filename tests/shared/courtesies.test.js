import { activeCourtesies, courtesyForm, courtesyPatch, courtesyText, toCourtesyPatch } from '../../src/shared/courtesies.js'
import { fetchCourtesies } from '../../src/lib/courtesies.js'
import { MESSAGES } from '../../src/shared/i18n/index.js'

const OWN = 'https://x.test/storage/v1/object/public/catalog/courtesies/a.webp'
const product = { id: 'p1', title: 'Sobre Pokémon', title_en: 'Pokémon pack', images: [{ full: 'https://x.test/products/P1/a-full.webp' }], stock: 4, price: 10 }

describe('courtesyPatch: lo que un producto deja en su cortesía', () => {
  it('sin fila y encendida: usa título y foto del producto; nunca toca stock ni precio', () => {
    const patch = courtesyPatch(product, { enabled: true, conditions_es: ' Por compras de S/ 100 ', conditions_en: '' }, null)
    expect(patch).toEqual({
      is_active: true, conditions_es: 'Por compras de S/ 100', conditions_en: null,
      title_es: 'Sobre Pokémon', title_en: 'Pokémon pack', image_url: product.images[0].full,
    })
  })

  it('apagada: solo is_active = false; sin fila o ya inactiva no hace nada', () => {
    expect(courtesyPatch(product, { enabled: false }, { is_active: true })).toEqual({ is_active: false })
    expect(courtesyPatch(product, { enabled: false }, { is_active: false })).toBe(null)
    expect(courtesyPatch(product, { enabled: false }, null)).toBe(null)
  })

  it('título o foto personalizados en Cortesías se respetan', () => {
    const row = { is_active: false, title_es: 'Sobre de regalo', title_en: 'Gift pack', image_url: OWN }
    const patch = courtesyPatch(product, courtesyForm(row), row, product)
    expect(patch).toBe(null)
    const on = courtesyPatch(product, { enabled: true, conditions_es: 'x' }, row, product)
    expect(on).toEqual({ is_active: true, conditions_es: 'x', conditions_en: null })
  })

  it('sin personalizar, siguen al producto cuando cambia de título o portada', () => {
    const row = { is_active: true, title_es: 'Nombre viejo', title_en: null, image_url: 'https://x.test/products/P1/old-full.webp' }
    const patch = courtesyPatch(product, { enabled: true }, row, { title: 'Nombre viejo' })
    expect(patch).toMatchObject({ title_es: 'Sobre Pokémon', title_en: 'Pokémon pack', image_url: product.images[0].full })
  })
})

describe('textos, orden y formulario', () => {
  it('solo activas, en orden', () => {
    const list = [{ id: 'b', title_es: 'B', is_active: true, sort_order: 2 }, { id: 'x', title_es: 'X', is_active: false, sort_order: 0 }, { id: 'a', title_es: 'A', is_active: true, sort_order: 1 }]
    expect(activeCourtesies(list).map((c) => c.id)).toEqual(['a', 'b'])
    expect(activeCourtesies(null)).toEqual([])
  })
  it('sin inglés cae al español', () => {
    expect(courtesyText({ title_es: 'Mica', title_en: ' ' }, 'title', 'en')).toBe('Mica')
    expect(courtesyText({ title_es: 'Mica', title_en: 'Sleeve' }, 'title', 'en')).toBe('Sleeve')
    expect(courtesyText({ title_es: 'Mica', title_en: 'Sleeve' }, 'title', 'es')).toBe('Mica')
  })
  it('el título es obligatorio y los cambios parciales no piden el resto', () => {
    expect(() => toCourtesyPatch({ title_es: '  ' })).toThrow('Escribe el título')
    expect(toCourtesyPatch({ is_active: false })).toEqual({ is_active: false })
  })
  it('la consulta pública pide solo las activas', async () => {
    const ops = []
    const q = new Proxy({}, { get: (_t, p) => (p === 'then' ? (r) => r({ data: [{ id: 'a', title_es: 'A', is_active: true }], error: null }) : (...a) => { ops.push([p, ...a]); return q }) })
    expect(await fetchCourtesies({ from: (t) => { ops.push(['from', t]); return q } })).toHaveLength(1)
    expect(ops).toContainEqual(['from', 'courtesies'])
    expect(ops).toContainEqual(['eq', 'is_active', true])
    expect(await fetchCourtesies(null)).toEqual([])
  })
})

it('las claves de etiquetas y cortesías tienen paridad exacta ES/EN', () => {
  const mine = (k) => /^(courtesies\.|admin\.courtesies\.|admin\.badge\.)/.test(k) ||
    ['product.preorderTag', 'product.preorderEta', 'product.arrives', 'fact.eta', 'footer.courtesies', 'admin.nav.courtesies'].includes(k)
  const es = Object.keys(MESSAGES.es).filter(mine).sort()
  expect(es.length).toBeGreaterThan(50)
  expect(Object.keys(MESSAGES.en).filter(mine).sort()).toEqual(es)
  for (const k of es) expect(typeof MESSAGES.en[k]).toBe(typeof MESSAGES.es[k])
})
