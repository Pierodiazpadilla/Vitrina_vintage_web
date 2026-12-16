// Envíos DHL Emprende: países con su zona (public.dhl_shipping_rates), tarifas por peso y zona en USD
// (public.dhl_zone_rates) y parámetros Fuel / IGV / peso por defecto (store_settings).
// El cálculo vive en orderTotals.js (calculateDhlShipping); aquí se normalizan los datos y se arma el envío.
import { round2 } from './pricing.js'
import { normalizeText } from './text.js'
import { DHL_MAX_KG, DHL_MIN_KG, DHL_ZONES, calculateDhlShipping, dhlItems } from './orderTotals.js'

/** Destino sin tarifa publicada: el envío se cotiza por WhatsApp. */
export const OTHER_COUNTRY = 'OTRO'
const USD_MAX = 99999999.99

/** Los 50 tramos oficiales: 0.5, 1.0, … 25.0 kg. */
export const DHL_WEIGHT_STEPS = Array.from({ length: (DHL_MAX_KG - DHL_MIN_KG) * 2 + 1 }, (_, i) => DHL_MIN_KG + i / 2)

/** Nombre en el idioma activo; si falta la traducción, el español. */
export const rateName = (rate, lang = 'es') => (lang === 'en' && rate?.country_name_en) || rate?.country_name_es || ''

const zoneOf = (v) => {
  const n = Number(v)
  return DHL_ZONES.includes(n) ? n : null
}

/** Filas de dhl_shipping_rates → destinos utilizables (activos y con zona 1–4), por nombre. */
export function normalizeRates(rows) {
  if (!Array.isArray(rows)) return []
  return rows
    .filter((r) => r && r.is_active !== false && r.country_code && r.country_name_es && zoneOf(r.zone))
    .map((r) => ({ ...r, zone: zoneOf(r.zone) }))
    .sort((a, b) => a.country_name_es.localeCompare(b.country_name_es, 'es'))
}

/** Filas de dhl_zone_rates (numeric llega como texto) → tramos válidos ordenados por peso. */
export function normalizeZoneRates(rows) {
  if (!Array.isArray(rows)) return []
  return rows
    .map((r) => ({
      weight_kg: Number(r?.weight_kg),
      zone_1_usd: Number(r?.zone_1_usd),
      zone_2_usd: Number(r?.zone_2_usd),
      zone_3_usd: Number(r?.zone_3_usd),
      zone_4_usd: Number(r?.zone_4_usd),
    }))
    .filter((r) => r.weight_kg >= DHL_MIN_KG && r.weight_kg <= DHL_MAX_KG &&
      DHL_ZONES.every((z) => Number.isFinite(r[`zone_${z}_usd`]) && r[`zone_${z}_usd`] >= 0))
    .sort((a, b) => a.weight_kg - b.weight_kg)
}

/** Opciones del selector de país: los destinos activos y "Otro país" (a cotizar) al final. */
export function dhlCountryOptions(rates, lang = 'es') {
  const list = rates
    .map((r) => ({ code: r.country_code, name: rateName(r, lang), zone: r.zone }))
    .sort((a, b) => a.name.localeCompare(b.name, lang))
  return [...list, { code: OTHER_COUNTRY, name: null, zone: null }]
}

/** Destino DHL elegido, o null si no es DHL, falta el país o es "Otro país". */
export function dhlDestination(rates, { location, deliveryId, country }) {
  if (location !== 'extranjero' || deliveryId !== 'dhl' || !country) return null
  return rates.find((x) => x.country_code === country) ?? null
}

/**
 * Envío DHL del pedido (mismo objeto en carrito, WhatsApp, orden y Edge Function):
 *   null → no es DHL, o el destino/tramo no tiene tarifa (se cotiza)
 *   { exceedsMaxWeight: true, totalWeightKg, pricePen: null, … } → más de 25 kg (carga pesada, por WhatsApp)
 *   { code, name_es, name_en, zone, totalWeightKg, billedWeightKg, baseUsd, fuelUsd, igvUsd, totalUsd, pricePen, … }
 */
