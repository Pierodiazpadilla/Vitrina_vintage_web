import {
  DHL_WEIGHT_STEPS, OTHER_COUNTRY, dhlCountryOptions, dhlQuote, filterRates, normalizeRates, normalizeZoneRates,
  parseDhlForm, parseDhlParams, parseKg, parseUsd, rateName,
} from '../../src/shared/dhl.js'
import {
  DHL_DEFAULTS, billedWeight, calculateDhlShipping, dhlItems, dhlParams, parseWeightKg,
} from '../../src/shared/orderTotals.js'
import { orderTotals } from '../../src/features/cart/OrderSummary.jsx'
import { buildOrderMessage } from '../../src/shared/whatsapp.js'
import { MESSAGES } from '../../src/shared/i18n/index.js'
import { byCode } from '../fixtures/products.js'

const RATES = normalizeRates([
  { id: '1', country_code: 'MX', country_name_es: 'México', country_name_en: 'Mexico', zone: 1, is_active: true },
  { id: '2', country_code: 'ES', country_name_es: 'España', country_name_en: 'Spain', zone: '2', is_active: true },
  { id: '3', country_code: 'JP', country_name_es: 'Japón', country_name_en: 'Japan', zone: 3, is_active: false },
  { id: '4', country_code: 'AU', country_name_es: 'Australia', country_name_en: 'Australia', zone: 4, is_active: true },
])
// Tramos del tarifario oficial (numeric de Postgres llega como texto)
const ZONE_ROWS = [
  { weight_kg: '0.5', zone_1_usd: '49.63', zone_2_usd: '58.20', zone_3_usd: '67.01', zone_4_usd: '76.60' },
  { weight_kg: '1.0', zone_1_usd: '49.88', zone_2_usd: '58.20', zone_3_usd: '67.01', zone_4_usd: '77.37' },
  { weight_kg: '1.5', zone_1_usd: '50.14', zone_2_usd: '58.20', zone_3_usd: '67.01', zone_4_usd: '78.13' },
  { weight_kg: '2.0', zone_1_usd: '50.39', zone_2_usd: '58.20', zone_3_usd: '67.01', zone_4_usd: '78.91' },
  { weight_kg: '25.0', zone_1_usd: '281.02', zone_2_usd: '276.51', zone_3_usd: '286.00', zone_4_usd: '332.54' },
]
const ZONES = normalizeZoneRates(ZONE_ROWS)
const SETTINGS = { dhl_fuel_surcharge_pct: 43, dhl_igv_pct: 18, dhl_default_item_weight_kg: 0.35 }
const calc = (kg, zone = 1, extra = {}) => calculateDhlShipping({
  items: [{ weight_kg: kg, qty: 1 }], country: { zone }, zoneRates: ZONES, settings: SETTINGS, exchangeRate: 3.75, ...extra,
})

describe('parseWeightKg (products.weight es texto libre)', () => {
  it('entiende g, kg, lb y oz, con coma o punto decimal', () => {
    expect(parseWeightKg('350 g')).toBe(0.35)
    expect(parseWeightKg('1.2 kg')).toBe(1.2)
    expect(parseWeightKg('1,5kg')).toBe(1.5)
    expect(parseWeightKg('2 lb')).toBe(0.907)
    expect(parseWeightKg('12 oz')).toBe(0.34)
    expect(parseWeightKg('800 gr.')).toBe(0.8)
  })
  it('número sin unidad: kg hasta 25, gramos si es mayor', () => {
    expect(parseWeightKg('0.4')).toBe(0.4)
    expect(parseWeightKg('350')).toBe(0.35)
    expect(parseWeightKg(0.6)).toBe(0.6)
  })
  it('vacío, cero o ilegible → null (se usa el peso por defecto)', () => {
    for (const v of [null, undefined, '', '0 g', 'liviano', '3 toneladas', -1]) expect(parseWeightKg(v)).toBe(null)
  })
  it('dhlItems toma el peso del producto o deja null', () => {
    expect(dhlItems([{ product: { weight: '500 g' }, qty: 2 }, { product: {}, qty: 1 }]))
      .toEqual([{ weight_kg: 0.5, qty: 2 }, { weight_kg: null, qty: 1 }])
  })
})

