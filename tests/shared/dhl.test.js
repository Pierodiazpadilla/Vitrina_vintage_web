import {
  OTHER_COUNTRY, dhlCountryOptions, dhlShipping, filterRates, normalizeRates, parseDhlForm, rateName,
} from '../../src/shared/dhl.js'
import { orderTotals } from '../../src/features/cart/OrderSummary.jsx'
import { buildOrderMessage } from '../../src/shared/whatsapp.js'
import { MESSAGES } from '../../src/shared/i18n/index.js'
import { byCode } from '../fixtures/products.js'

const RATES = normalizeRates([
  { id: '1', country_code: 'MX', country_name_es: 'México', country_name_en: 'Mexico', zone: 'Norteamérica', price_pen: '240.00', is_active: true },
  { id: '2', country_code: 'ES', country_name_es: 'España', country_name_en: 'Spain', zone: 'Europa', price_pen: '280.50', is_active: true },
  { id: '3', country_code: 'JP', country_name_es: 'Japón', country_name_en: 'Japan', zone: 'Asia', price_pen: '300', is_active: false },
])
const abroad = { location: 'extranjero', deliveryId: 'dhl', country: 'MX' }
const line = { product: byCode('VR1111'), variant: null, qty: 2 } // S/ 100

describe('normalizeRates', () => {
  it('solo destinos activos con precio válido, ordenados por nombre', () => {
    expect(RATES.map((r) => [r.country_code, r.price_pen])).toEqual([['ES', 280.5], ['MX', 240]])
    expect(normalizeRates([{ country_code: 'X1', country_name_es: 'X', price_pen: 'abc', is_active: true }, null])).toEqual([])
    expect(normalizeRates('basura')).toEqual([])
  })
  it('precio nulo o vacío no se convierte en envío gratis', () => {
    expect(normalizeRates([{ country_code: 'X1', country_name_es: 'X', price_pen: null, is_active: true }])).toEqual([])
  })
})

describe('dhlShipping', () => {
  it('da el país y el costo en soles', () => {
    expect(dhlShipping(RATES, abroad)).toEqual({ code: 'MX', name_es: 'México', name_en: 'Mexico', pricePen: 240 })
  })
  it('null fuera de DHL, sin país, país sin tarifa u "otro país"', () => {
    expect(dhlShipping(RATES, { ...abroad, location: 'lima', deliveryId: 'olva' })).toBe(null)
    expect(dhlShipping(RATES, { ...abroad, country: '' })).toBe(null)
    expect(dhlShipping(RATES, { ...abroad, country: 'JP' })).toBe(null)
    expect(dhlShipping(RATES, { ...abroad, country: OTHER_COUNTRY })).toBe(null)
  })
  it('opciones: los activos en el idioma elegido y "otro país" al final', () => {
    expect(dhlCountryOptions(RATES, 'en').map((o) => o.code)).toEqual(['MX', 'ES', OTHER_COUNTRY])
    expect(dhlCountryOptions(RATES, 'es').map((o) => o.code)).toEqual(['ES', 'MX', OTHER_COUNTRY])
    expect(rateName(RATES[0], 'en')).toBe('Spain')
  })
})

describe('orderTotals con envío DHL', () => {
  it('suma el envío al total', () => {
    expect(orderTotals([line], 'wu-mg', 'MX', null, 240)).toMatchObject({ sub: 100, shipping: 240, total: 340 })
  })
  it('el 8 % de PayPal se calcula sobre todo el depósito: producto menos cupón más envío', () => {
    const t = orderTotals([line], 'paypal', 'MX', { code: 'X10', discountPen: 10 }, 240)
    expect(t.surcharge.amount).toBe(26.4)
    expect(t.total).toBe(356.4)
  })
  it('sin envío no cambia', () => {
    expect(orderTotals([line], 'wu-mg', 'MX')).toMatchObject({ shipping: 0, total: 100 })
  })
})

describe('WhatsApp con envío DHL', () => {
  const order = {
    lines: [line], ...abroad, paymentId: 'wu-mg', name: 'Ana', city: 'Monterrey', acceptedPolicies: true,
    shipping: dhlShipping(RATES, abroad),
  }
  it('español y soles', () => {
    const m = buildOrderMessage(order)
    expect(m).toContain('*Subtotal:* S/ 100.00')
    expect(m).toContain('*Envío DHL:* México — S/ 240.00')
    expect(m).toContain('*Total:* S/ 340.00')
    expect(m).toContain('*Entrega:* DHL internacional — Monterrey, México (envío incluido en el total)')
    expect(m).not.toMatch(/https?:|cotizar/)
    expect(m).not.toMatch(/\p{Extended_Pictographic}/u)
  })
  it('inglés y dólares, con el total en soles como referencia', () => {
    const m = buildOrderMessage(order, { lang: 'en', currency: 'USD', rate: 4 })
    expect(m).toContain('*DHL shipping:* Mexico — $ 60.00 USD')
    expect(m).toContain('*Total:* $ 85.00 USD (S/ 340.00)')
    expect(m).toContain('*Delivery:* DHL international — Monterrey, Mexico (shipping included in the total)')
  })
  it('PayPal: la comisión del mensaje coincide con la del resumen', () => {
    const m = buildOrderMessage({ ...order, paymentId: 'paypal' })
    expect(m).toContain('S/ 27.20 (PayPal +8%)')
    expect(m).toContain('*Total:* S/ 367.20 + $10 USD')
  })
  it('un nombre de país con saltos de línea o enlace queda limpio', () => {
    const m = buildOrderMessage({ ...order, shipping: { ...order.shipping, name_es: 'México\nhttps://x.test *hola*' } })
    expect(m).not.toMatch(/https?:/)
    expect(m).toMatch(/\*Envío DHL:\* México hola — S\/ 240\.00/)
  })
})

describe('admin: formulario y búsqueda', () => {
  it('limpia y valida', () => {
    expect(parseDhlForm({ country_code: ' pt ', country_name_es: ' Portugal ', country_name_en: 'Portugal', zone: ' ', price_pen: '280,5' }))
      .toEqual({ ok: true, value: { country_code: 'PT', country_name_es: 'Portugal', country_name_en: 'Portugal', zone: null, price_pen: 280.5 } })
  })
  it('errores legibles', () => {
    const r = parseDhlForm({ country_code: '', country_name_es: '', country_name_en: '', price_pen: '-1' })
    expect(r.ok).toBe(false)
    expect(r.errors).toHaveLength(4)
    expect(parseDhlForm({ country_code: 'OTRO', country_name_es: 'a', country_name_en: 'a', price_pen: '1' }).ok).toBe(false)
  })
  it('busca por código, nombre o zona sin tildes', () => {
    const codes = (q) => filterRates(RATES, q).map((r) => r.country_code)
    expect(codes('mexico')).toEqual(['MX'])
    expect(codes('spain')).toEqual(['ES'])
    expect(codes('EUROPA')).toEqual(['ES'])
    expect(codes('')).toHaveLength(2)
  })
})

describe('i18n', () => {
  it('paridad exacta ES/EN (las etiquetas que viven en los datos solo se traducen en EN)', () => {
    const data = /^(category|tag|location|delivery|shipping|payment|surcharge|country)\./
    const keys = (l) => Object.keys(MESSAGES[l]).filter((k) => !data.test(k)).sort()
    expect(keys('en')).toEqual(keys('es'))
    for (const k of keys('es')) expect(typeof MESSAGES.en[k]).toBe(typeof MESSAGES.es[k])
  })
})