export function dhlQuote({ rates, zoneRates, settings, exchangeRate, lines, location, deliveryId, country }) {
  if (location !== 'extranjero' || deliveryId !== 'dhl') return null
  const dest = dhlDestination(rates, { location, deliveryId, country })
  const calc = calculateDhlShipping({ items: dhlItems(lines), country: dest, zoneRates, settings, exchangeRate })
  if (!calc) return null
  const place = dest
    ? { code: dest.country_code, name_es: dest.country_name_es, name_en: dest.country_name_en, zone: dest.zone }
    : { code: country || null, name_es: null, name_en: null, zone: null }
  if (calc.exceedsMaxWeight) return { ...place, exceedsMaxWeight: true, totalWeightKg: calc.totalWeightKg, pricePen: null }
  return { ...place, ...calc, pricePen: calc.totalPen }
}

/** "0.70 kg → tramo 1.0 kg". */
export const formatKg = (kg, digits = 2) => `${Number(kg).toFixed(digits)} kg`

/** "49.63" o "49,63" → dólares con 2 decimales. */
export function parseUsd(input) {
  const raw = String(input ?? '').trim().replace(',', '.')
  if (!/^\d+(\.\d+)?$/.test(raw)) return { ok: false, error: 'Escribe un monto válido en dólares, por ejemplo 49.63.' }
  const value = round2(Number(raw))
  return value > USD_MAX ? { ok: false, error: 'El monto es demasiado alto.' } : { ok: true, value }
}

/** "43" o "43,5" → porcentaje (0 a `max`). */
export function parsePercent(input, max = 100) {
  const raw = String(input ?? '').trim().replace(',', '.')
  if (!/^\d+(\.\d+)?$/.test(raw)) return { ok: false, error: 'Escribe un porcentaje válido, por ejemplo 18.' }
  const value = round2(Number(raw))
  return value > max ? { ok: false, error: `El porcentaje no puede pasar de ${max}.` } : { ok: true, value }
}

/** "0.35" → kilos (más de 0 y hasta 25), 3 decimales. */
export function parseKg(input) {
  const raw = String(input ?? '').trim().replace(',', '.')
  const value = /^\d+(\.\d+)?$/.test(raw) ? Math.round(Number(raw) * 1000) / 1000 : NaN
  if (!(value > 0) || value > DHL_MAX_KG) return { ok: false, error: `Escribe un peso entre 0.001 y ${DHL_MAX_KG} kg.` }
  return { ok: true, value }
}

/** Formulario de parámetros globales (Fuel %, IGV %, peso por defecto). */
export function parseDhlParams(form) {
  const errors = []
  const value = {}
  const fuel = parsePercent(form.dhl_fuel_surcharge_pct, 300)
  if (fuel.ok) value.dhl_fuel_surcharge_pct = fuel.value
  else errors.push(`Fuel: ${fuel.error}`)
  const igv = parsePercent(form.dhl_igv_pct, 100)
  if (igv.ok) value.dhl_igv_pct = igv.value
  else errors.push(`IGV: ${igv.error}`)
  const kg = parseKg(form.dhl_default_item_weight_kg)
  if (kg.ok) value.dhl_default_item_weight_kg = kg.value
  else errors.push(`Peso por defecto: ${kg.error}`)
  return errors.length ? { ok: false, errors } : { ok: true, value }
}

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()

/** Valida el formulario de un destino nuevo (mismos límites que la tabla). */
export function parseDhlForm(form) {
  const value = {
    country_code: clean(form.country_code).toUpperCase(),
    country_name_es: clean(form.country_name_es),
    country_name_en: clean(form.country_name_en),
    zone: zoneOf(form.zone),
  }
  const errors = []
  if (!/^[A-Z0-9_-]{2,12}$/.test(value.country_code)) errors.push('El código debe tener de 2 a 12 letras o números, por ejemplo PT.')
  else if (value.country_code === OTHER_COUNTRY) errors.push('El código OTRO está reservado para "Otro país".')
  for (const [k, label] of [['country_name_es', 'español'], ['country_name_en', 'inglés']]) {
    if (!value[k] || value[k].length > 80) errors.push(`Escribe el nombre en ${label} (máximo 80 letras).`)
  }
  if (!value.zone) errors.push('Elige la zona DHL (1 a 4).')
  return errors.length ? { ok: false, errors } : { ok: true, value }
}

/** Busca por código o nombre (ES/EN) sin importar tildes, y filtra por zona ('all' o 1–4). */
export function filterRates(rows, query, zone = 'all') {
  const q = normalizeText(query)
  return rows.filter((r) => {
    if (zone !== 'all' && Number(r.zone) !== Number(zone)) return false
    return !q || normalizeText([r.country_code, r.country_name_es, r.country_name_en].filter(Boolean).join(' ')).includes(q)
  })
}