describe('redondeo al tramo de 0.5 kg', () => {
  it('hacia arriba, con mínimo 0.5 kg', () => {
    expect(billedWeight(0)).toBe(0.5)
    expect(billedWeight(0.1)).toBe(0.5)
    expect(billedWeight(0.5)).toBe(0.5)
    expect(billedWeight(0.51)).toBe(1)
    expect(billedWeight(0.7)).toBe(1)
    expect(billedWeight(1.05)).toBe(1.5)
    expect(billedWeight(24.9)).toBe(25)
  })
  it('sin errores de coma flotante (0.1 × 15 = 1.5000000000000002 no salta a 2.0)', () => {
    expect(billedWeight(0.1 * 15)).toBe(1.5)
    const r = calculateDhlShipping({ items: [{ weight_kg: 0.1, qty: 15 }], country: { zone: 1 }, zoneRates: ZONES, settings: SETTINGS, exchangeRate: 3.75 })
    expect(r).toMatchObject({ totalWeightKg: 1.5, billedWeightKg: 1.5 })
  })
  it('los 50 tramos oficiales van de 0.5 a 25 kg', () => {
    expect(DHL_WEIGHT_STEPS).toHaveLength(50)
    expect(DHL_WEIGHT_STEPS[0]).toBe(0.5)
    expect(DHL_WEIGHT_STEPS.at(-1)).toBe(25)
  })
})

describe('calculateDhlShipping', () => {
  it('peso = peso del ítem o el default × cantidad', () => {
    const r = calculateDhlShipping({
      items: [{ weight_kg: null, qty: 2 }, { weight_kg: 0.5, qty: 1 }], country: { zone: 1 }, zoneRates: ZONES, settings: SETTINGS, exchangeRate: 3.75,
    })
    expect(r).toMatchObject({ totalWeightKg: 1.2, billedWeightKg: 1.5, baseUsd: 50.14 })
  })
  it('elige la columna de la zona del país', () => {
    expect(calc(1, 1).baseUsd).toBe(49.88)
    expect(calc(1, 2).baseUsd).toBe(58.2)
    expect(calc(1, 3).baseUsd).toBe(67.01)
    expect(calc(1, 4).baseUsd).toBe(77.37)
  })
  it('Fuel e IGV en cascada: base × (1 + fuel) × (1 + IGV), redondeado a 2 decimales', () => {
    // 49.88 × 1.43 × 1.18 = 84.168... → 84.17
    expect(calc(1, 1)).toMatchObject({ baseUsd: 49.88, fuelPct: 43, igvPct: 18, fuelUsd: 21.45, totalUsd: 84.17 })
    const r = calc(1, 1)
    expect(Math.round((r.baseUsd + r.fuelUsd + r.igvUsd) * 100) / 100).toBe(r.totalUsd)
    // 332.54 × 1.43 × 1.18 = 561.13
    expect(calc(25, 4).totalUsd).toBe(561.13)
    expect(calc(1, 1, { settings: { dhl_fuel_surcharge_pct: 0, dhl_igv_pct: 0 } }).totalUsd).toBe(49.88)
  })
  it('convierte a soles con el tipo de cambio de la tienda', () => {
    expect(calc(1, 1).totalPen).toBe(315.64) // 84.17 × 3.75
    expect(calc(1, 1, { exchangeRate: 4 }).totalPen).toBe(336.68)
    expect(calc(1, 1, { exchangeRate: '3.5000' })).toMatchObject({ totalUsd: 84.17, totalPen: 294.6 })
  })
  it('límite de 25 kg: 25 se cobra, más de 25 es carga pesada', () => {
    expect(calc(25)).toMatchObject({ exceedsMaxWeight: false, billedWeightKg: 25 })
    expect(calc(25.01)).toEqual({ exceedsMaxWeight: true, totalWeightKg: 25.01 })
    // aplica aunque no haya país elegido todavía
    expect(calculateDhlShipping({ items: [{ weight_kg: null, qty: 80 }], country: null, zoneRates: ZONES, exchangeRate: 3.75 }))
      .toEqual({ exceedsMaxWeight: true, totalWeightKg: 28 })
  })
  it('null sin zona válida, sin tramo publicado o sin tipo de cambio', () => {
    expect(calc(1, null)).toBe(null)
    expect(calc(1, 5)).toBe(null)
    expect(calc(3)).toBe(null) // tramo 3.0 no está en ZONES de prueba
    expect(calc(1, 1, { zoneRates: [] })).toBe(null)
    expect(calc(1, 1, { exchangeRate: 0 })).toBe(null)
  })
  it('parámetros inválidos o ausentes usan los defaults (43 / 18 / 0.35), nunca un envío más barato', () => {
    expect(dhlParams({})).toEqual({ fuelPct: 43, igvPct: 18, defaultItemKg: 0.35 })
    expect(dhlParams({ dhl_fuel_surcharge_pct: -5, dhl_igv_pct: 'abc', dhl_default_item_weight_kg: 0 })).toEqual({ fuelPct: 43, igvPct: 18, defaultItemKg: 0.35 })
    expect(dhlParams({ dhl_fuel_surcharge_pct: '40.5', dhl_igv_pct: '0', dhl_default_item_weight_kg: '0.5' })).toEqual({ fuelPct: 40.5, igvPct: 0, defaultItemKg: 0.5 })
    expect(DHL_DEFAULTS).toEqual({ dhl_fuel_surcharge_pct: 43, dhl_igv_pct: 18, dhl_default_item_weight_kg: 0.35 })
  })
})

