import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { finalZoneRates } from '../../src/shared/dhlMargin.js'
import { dhlQuote, normalizeRates, normalizeZoneRates } from '../../src/shared/dhl.js'
import { DHL_ZONES, orderTotals } from '../../src/shared/orderTotals.js'
import { chargedAmount, deliveryDetails, orderAmounts, toCents } from '../../src/shared/izipay.js'
import { buildOrderMessage } from '../../src/shared/whatsapp.js'
import { ADMIN_DHL_MESSAGES } from '../../src/shared/i18n/adminDhl.js'
import { round2 } from '../../src/shared/pricing.js'
import { byCode } from '../fixtures/products.js'

// Los 50 tramos del tarifario oficial, tal como los precarga la migración
const BASE = [...readFileSync('supabase/migrations/20261216130000_dhl_emprende_zones.sql', 'utf8')
  .matchAll(/\((\d+\.\d), (\d+\.\d{2}), (\d+\.\d{2}), (\d+\.\d{2}), (\d+\.\d{2})\)/g)]
  .map((m) => ({ weight_kg: m[1], zone_1_usd: m[2], zone_2_usd: m[3], zone_3_usd: m[4], zone_4_usd: m[5] }))
const DHL = { fuel_pct: '43.00', igv_pct: '18.00', margin_pct: '0.00' }
const MARGINS = [0, 12.5, 15, 20, 25]
const COUNTRIES = [['US', 1], ['ES', 2], ['JP', 3], ['AU', 4]]
  .map(([country_code, zone]) => ({ country_code, country_name_es: country_code, country_name_en: country_code, zone, is_active: true }))

/** round(numeric, 2) de Postgres, con enteros y sin pasar por finalZoneRates. */
function sqlRound(base, margin) {
  const n = BigInt(base.replace('.', '')) * 143n * 118n * BigInt(margin * 100 + 10000)
  const cents = (n * 2n + 100_000_000n) / 200_000_000n
  return `${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`
}
/** Respuesta de la RPC get_dhl_zone_rates(). */
const rpcRows = (margin) => BASE.map((r) => ({
  weight_kg: r.weight_kg, ...Object.fromEntries(DHL_ZONES.map((z) => [`zone_${z}_usd`, sqlRound(r[`zone_${z}_usd`], margin)])),
}))

describe('finalZoneRates', () => {
  it('con margen 0 cobra lo mismo que antes en las 200 tarifas', () => {
    expect(BASE).toHaveLength(50)
    const out = finalZoneRates(BASE, DHL)
    BASE.forEach((r, i) => DHL_ZONES.forEach((z) => {
      expect(out[i][`zone_${z}_usd`]).toBe(round2(Number(r[`zone_${z}_usd`]) * 1.43 * 1.18))
    }))
  })

  // md5 de las 200 tarifas calculadas en el Postgres del proyecto con la misma expresión de la RPC (28/12/2026)
  it.each([
    [0, '8ef31a66d644224e233d050de103a66f'],
    [12.5, '6434544d104c943514463316b2dffe1f'],
    [15, '3194f6f6442aa798ae0485d1841ffe69'],
    [20, '72a036b2f5060439378e12d5c7f4dea5'],
    [25, '5ffe3c45e38c2acee8acd6439936d6e9'],
    [7.77, '5969e0f258e1e1a091e6d25aa28d3126'],
    [33.33, 'f2181e25b92bae945adc91a7451de264'],
    [200, '5e37ea4c26d6701e29de6c01920f6361'],
  ])('margen %s %%: mismos céntimos que la RPC en Postgres', (margin_pct, md5) => {
    const text = finalZoneRates(BASE, { ...DHL, margin_pct }).map((r) => DHL_ZONES.map((z) => r[`zone_${z}_usd`].toFixed(2)).join(',')).join('|')
    expect(createHash('md5').update(text).digest('hex')).toBe(md5)
  })

  it('parámetros ausentes o inválidos: sin tarifa, nunca un envío más barato', () => {
    for (const p of [null, undefined, {}, { ...DHL, fuel_pct: null }, { ...DHL, igv_pct: 'x' }, { ...DHL, margin_pct: -1 }]) expect(finalZoneRates(BASE, p)).toEqual([])
    expect(finalZoneRates(null, DHL)).toEqual([])
  })
})

