// Datos de entrega de un pedido (orders.delivery_details) como filas con etiqueta: las usa la tarjeta de
// /admin/pedidos y el botón "Copiar envío". Solo salen los datos que existen (los pedidos antiguos traen menos).
import { deliveryById } from '../../shared/checkoutRules.js'
import { countryLabel, deliveryLabel, documentLabel } from '../../shared/labels.js'
import { OTHER_COUNTRY, formatKg } from '../../shared/dhl.js'
import { formatPen } from '../../shared/currency.js'

/** Claves con tratamiento propio; cualquier otra que aparezca se lista tal cual, para no ocultar datos. */
const KNOWN = [
  'location', 'agency_mode', 'dhl', 'pickup_point', 'country', 'province', 'city', 'district', 'agency', 'address', 'address_number',
  'address_unit', 'reference', 'postal_code', 'dni', 'document_type', 'document_type_other', 'document_number', 'weight_kg',
  'payment_fee', 'payment_fee_pct', 'courtesies_extra_pen', // van en el pie de montos, no en la entrega
  'courtesies',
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

/**
 * Cortesías validadas por el servidor (delivery_details.courtesies) en una línea: qué va GRATIS y qué es adicional
 * pagado. Pedidos antiguos (sin cortesías) → ''.
 */
export function courtesiesText(t, details) {
  const list = Array.isArray(details?.courtesies) ? details.courtesies : []
  return list.map((c) => {
    const parts = []
    if (Number(c?.free_qty) > 0) parts.push(t('cart.courtesy.freeQty', { n: Number(c.free_qty) }))
    if (Number(c?.paid_qty) > 0) parts.push(t('cart.courtesy.extraQty', { n: Number(c.paid_qty), amount: formatPen(c.unit_extra_pen) }))
    return parts.length ? `${text(c?.title) || '—'}: ${parts.join(' + ')}` : ''
  }).filter(Boolean).join('; ')
}

/** @returns {Array<{ key: string, label: string, value: string, mono?: boolean }>} */
export function deliveryRows(t, order) {
  const d = order.delivery_details ?? {}
  const kg = Number(d.weight_kg ?? d.dhl?.total_weight_kg)
  return [
    { key: 'pickup_point', label: t('admin.orders.pickup'), value: text(d.pickup_point) },
    { key: 'country', label: t('admin.orders.country'), value: countryText(t, d) },
    { key: 'province', label: t('admin.orders.province'), value: text(d.province) },
    { key: 'city', label: t(CITY_LABEL[d.location] ?? 'admin.orders.city'), value: text(d.city) },
    { key: 'district', label: t('admin.orders.district'), value: text(d.district) },
    { key: 'agency', label: t('admin.orders.agency'), value: text(d.agency) },
    // pedidos anteriores: toda la dirección en un solo texto
    { key: 'address', label: t(text(d.address_number) ? 'admin.orders.street' : 'admin.orders.address'), value: text(d.address) },
    { key: 'address_number', label: t('admin.orders.addressNumber'), value: text(d.address_number) },
    { key: 'address_unit', label: t('admin.orders.addressUnit'), value: text(d.address_unit) },
    { key: 'reference', label: t('admin.orders.reference'), value: text(d.reference) },
    { key: 'postal_code', label: t('admin.orders.postalCode'), value: text(d.postal_code), mono: true },
    { key: 'dni', label: t('admin.orders.docId'), value: text(d.dni), mono: true },
    { key: 'document_type', label: t('admin.orders.documentType'), value: documentLabel(t, text(d.document_type), text(d.document_type_other)) },
    { key: 'document_number', label: t('admin.orders.documentNumber'), value: text(d.document_number), mono: true },
    ...Object.keys(d).filter((key) => !KNOWN.includes(key)).map((key) => ({ key, label: key, value: text(d[key]) })),
    { key: 'weight_kg', label: t('admin.orders.weight'), value: kg > 0 ? formatKg(kg) : '', mono: true },
    { key: 'courtesies', label: t('admin.orders.courtesies'), value: courtesiesText(t, d) },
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