describe('normalización de tablas', () => {
  it('destinos: solo activos con zona 1–4, por nombre', () => {
    expect(RATES.map((r) => [r.country_code, r.zone])).toEqual([['AU', 4], ['ES', 2], ['MX', 1]])
    expect(normalizeRates([{ country_code: 'X1', country_name_es: 'X', zone: null, is_active: true }])).toEqual([])
    expect(normalizeRates([{ country_code: 'X1', country_name_es: 'X', zone: 7, is_active: true }])).toEqual([])
    expect(normalizeRates('basura')).toEqual([])
  })
  it('tramos: números, ordenados, sin filas incompletas', () => {
    expect(ZONES[0]).toEqual({ weight_kg: 0.5, zone_1_usd: 49.63, zone_2_usd: 58.2, zone_3_usd: 67.01, zone_4_usd: 76.6 })
    expect(normalizeZoneRates([{ weight_kg: '1.0', zone_1_usd: 'x' }, { weight_kg: '30', zone_1_usd: 1, zone_2_usd: 1, zone_3_usd: 1, zone_4_usd: 1 }])).toEqual([])
    expect(normalizeZoneRates(null)).toEqual([])
  })
})

describe('dhlQuote (lo que usan el carrito, WhatsApp y la Edge Function)', () => {
  const line = { product: byCode('VR1111'), variant: null, qty: 2 } // S/ 100, sin peso → 0.70 kg
  const base = { rates: RATES, zoneRates: ZONES, settings: SETTINGS, exchangeRate: 3.75, lines: [line], location: 'extranjero', deliveryId: 'dhl' }

  it('arma país, zona, peso, tramo y costo', () => {
    expect(dhlQuote({ ...base, country: 'MX' })).toMatchObject({
      code: 'MX', name_es: 'México', name_en: 'Mexico', zone: 1, totalWeightKg: 0.7, billedWeightKg: 1, totalUsd: 84.17, pricePen: 315.64,
    })
  })
  it('null fuera de DHL, sin país, país inactivo u "otro país"', () => {
    expect(dhlQuote({ ...base, location: 'lima', deliveryId: 'olva', country: 'MX' })).toBe(null)
    expect(dhlQuote({ ...base, country: '' })).toBe(null)
    expect(dhlQuote({ ...base, country: 'JP' })).toBe(null)
    expect(dhlQuote({ ...base, country: OTHER_COUNTRY })).toBe(null)
  })
  it('más de 25 kg: carga pesada sin precio', () => {
    const heavy = { product: { ...byCode('VR1111'), weight: '13 kg' }, variant: null, qty: 2 }
    expect(dhlQuote({ ...base, lines: [heavy], country: 'MX' })).toMatchObject({ code: 'MX', exceedsMaxWeight: true, totalWeightKg: 26, pricePen: null })
  })
  it('opciones del selector: activos en el idioma elegido con su zona y "otro país" al final', () => {
    expect(dhlCountryOptions(RATES, 'en').map((o) => o.code)).toEqual(['AU', 'MX', 'ES', OTHER_COUNTRY])
    expect(dhlCountryOptions(RATES, 'es')[0]).toEqual({ code: 'AU', name: 'Australia', zone: 4 })
    expect(rateName(RATES[1], 'en')).toBe('Spain')
  })
})