describe('paridad carrito ↔ izipay-create-payment', () => {
  it.each(MARGINS)('margen %s %%: mismo envío y total en los 50 tramos, 4 zonas, PEN y USD', (margin) => {
    const cartZones = normalizeZoneRates(JSON.parse(JSON.stringify(rpcRows(margin))))
    const zoneRateRows = finalZoneRates(BASE, { ...DHL, margin_pct: margin })
    const settings = { dhl_default_item_weight_kg: '0.350' }
    const coupon = { code: 'X10', discountPen: 10 }
    const bad = []
    for (const { weight_kg } of BASE) for (const { country_code: country } of COUNTRIES) for (const usdRate of [3.5, 3.75, 3.8127]) {
      const lines = [{ product: { ...byCode('VR1111'), weight: `${weight_kg} kg` }, variant: null, qty: 1 }]
      const checkout = { location: 'extranjero', deliveryId: 'dhl', country }
      const shipping = dhlQuote({ rates: normalizeRates(COUNTRIES), zoneRates: cartZones, settings, exchangeRate: usdRate, lines, ...checkout })
      const cart = orderTotals(lines, 'izipay', country, coupon, shipping.pricePen)
      for (const currency of ['PEN', 'USD']) {
        const server = orderAmounts({ lines, checkout, rateRows: COUNTRIES, zoneRateRows, settings, usdRate, coupon, currency })
        if (!(shipping.pricePen > 0) || server.shipping_pen !== shipping.pricePen || server.shipping.totalUsd !== shipping.totalUsd
          || server.total_pen !== cart.total || server.amount_cents !== toCents(chargedAmount(cart.total, currency, usdRate))) bad.push([weight_kg, country, usdRate, currency])
      }
    }
    expect(bad).toEqual([])
  })
})

describe('privacidad del margen', () => {
  const lines = [{ product: byCode('VR1111'), variant: null, qty: 2 }]
  const checkout = { location: 'extranjero', deliveryId: 'dhl', country: 'US' }
  const { shipping } = orderAmounts({ lines, checkout, rateRows: COUNTRIES, zoneRateRows: finalZoneRates(BASE, { ...DHL, margin_pct: 12.5 }), usdRate: 3.5 })
  const secret = /marg[ei]n|fuel|igv|base_?usd|12\.5|49\.88|84\.17|10\.52/i

  it('el pedido guardado y el mensaje de WhatsApp solo llevan el total final', () => {
    const { dhl } = deliveryDetails(checkout, shipping, 0.7)
    expect(Object.keys(dhl).sort()).toEqual(['billed_weight_kg', 'country', 'exchange_rate', 'name_es', 'price_pen', 'total_usd', 'total_weight_kg', 'zone'])
    expect(dhl.total_usd).toBe(94.69)
    expect(JSON.stringify(dhl)).not.toMatch(secret)
    for (const lang of ['es', 'en']) {
      const m = buildOrderMessage({ lines, ...checkout, paymentId: 'wu-mg', name: 'Ana', city: 'Miami', acceptedPolicies: true, shipping }, { lang, currency: 'USD', rate: 3.5 })
      expect(m).toContain('$ 94.69 USD')
      expect(m).not.toMatch(secret)
    }
  })

  it('solo el panel importa el margen y sus textos; los diccionarios públicos no lo mencionan', () => {
    const files = readdirSync('src', { recursive: true }).map((f) => join('src', f).replaceAll('\\', '/')).filter((f) => /\.jsx?$/.test(f))
    const users = files.filter((f) => /from '[^']*(dhlMargin|adminDhl)\.js'/.test(readFileSync(f, 'utf8')))
    expect(users.sort()).toEqual(['src/features/admin/DhlAdmin.jsx', 'src/features/admin/adminApi.js'])
    for (const l of ['es', 'en']) {
      const own = readFileSync(`src/shared/i18n/${l}.js`, 'utf8').split('\n').filter((line) => /'(admin\.)?dhl\./.test(line)).join('\n')
      expect(own).not.toMatch(/marg[ei]n|fuel|\bigv\b/i)
    }
  })

  it('textos del panel con paridad ES/EN', () => {
    const { es, en } = ADMIN_DHL_MESSAGES
    expect(Object.keys(en)).toEqual(Object.keys(es))
    for (const k of Object.keys(es)) expect(typeof en[k]).toBe(typeof es[k])
  })
})
