// PRIVADO: recargos de DHL y margen de la tienda. Solo lo importan /admin (DhlAdmin, adminApi) y la Edge Function
// izipay-create-payment. No importarlo desde el carrito ni la tienda: el comprador solo recibe tarifas finales, de la
// RPC get_dhl_zone_rates(), que aplica esta misma fórmula en SQL.
// Los valores viven en public.dhl_settings (id = 1), legible solo por is_admin(). Si DHL cambia el combustible o el
// IGV, se editan en la base las columnas fuel_pct e igv_pct; margin_pct se edita en /admin → Envíos DHL.
import { DHL_ZONES } from './orderTotals.js'
import { parseKg, parsePercent } from './dhl.js'

export const DHL_MARGIN_MAX = 200

/** Porcentaje → factor en diezmilésimas exactas (12.5 → 11250), o null si no es válido. */
function factor(pct) {
  const n = Number(pct)
  return pct == null || pct === '' || !Number.isFinite(n) || n < 0 ? null : BigInt(10000 + Math.round(n * 100))
}

/**
 * Tarifas base (dhl_zone_rates) → tarifas finales en USD:
 * round2(base × (1 + fuel_pct/100) × (1 + igv_pct/100) × (1 + margin_pct/100)).
 * Con enteros exactos y un solo redondeo al final, para dar el mismo céntimo que round(numeric, 2) en la RPC.
 * Parámetros ausentes o inválidos → [] (sin tarifa), nunca un envío más barato.
 */
export function finalZoneRates(rows, params) {
  const factors = [params?.fuel_pct, params?.igv_pct, params?.margin_pct].map(factor)
  if (!Array.isArray(rows) || factors.includes(null)) return []
  const scale = BigInt(10000 ** 3)
  const final = (base) => {
    const n = factors.reduce((acc, f) => acc * f, BigInt(Math.round(Number(base) * 100)))
    return Number((n + scale / BigInt(2)) / scale) / 100
  }
  return rows.map((r) => ({
    weight_kg: r.weight_kg,
    ...Object.fromEntries(DHL_ZONES.map((z) => [`zone_${z}_usd`, final(r[`zone_${z}_usd`])])),
  }))
}

/** Formulario de parámetros globales (margen y peso por defecto). */
export function parseDhlParams(form) {
  const errors = []
  const value = {}
  const margin = parsePercent(form.margin_pct, DHL_MARGIN_MAX)
  if (margin.ok) value.margin_pct = margin.value
  else errors.push(`Margen adicional: ${margin.error}`)
  const kg = parseKg(form.dhl_default_item_weight_kg)
  if (kg.ok) value.dhl_default_item_weight_kg = kg.value
  else errors.push(`Peso por defecto: ${kg.error}`)
  return errors.length ? { ok: false, errors } : { ok: true, value }
}
