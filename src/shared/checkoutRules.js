// Modalidades de entrega y métodos de pago según ubicación (políticas §4–§5).
import { documentProblems } from './document.js'
import { LIMA_PROVINCES, findDistrict, provinceOfDistrict } from './limaCallao.js'

export { COUNTRIES, isAmericas, countryName } from './countries.js'

export const LOCATIONS = ['lima', 'provincias', 'extranjero']

export const LOCATION_LABELS = {
  lima: 'Lima y Callao',
  provincias: 'Provincias (Perú)',
  extranjero: 'Extranjero',
}

export const PICKUP_POINTS = [
  'Real Plaza Centro Cívico',
  'Metropolitano — Estación Naranjal',
  'Metropolitano — Estación Canaval y Moreyra',
  'Los Olivos / SMP — Av. Canta Callao con Av. Los Alisos',
  'Los Olivos / SMP — Av. Canta Callao con Av. Naranjal',
]

export const DELIVERY_OPTIONS = [
  {
    id: 'punto-lima',
    label: 'Entrega gratuita',
    locations: ['lima'],
    pickupPoints: PICKUP_POINTS,
    shippingNote: 'Gratis en punto de encuentro. Puedes pagar en efectivo al recibir.',
    messageNote: 'gratis',
  },
  {
    id: 'motorizado-indrive',
    label: 'Motorizado (InDrive)',
    locations: ['lima'],
    shippingNote: 'Te cotizamos el envío; lo pagas al recibir. El producto se paga antes del despacho.',
    messageNote: 'envío a cotizar, se paga al recibir',
  },
  {
    id: 'motorizado-propio',
    label: 'Motorizado propio',
    locations: ['lima'],
    shippingNote: 'Tú pides el motorizado al punto que te indiquemos y asumes el seguimiento y la recepción.',
    messageNote: 'lo gestiona el comprador',
  },
  {
    id: 'olva',
    label: 'Olva Courier',
    locations: ['lima', 'provincias'],
    shippingNote: 'A agencia o domicilio. Producto y envío (cotizado) se pagan antes del envío.',
    messageNote: 'envío a cotizar',
  },
  {
    id: 'shalom',
    label: 'Shalom',
    locations: ['lima', 'provincias'],
    shippingNote: 'Solo a agencia. El producto se paga antes; el envío se paga al recoger en destino.',
    messageNote: 'envío se paga en destino',
  },
  {
    id: 'dhl',
    label: 'DHL internacional',
    locations: ['extranjero'],
    shippingNote: 'Referencial $55–80 USD por paquete de 3–4 kg. Producto y envío se pagan antes del despacho.',
    messageNote: 'envío a cotizar, referencial $55–80 USD',
  },
]

/** Pago en línea con Izipay: se cobra en la web (comisión: IZIPAY_FEE_PCT en orderTotals.js) y el pedido se confirma solo. */
export const IZIPAY_PAYMENT_ID = 'izipay'

// Orden = orden en que se muestran. Los manuales (sin `online`) van agrupados bajo "O paga y coordina por WhatsApp".
// Mercado Pago (+7 %) ya no se ofrece: con tarjeta se cobra por Izipay.
export const PAYMENT_METHODS = [
  {
    id: IZIPAY_PAYMENT_ID,
    label: 'Pagar en línea con tarjeta (Izipay)',
    scope: 'all',
    online: true,
    note: 'Solo tarjeta. Pago seguro al instante: tus álbumes quedan separados mientras pagas.',
  },
  { id: 'yape-plin', label: 'Yape / Plin', scope: 'peru', note: 'Nos envías la captura por WhatsApp.' },
  { id: 'transferencia', label: 'Transferencia bancaria directa', scope: 'peru', note: 'BCP, BBVA, Interbank o Scotiabank.' },
  { id: 'efectivo', label: 'Efectivo contraentrega', scope: 'peru', note: 'Solo en el punto de encuentro gratuito.' },
  { id: 'paypal', label: 'PayPal', scope: 'extranjero', note: '$10 USD fijos + 8 % aprox. en América.' },
  // el id conserva "mg" (MoneyGram, retirado) porque así está guardado en los pedidos históricos
  { id: 'wu-mg', label: 'Western Union', scope: 'extranjero' },
]

export function deliveryOptionsFor(location) {
  return DELIVERY_OPTIONS.filter((d) => d.locations.includes(location))
}