describe('orderTotals con envío DHL', () => {
  const line = { product: byCode('VR1111'), variant: null, qty: 2 }
  it('suma el envío al total', () => {
    expect(orderTotals([line], 'wu-mg', 'MX', null, 315.64)).toMatchObject({ sub: 100, shipping: 315.64, total: 415.64 })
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
  const line = { product: byCode('VR1111'), variant: null, qty: 2 }
  const abroad = { location: 'extranjero', deliveryId: 'dhl', country: 'MX' }
  const shipping = dhlQuote({ rates: RATES, zoneRates: ZONES, settings: SETTINGS, exchangeRate: 3.75, lines: [line], ...abroad })
  const order = { lines: [line], ...abroad, paymentId: 'wu-mg', name: 'Ana', city: 'Monterrey', acceptedPolicies: true, shipping }

  it('español y soles, con peso y tramo', () => {
    const m = buildOrderMessage(order)
    expect(m).toContain('*Subtotal:* S/ 100.00')
    expect(m).toContain('*Envío DHL:* México — S/ 315.64 (0.70 kg → tramo 1.0 kg)')
    expect(m).toContain('*Total:* S/ 415.64')
    expect(m).toContain('*Entrega:* DHL internacional — Monterrey, México (envío incluido en el total)')
    expect(m).not.toMatch(/https?:|cotizar/)
    expect(m).not.toMatch(/\p{Extended_Pictographic}/u)
  })
  it('inglés y dólares, con el total en soles como referencia', () => {
    const m = buildOrderMessage(order, { lang: 'en', currency: 'USD', rate: 3.75 })
    expect(m).toContain('*DHL shipping:* Mexico — $ 84.17 USD (0.70 kg → 1.0 kg bracket)')
    expect(m).toContain('*Total:* $ 110.84 USD (S/ 415.64)')
    expect(m).toContain('*Delivery:* DHL international — Monterrey, Mexico (shipping included in the total)')
  })
  it('más de 25 kg: sin monto de envío, entrega como carga pesada a coordinar', () => {
    const heavy = { exceedsMaxWeight: true, totalWeightKg: 26, pricePen: null, code: 'MX', name_es: 'México', name_en: 'Mexico' }
    const m = buildOrderMessage({ ...order, shipping: heavy })
    expect(m).not.toContain('*Envío DHL:*')
    expect(m).toContain('*Total:* S/ 100.00')
    expect(m).toContain('Monterrey, México (carga pesada de 26.00 kg, envío a coordinar)')
  })
  it('un nombre de país con saltos de línea o enlace queda limpio', () => {
    const m = buildOrderMessage({ ...order, shipping: { ...shipping, name_es: 'México\nhttps://x.test *hola*' } })
    expect(m).not.toMatch(/https?:/)
    expect(m).toMatch(/\*Envío DHL:\* México hola — S\/ 315\.64/)
  })
})

describe('admin: formularios y búsqueda', () => {
  it('destino nuevo: limpia y valida con zona 1–4', () => {
    expect(parseDhlForm({ country_code: ' pt ', country_name_es: ' Portugal ', country_name_en: 'Portugal', zone: '2' }))
      .toEqual({ ok: true, value: { country_code: 'PT', country_name_es: 'Portugal', country_name_en: 'Portugal', zone: 2 } })
    const r = parseDhlForm({ country_code: '', country_name_es: '', country_name_en: '', zone: '9' })
    expect(r.ok).toBe(false)
    expect(r.errors).toHaveLength(4)
    expect(parseDhlForm({ country_code: 'OTRO', country_name_es: 'a', country_name_en: 'a', zone: 1 }).ok).toBe(false)
  })
  it('parámetros: Fuel 0–300, IGV 0–100, peso por defecto (0, 25]', () => {
    expect(parseDhlParams({ dhl_fuel_surcharge_pct: '43', dhl_igv_pct: '18,5', dhl_default_item_weight_kg: '0.35' }))
      .toEqual({ ok: true, value: { dhl_fuel_surcharge_pct: 43, dhl_igv_pct: 18.5, dhl_default_item_weight_kg: 0.35 } })
    const bad = parseDhlParams({ dhl_fuel_surcharge_pct: '-1', dhl_igv_pct: '101', dhl_default_item_weight_kg: '0' })
    expect(bad.ok).toBe(false)
    expect(bad.errors).toHaveLength(3)
    expect(parseKg('26').ok).toBe(false)
  })
  it('tarifa en USD', () => {
    expect(parseUsd('49,63')).toEqual({ ok: true, value: 49.63 })
    expect(parseUsd('-1').ok).toBe(false)
    expect(parseUsd('abc').ok).toBe(false)
  })
  it('busca por código o nombre sin tildes y filtra por zona', () => {
    const codes = (q, z) => filterRates(RATES, q, z).map((r) => r.country_code)
    expect(codes('mexico')).toEqual(['MX'])
    expect(codes('spain')).toEqual(['ES'])
    expect(codes('')).toHaveLength(3)
    expect(codes('', '4')).toEqual(['AU'])
    expect(codes('', 2)).toEqual(['ES'])
    expect(codes('mexico', '2')).toEqual([])
  })
})

describe('i18n', () => {
  it('paridad exacta ES/EN (las etiquetas que viven en los datos solo se traducen en EN)', () => {
    const data = /^(category|tag|location|delivery|shipping|payment|surcharge|country)\./
    const keys = (l) => Object.keys(MESSAGES[l]).filter((k) => !data.test(k)).sort()
    expect(keys('en')).toEqual(keys('es'))
    for (const k of keys('es')) expect(typeof MESSAGES.en[k]).toBe(typeof MESSAGES.es[k])
  })
  it('todas las claves nuevas de DHL Emprende existen en ambos idiomas', () => {
    for (const k of ['dhl.estimate', 'dhl.heavy', 'dhl.zoneShort', 'dhl.fees', 'missing.dhlHeavy', 'izipay.heavy', 'izipay.error.dhl_too_heavy',
      'wa.dhlWeight', 'wa.dhlHeavy', 'admin.dhl.title', 'admin.dhl.calcTotalPen', 'admin.dhl.cellLabel', 'admin.dhl.zoneFilter']) {
      expect(MESSAGES.es[k], k).toBeDefined()
      expect(MESSAGES.en[k], k).toBeDefined()
    }
  })
})
