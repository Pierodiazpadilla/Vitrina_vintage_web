// Montos de un pedido (sin React ni navegador): los usan el carrito, el mensaje de WhatsApp y la Edge Function
// izipay-create-payment, para que el servidor recalcule con exactamente las mismas reglas.
import { round2, subtotal, surchargeFor } from './pricing.js'
import { IZIPAY_PAYMENT_ID } from './checkoutRules.js'

/** Comisión (%) por pagar en línea con tarjeta. Única fuente: la usan el carrito y lo que cobra la Edge Function. */
export const IZIPAY_FEE_PCT = 5

/** Comisión de Izipay sobre la base en soles; 0 con cualquier otro método. Se calcula en céntimos enteros. */
export const izipayFee = (paymentId, base) => (
  paymentId === IZIPAY_PAYMENT_ID ? Math.round(Math.round(base * 100) * IZIPAY_FEE_PCT / 100) / 100 : 0
)

/** Descuento del cupón en soles ({ code, discountPen }), nunca mayor que el subtotal. */
export function couponDiscount(coupon, sub) {
  const d = round2(Number(coupon?.discountPen) || 0)
  return coupon?.code && d > 0 ? Math.min(d, round2(Number(sub) || 0)) : 0
}

/**
 * El cupón ({ code, discountPen }) se descuenta del subtotal; las cortesías adicionales pagadas y el envío DHL se suman
 * antes del recargo: la pasarela cobra sobre todo el depósito (políticas §4B). Con Izipay se añade su comisión sobre
 * esa misma base: base = subtotal − cupón + cortesías adicionales + envío.
 * @param {Array<{ product, variant, qty }>} items
 * @param {number} [courtesyExtraPen]  courtesyQuote(...).extraTotalPen (la cortesía GRATIS no suma nada)
 */
export function orderTotals(items, paymentId, country, coupon = null, shippingPen = 0, courtesyExtraPen = 0) {
  const shipping = round2(Number(shippingPen) || 0)
  const courtesyExtra = round2(Math.max(0, Number(courtesyExtraPen) || 0))
  const sub = subtotal(items)
  const discount = couponDiscount(coupon, sub)
  const base = round2(sub - discount + courtesyExtra + shipping)
  const s = surchargeFor(paymentId, base, country)
  const paymentFee = izipayFee(paymentId, base)
  return {
    sub, discount, courtesyExtra, shipping, base, surcharge: s, paymentFee, paymentFeePct: paymentFee > 0 ? IZIPAY_FEE_PCT : 0,
    total: round2(base + s.amount + paymentFee),
  }
}

// ───────────── Envío DHL Emprende: peso × zona + Fuel + IGV ─────────────
// Tarifario oficial DHL Express Perú (public.dhl_zone_rates): tramos de 0.5 kg hasta 25 kg, 4 zonas, en USD.
// Esta función es la ÚNICA fuente del cálculo: la usan el carrito, el mensaje de WhatsApp y la Edge Function
// izipay-create-payment (que cobra con lo mismo que el cliente ve).

export const DHL_MIN_KG = 0.5
export const DHL_MAX_KG = 25
export const DHL_ZONES = [1, 2, 3, 4]
/** Mismos defaults que las columnas de store_settings. */
export const DHL_DEFAULTS = Object.freeze({ dhl_fuel_surcharge_pct: 43, dhl_igv_pct: 18, dhl_default_item_weight_kg: 0.35 })

const UNIT_KG = { kg: 1, kgs: 1, kilo: 1, kilos: 1, g: 0.001, gr: 0.001, grs: 0.001, gramos: 0.001, lb: 0.45359237, lbs: 0.45359237, oz: 0.028349523125 }

/**
 * products.weight es texto libre ("350 g", "1.2 kg", "1,5kg", "12 oz") → kilogramos, o null si no se entiende.
 * Un número sin unidad se toma en kg si es ≤ 25 y en gramos si es mayor ("350" → 0.35 kg).
 */
export function parseWeightKg(value) {
  if (typeof value === 'number') return Number.isFinite(value) && value > 0 ? value : null
  const m = String(value ?? '').trim().toLowerCase().replace(',', '.').match(/^(\d+(?:\.\d+)?)\s*([a-z]*)\.?$/)
  if (!m) return null
  const n = Number(m[1])
  if (!(n > 0)) return null
  if (!m[2]) return n <= DHL_MAX_KG ? n : n / 1000
  const factor = UNIT_KG[m[2]]
  return factor ? Math.round(n * factor * 1000) / 1000 : null
}