export function paymentMethodsFor(location, deliveryId) {
  const scope = location === 'extranjero' ? 'extranjero' : 'peru'
  return PAYMENT_METHODS.filter((m) => {
    if (m.scope !== 'all' && m.scope !== scope) return false
    if (m.id === 'efectivo') return location === 'lima' && deliveryId === 'punto-lima'
    return true
  })
}

export const deliveryById = (id) => DELIVERY_OPTIONS.find((d) => d.id === id)
export const paymentById = (id) => PAYMENT_METHODS.find((m) => m.id === id)

export const isOnlinePayment = (paymentId) => paymentById(paymentId)?.online === true

// ───────────── Datos del comprador (los valida el navegador y otra vez la Edge Function) ─────────────
export const NAME_MAX = 60
export const CITY_MAX = 80
export const ADDRESS_MAX = 160
export const ADDRESS_NUMBER_MAX = 40
export const ADDRESS_UNIT_MAX = 60
export const REFERENCE_MAX = 120
export const AGENCY_MAX = 120
export const POSTAL_MAX = 10
export const DOC_MAX = 12
export const EMAIL_MAX = 254
export const PHONE_MIN_DIGITS = 6
export const PHONE_MAX = 20

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export const isValidEmail = (email) => {
  const v = String(email ?? '').trim()
  return v.length <= EMAIL_MAX && EMAIL_RE.test(v)
}

/** "+51 999 999 999" → "+51999999999"; solo dígitos y un + inicial. */
export const normalizePhone = (phone) => {
  const raw = String(phone ?? '').trim()
  return `${raw.startsWith('+') ? '+' : ''}${raw.replace(/\D/g, '')}`
}

export function isValidPhone(phone) {
  const v = normalizePhone(phone)
  const digits = v.replace(/\D/g, '').length
  return digits >= PHONE_MIN_DIGITS && v.length <= PHONE_MAX
}

/** DNI (8 dígitos) o Carnet de Extranjería (hasta 12 caracteres alfanuméricos). */
export const normalizeDocId = (doc) => String(doc ?? '').replace(/[\s.-]/g, '').toUpperCase().slice(0, DOC_MAX)
export const isValidDocId = (doc) => /^[A-Z0-9]{8,12}$/.test(normalizeDocId(doc))

/** ZIP / Postal Code: letras, números, espacio o guion (3 a 10). */
export const isValidPostalCode = (code) => /^[A-Za-z0-9][A-Za-z0-9 -]{1,8}[A-Za-z0-9]$/.test(String(code ?? '').trim())

/** Modalidad de entrega (Provincias, y Shalom también en Lima): recojo en agencia o entrega a domicilio. */
export const AGENCY_MODES = ['agencia', 'domicilio']

/** Modalidades que permite cada courier: Shalom solo deja en agencia; Olva, en agencia o a domicilio. */
export const agencyModesFor = (deliveryId) => (deliveryId === 'shalom' ? ['agencia'] : AGENCY_MODES)

/** Datos de envío por campo: largo máximo y si su texto se limpia a una línea. */
export const SHIPPING_FIELD_MAX = {
  province: 12,
  city: CITY_MAX,
  address: ADDRESS_MAX,
  addressNumber: ADDRESS_NUMBER_MAX,
  addressUnit: ADDRESS_UNIT_MAX,
  reference: REFERENCE_MAX,
  agency: AGENCY_MAX,
  postalCode: POSTAL_MAX,
  docId: DOC_MAX,
}

const LIMA_ADDRESS = ['province', 'city', 'address', 'addressNumber']
const LIMA_ADDRESS_OPTIONAL = ['addressUnit', 'reference']

/**
 * Qué datos de envío pide cada destino (claves del estado del checkout), en el orden del formulario.
 * - Lima y Callao: punto de encuentro y motorizado propio no piden dirección; InDrive y Olva sí (Olva además DNI),
 *   con provincia, distrito de la lista (en `city`), calle (en `address`) y número; interior y referencia opcionales.
 *   Shalom pide distrito, agencia y DNI / CE: la modalidad también se valida, para rechazar "a domicilio".
 * - Provincias: Departamento / Provincia / Distrito, modalidad, agencia o dirección, y DNI / CE. Shalom, solo agencia.
 * - Extranjero (DHL): ciudad / estado, dirección completa y código postal; referencia opcional.
 *   El documento del comprador va aparte (document.js): es de la persona, no de la dirección.
 */
