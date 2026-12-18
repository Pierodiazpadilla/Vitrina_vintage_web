// Datos de entrega de un pedido (orders.delivery_details) como filas con etiqueta: las usa la tarjeta de
// /admin/pedidos y el botón "Copiar envío". Solo salen los datos que existen (los pedidos antiguos traen menos).
import { deliveryById } from '../../shared/checkoutRules.js'
import { countryLabel, deliveryLabel } from '../../shared/labels.js'
import { OTHER_COUNTRY, formatKg } from '../../shared/dhl.js'

/** Claves con tratamiento propio; cualquier otra que aparezca se lista tal cual, para no ocultar datos. */
const KNOWN = [
  'location', 'agency_mode', 'dhl', 'pickup_point', 'country', 'city', 'agency', 'address', 'reference', 'postal_code', 'dni', 'weight_kg',
  'payment_fee', 'payment_fee_pct', // van en el pie de montos, no en la entrega
]
const CITY_LABEL = { lima: 'admin.orders.district', provincias: 'admin.orders.region' }

const text = (v) => (['string', 'number'].includes(typeof v) ? String(v).trim() : '')

/** "Olva Courier — Domicilio", "Shalom — Agencia", "DHL internacional", "Entrega gratuita". */
export function deliveryTitle(t, order) {
  const delivery = deliveryById(order.delivery_method)
  const mode = text(order.delivery_details?.agency_mode)
  return [delivery ? deliveryLabel(t, delivery) : order.delivery_method, mode && t(`admin.orders.mode.${mode}`, null, mode)]
    .filter(Boolean).join(' — ')
}

function countryText(t, d) {
  const code = text(d.country)
  if (code === OTHER_COUNTRY) return t('dhl.otherCountry')
  const name = countryLabel(t, code)
  return name === code ? text(d.dhl?.name_es) || code : name
}

/** @returns {Array<{ key: string, label: string, value: string, mono?: boolean }>} */
export function deliveryRows(t, order) {
  const d = order.delivery_details ?? {}
  const kg = Number(d.weight_kg ?? d.dhl?.total_weight_kg)
  return [
    { key: 'pickup_point', label: t('admin.orders.pickup'), value: text(d.pickup_point) },
    { key: 'country', label: t('admin.orders.country'), value: countryText(t, d) },
    { key: 'city', label: t(CITY_LABEL[d.location] ?? 'admin.orders.city'), value: text(d.city) },
    { key: 'agency', label: t('admin.orders.agency'), value: text(d.agency) },
    { key: 'address', label: t('admin.orders.address'), value: text(d.address) },
    { key: 'reference', label: t('admin.orders.reference'), value: text(d.reference) },
    { key: 'postal_code', label: t('admin.orders.postalCode'), value: text(d.postal_code), mono: true },
    { key: 'dni', label: t('admin.orders.docId'), value: text(d.dni), mono: true },
    ...Object.keys(d).filter((key) => !KNOWN.includes(key)).map((key) => ({ key, label: key, value: text(d[key]) })),
    { key: 'weight_kg', label: t('admin.orders.weight'), value: kg > 0 ? formatKg(kg) : '', mono: true },
  ].filter((r) => r.value)
}

/** Solo hay algo que copiar para el courier si el pedido trae dirección o agencia. */
export const hasShippingAddress = (order) => Boolean(text(order.delivery_details?.address) || text(order.delivery_details?.agency))

/** Destinatario + dirección en líneas "Etiqueta: valor", listo para pegar en DHL, Olva o Shalom. */
export function shippingBlock(t, order) {
  return [
    [t('admin.orders.recipient'), text(order.customer_name)],
    [t('wa.phone'), text(order.customer_phone)],
    [t('wa.email'), text(order.customer_email)],
    [t('admin.orders.delivery'), deliveryTitle(t, order)],
    ...deliveryRows(t, order).map((r) => [r.label, r.value]),
  ].filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`).join('\n')
}