/** Líneas del carrito ({ product, qty }) → ítems para el cálculo ({ weight_kg, qty }). */
export const dhlItems = (lines) => (lines ?? []).map((l) => ({
  weight_kg: l.weight_kg ?? parseWeightKg(l.product?.weight),
  qty: Number(l.qty) || 0,
}))

/** Peso real del paquete en kg; los productos sin peso usan el peso por defecto de la tienda. */
export function packageWeightKg(items, settings) {
  const { defaultItemKg } = dhlParams(settings)
  return Math.round((items ?? []).reduce((sum, it) => {
    const w = Number(it?.weight_kg)
    return sum + (w > 0 ? w : defaultItemKg) * (Number(it?.qty) || 0)
  }, 0) * 1000) / 1000
}

/** Tramo que se cobra: múltiplo de 0.5 kg hacia arriba, mínimo 0.5 kg. */
export function billedWeight(totalWeightKg) {
  const kg = Math.round((Number(totalWeightKg) || 0) * 1000) / 1000 // evita 1.5000000000000002 → tramo 2.0
  return Math.max(DHL_MIN_KG, Math.ceil(kg * 2) / 2)
}

const pct = (v, fallback) => {
  const n = Number(v)
  return v == null || v === '' || !Number.isFinite(n) || n < 0 ? fallback : n
}

/** Parámetros de store_settings con sus defaults (un valor inválido nunca deja el envío en 0). */
export function dhlParams(settings = {}) {
  const w = Number(settings?.dhl_default_item_weight_kg)
  return {
    fuelPct: pct(settings?.dhl_fuel_surcharge_pct, DHL_DEFAULTS.dhl_fuel_surcharge_pct),
    igvPct: pct(settings?.dhl_igv_pct, DHL_DEFAULTS.dhl_igv_pct),
    defaultItemKg: w > 0 && w <= DHL_MAX_KG ? w : DHL_DEFAULTS.dhl_default_item_weight_kg,
  }
}

/**
 * @param {{ items: Array<{ weight_kg?: number|null, qty: number }>, country: { zone: number }|null,
 *           zoneRates: Array<{ weight_kg, zone_1_usd, zone_2_usd, zone_3_usd, zone_4_usd }>,
 *           settings?: object, exchangeRate: number }} input
 * @returns {null  — sin país/zona o sin tramo publicado (se cotiza por WhatsApp)
 *   | { exceedsMaxWeight: true, totalWeightKg }  — más de 25 kg: carga pesada, se coordina por WhatsApp
 *   | { exceedsMaxWeight: false, zone, totalWeightKg, billedWeightKg, baseUsd, fuelPct, igvPct, fuelUsd, igvUsd,
 *       totalUsd, totalPen, exchangeRate }}
 */
export function calculateDhlShipping({ items, country, zoneRates, settings, exchangeRate }) {
  const { fuelPct, igvPct } = dhlParams(settings)
  const totalWeightKg = packageWeightKg(items, settings)
  if (totalWeightKg > DHL_MAX_KG) return { exceedsMaxWeight: true, totalWeightKg }
  const zone = Number(country?.zone)
  if (!DHL_ZONES.includes(zone)) return null
  const billedWeightKg = billedWeight(totalWeightKg)
  const row = (zoneRates ?? []).find((r) => Math.abs(Number(r.weight_kg) - billedWeightKg) < 1e-9)
  const baseUsd = Number(row?.[`zone_${zone}_usd`])
  if (!row || !Number.isFinite(baseUsd) || baseUsd < 0) return null
  const rate = Number(exchangeRate)
  if (!(rate > 0)) return null
  const totalUsd = round2(baseUsd * (1 + fuelPct / 100) * (1 + igvPct / 100))
  const fuelUsd = round2(baseUsd * fuelPct / 100)
  return {
    exceedsMaxWeight: false,
    zone,
    totalWeightKg,
    billedWeightKg,
    baseUsd: round2(baseUsd),
    fuelPct,
    igvPct,
    fuelUsd,
    igvUsd: round2(totalUsd - round2(baseUsd) - fuelUsd),
    totalUsd,
    totalPen: round2(totalUsd * rate),
    exchangeRate: rate,
  }
}