export function shippingFieldsFor({ location, deliveryId, agencyMode } = {}) {
  if (location === 'extranjero') return { required: ['city', 'address', 'postalCode'], optional: ['reference'] }
  if (location === 'provincias') {
    const home = agencyMode === 'domicilio' && agencyModesFor(deliveryId).includes('domicilio')
    return { required: ['city', 'agencyMode', home ? 'address' : 'agency', 'docId'], optional: [] }
  }
  if (location === 'lima' && deliveryId === 'motorizado-indrive') return { required: LIMA_ADDRESS, optional: LIMA_ADDRESS_OPTIONAL }
  if (location === 'lima' && deliveryId === 'shalom') return { required: ['city', 'agencyMode', 'agency', 'docId'], optional: [] }
  if (location === 'lima' && deliveryId === 'olva') return { required: [...LIMA_ADDRESS, 'docId'], optional: LIMA_ADDRESS_OPTIONAL }
  return { required: [], optional: [] }
}

/** ¿La entrega pide provincia (Lima / Callao) y un distrito de la lista oficial? */
export const usesLimaDistrict = (state) => shippingFieldsFor(state).required.includes('province')

/** Direcciones y borradores anteriores solo traen el distrito escrito: si es oficial, se completa la provincia. */
export function withLimaDistrict(state) {
  if (!usesLimaDistrict(state)) return state
  const province = state.province || provinceOfDistrict(state.city)
  const city = findDistrict(province, state.city)
  return city ? { ...state, province, city } : state
}

const oneLine = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max)

/** Solo los datos de envío que aplican al destino, limpios (los que viajan al servidor, a WhatsApp y al pedido). */
export function shippingData(state) {
  const { required, optional } = shippingFieldsFor(state)
  const out = {}
  for (const key of [...required, ...optional]) {
    if (key === 'agencyMode') out.agencyMode = agencyModesFor(state.deliveryId).includes(state.agencyMode) ? state.agencyMode : ''
    else if (key === 'docId') out.docId = normalizeDocId(state.docId)
    else if (key === 'province') out.province = LIMA_PROVINCES.includes(state.province) ? state.province : ''
    else if (key === 'postalCode') out.postalCode = oneLine(state.postalCode, POSTAL_MAX).toUpperCase()
    else out[key] = oneLine(state[key], SHIPPING_FIELD_MAX[key])
  }
  // un distrito que no está en la lista se conserva tal cual (pedidos y direcciones antiguas); lo rechaza deliveryProblems
  if (out.province) out.city = findDistrict(out.province, out.city) ?? out.city
  return out
}

/** Clave i18n de lo que falta por cada dato de envío (el "ciudad" cambia de nombre según el destino). */
function missingShippingKey(key, location) {
  if (key === 'city') return location === 'lima' ? 'missing.district' : location === 'provincias' ? 'missing.region' : 'missing.city'
  return `missing.${key}`
}

function shippingFieldOk(key, state) {
  const value = state[key]
  if (key === 'province') return LIMA_PROVINCES.includes(value)
  if (key === 'city' && usesLimaDistrict(state)) return Boolean(findDistrict(state.province, value))
  if (key === 'docId') return isValidDocId(value)
  if (key === 'postalCode') return isValidPostalCode(value)
  if (key === 'agencyMode') return agencyModesFor(state.deliveryId).includes(value)
  return Boolean(String(value ?? '').trim())
}

/** Lo que falta de la entrega (modalidad, punto o país y datos del destino): checkout y libreta de direcciones. */
export function deliveryProblems(state) {
  const missing = []
  if (!state.deliveryId) missing.push('missing.delivery')
  if (state.deliveryId === 'punto-lima' && !state.pickupPoint) missing.push('missing.pickup')
  if (state.location === 'extranjero' && !state.country) missing.push('missing.country')
  for (const key of shippingFieldsFor(state).required) {
    if (!shippingFieldOk(key, state)) missing.push(missingShippingKey(key, state.location))
  }
  return missing
}

/**
 * Lo que falta para poder enviar o pagar, como claves de i18n ('missing.*'); vacío = listo.
 * El celular se pide siempre; el correo es obligatorio con Izipay y opcional por WhatsApp (si se escribe, válido).
 */
export function checkoutProblems(state) {
  const missing = deliveryProblems(state)
  if (state.location === 'extranjero') missing.push(...documentProblems(state))
  if (!state.paymentId) missing.push('missing.payment')
  if (!String(state.name ?? '').trim()) missing.push('missing.name')
  if (!isValidPhone(state.phone)) missing.push('missing.phone')
  const email = String(state.email ?? '').trim()
  if (isOnlinePayment(state.paymentId) ? !isValidEmail(email) : email && !isValidEmail(email)) missing.push('missing.email')
  if (!state.acceptedPolicies) missing.push('missing.policies')
  return missing
}
