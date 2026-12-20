// Libreta de direcciones (public.customer_addresses) ↔ estado del checkout. Las reglas de cada destino
// (qué courier, qué datos) son las de checkoutRules.js: aquí solo se traducen nombres de campos.
import { CITY_MAX, PICKUP_POINTS, shippingData, withLimaDistrict } from './checkoutRules.js'

export const ADDRESS_LABEL_MAX = 60

/** Campos de entrega del checkout que llena una dirección guardada. */
export const DELIVERY_KEYS = [
  'location', 'country', 'deliveryId', 'pickupPoint', 'agencyMode', 'province', 'city', 'address', 'addressNumber', 'addressUnit', 'reference', 'postalCode', 'docId', 'agency',
]

const DESTINATION = { lima: 'lima', provincias: 'provincia', extranjero: 'extranjero' }
const LOCATION = { lima: 'lima', provincia: 'provincias', extranjero: 'extranjero' }

const text = (v) => String(v ?? '').trim()
const orNull = (v) => text(v) || null

/** "Arequipa / Arequipa / Cayma" → sus tres partes. Con menos partes, la última siempre es el distrito. */
export function splitRegion(region) {
  const parts = text(region).split(/\s*[/,]\s*/).filter(Boolean)
  if (parts.length <= 1) return { department: null, province: null, district: parts[0] ?? null }
  if (parts.length === 2) return { department: parts[0], province: null, district: parts[1] }
  return { department: parts[0], province: parts[1], district: parts.slice(2).join(', ') }
}

export const joinRegion = (row) => [row.department, row.province, row.district].map(text).filter(Boolean).join(' / ').slice(0, CITY_MAX)

/** Estado del checkout → columnas de la dirección (solo los datos que pide ese destino; el resto, null). */
export function checkoutToAddress(state) {
  const data = shippingData(state)
  const region = state.location === 'provincias'
    ? splitRegion(data.city)
    : { department: null, province: orNull(data.province), district: state.location === 'lima' ? orNull(data.city) : null }
  return {
    destination: DESTINATION[state.location] ?? 'lima',
    courier: orNull(state.deliveryId),
    delivery_mode: orNull(data.agencyMode),
    meeting_point: state.deliveryId === 'punto-lima' ? orNull(state.pickupPoint) : null,
    ...region,
    agency: orNull(data.agency),
    address: orNull(data.address),
    address_number: orNull(data.addressNumber),
    address_unit: orNull(data.addressUnit),
    reference: orNull(data.reference),
    postal_code: orNull(data.postalCode),
    country_code: state.location === 'extranjero' ? orNull(state.country) : null,
    city: state.location === 'extranjero' ? orNull(data.city) : null,
    dni: orNull(data.docId),
  }
}

/** Dirección guardada → campos del checkout. Un punto de encuentro que ya no existe se vuelve a pedir. */
export function addressToCheckout(row) {
  const location = LOCATION[row.destination] ?? 'lima'
  return withLimaDistrict({
    location,
    country: text(row.country_code),
    deliveryId: text(row.courier),
    pickupPoint: PICKUP_POINTS.includes(row.meeting_point) ? row.meeting_point : '',
    agencyMode: row.delivery_mode === 'domicilio' ? 'domicilio' : 'agencia',
    province: location === 'lima' ? text(row.province) : '',
    city: location === 'lima' ? text(row.district) : location === 'provincias' ? joinRegion(row) : text(row.city),
    address: text(row.address),
    addressNumber: text(row.address_number),
    addressUnit: text(row.address_unit),
    reference: text(row.reference),
    postalCode: text(row.postal_code),
    docId: text(row.dni),
    agency: text(row.agency),
  })
}

/** ¿Es la misma entrega? (ignora nombre, fechas y mayúsculas). */
export function sameDelivery(state, row) {
  const mine = checkoutToAddress(state)
  const saved = checkoutToAddress(addressToCheckout(row))
  return Object.keys(mine).every((k) => text(mine[k]).toLowerCase() === text(saved[k]).toLowerCase())
}

/** Nombre sugerido si el cliente no escribe uno: agencia, punto de encuentro, distrito o ciudad. */
export function suggestLabel(state, fallback) {
  const row = checkoutToAddress(state)
  return text(row.agency || row.meeting_point || row.district || row.city || fallback).slice(0, ADDRESS_LABEL_MAX)
}
