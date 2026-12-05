// Tarifario de envíos DHL (public.dhl_shipping_rates). Precios siempre en soles; se convierten solo al mostrarlos.
import { round2 } from './pricing.js'
import { normalizeText } from './text.js'

/** Destino sin tarifa publicada: el envío se cotiza por WhatsApp. */
export const OTHER_COUNTRY = 'OTRO'
const PRICE_MAX = 99999999.99

const price = (v) => (v == null || v === '' ? NaN : Number(v))

/** Nombre en el idioma activo; si falta la traducción, el español. */
export const rateName = (rate, lang = 'es') => (lang === 'en' && rate?.country_name_en) || rate?.country_name_es || ''

/** Filas de la base → tarifas utilizables (activas y con precio válido). */
export function normalizeRates(rows) {
  if (!Array.isArray(rows)) return []
  return rows
    .filter((r) => r && r.is_active !== false && r.country_code && r.country_name_es && price(r.price_pen) >= 0)
    .map((r) => ({ ...r, price_pen: round2(price(r.price_pen)) }))
    .sort((a, b) => a.country_name_es.localeCompare(b.country_name_es, 'es'))
}

/** Opciones del selector de país: los destinos activos y "Otro país" (a cotizar) al final. */
export function dhlCountryOptions(rates, lang = 'es') {
  const list = rates
    .map((r) => ({ code: r.country_code, name: rateName(r, lang), pricePen: r.price_pen }))
    .sort((a, b) => a.name.localeCompare(b.name, lang))
  return [...list, { code: OTHER_COUNTRY, name: null, pricePen: null }]
}

/** Envío que se suma al pedido, o null si no es DHL o el país no tiene tarifa. */
export function dhlShipping(rates, { location, deliveryId, country }) {
  if (location !== 'extranjero' || deliveryId !== 'dhl' || !country) return null
  const r = rates.find((x) => x.country_code === country)
  return r ? { code: r.country_code, name_es: r.country_name_es, name_en: r.country_name_en, pricePen: r.price_pen } : null
}

/** "240" o "240,50" → soles con 2 decimales. */
export function parsePrice(input) {
  const raw = String(input ?? '').trim().replace(',', '.')
  if (!/^\d+(\.\d+)?$/.test(raw)) return { ok: false, error: 'Escribe un precio válido en soles, por ejemplo 240 o 240.50.' }
  const value = round2(Number(raw))
  return value > PRICE_MAX ? { ok: false, error: 'El precio es demasiado alto.' } : { ok: true, value }
}

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()

/** Valida el formulario de un destino nuevo (mismos límites que la tabla). */
export function parseDhlForm(form) {
  const value = {
    country_code: clean(form.country_code).toUpperCase(),
    country_name_es: clean(form.country_name_es),
    country_name_en: clean(form.country_name_en),
    zone: clean(form.zone) || null,
  }
  const errors = []
  if (!/^[A-Z0-9_-]{2,12}$/.test(value.country_code)) errors.push('El código debe tener de 2 a 12 letras o números, por ejemplo PT.')
  else if (value.country_code === OTHER_COUNTRY) errors.push('El código OTRO está reservado para "Otro país".')
  for (const [k, label] of [['country_name_es', 'español'], ['country_name_en', 'inglés']]) {
    if (!value[k] || value[k].length > 80) errors.push(`Escribe el nombre en ${label} (máximo 80 letras).`)
  }
  if (value.zone && value.zone.length > 60) errors.push('La zona admite hasta 60 letras.')
  const p = parsePrice(form.price_pen)
  if (p.ok) value.price_pen = p.value
  else errors.push(p.error)
  return errors.length ? { ok: false, errors } : { ok: true, value }
}

/** Busca por código, nombre (ES/EN) o zona, sin importar tildes. */
export function filterRates(rows, query) {
  const q = normalizeText(query)
  if (!q) return rows
  return rows.filter((r) => normalizeText([r.country_code, r.country_name_es, r.country_name_en, r.zone].filter(Boolean).join(' ')).includes(q))
}
