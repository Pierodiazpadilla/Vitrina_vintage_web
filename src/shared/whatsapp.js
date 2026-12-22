// Mensajes y enlaces de WhatsApp. Solo texto: sin enlaces ni emojis, con negritas de WhatsApp.
// `locale` = { lang: 'es'|'en', currency: 'PEN'|'USD', rate } (por defecto español y soles).
import { unitPrice, lineTotal, subtotal, surchargeFor, isPriceOnRequest, maxQty, round2 } from './pricing.js'
import { deliveryById, paymentById } from './checkoutRules.js'
import { formatMoney, formatPen, formatTotal } from './currency.js'
import { localized, translator } from './i18n/index.js'
import { countryLabel, deliveryLabel, deliveryMessageNote, documentLabel, paymentLabel, surchargeNote } from './labels.js'
import { normalizeCode } from './coupons.js'
import { couponDiscount } from './orderTotals.js'
import { WHATSAPP_NUMBER, YAPE_DISPLAY } from './contact.js'
import { courtesyText } from './courtesies.js'

/** Límite práctico para que el enlace wa.me abra con el texto completo. */
export const MAX_MESSAGE = 1800

/** Plazo de reclamos que se repite en el mensaje (políticas §2). */
export const CLAIM_DAYS = 5

const BRAND = '*Vitrina Vintage*'
const NL = '\n'

/** Traductor, formato de dinero y textos de producto para un locale. */
function context(locale = {}) {
  const lang = locale.lang ?? 'es'
  const opts = { currency: locale.currency ?? 'PEN', rate: locale.rate }
  return {
    lang,
    opts,
    t: translator(lang),
    money: (n) => formatMoney(n, opts),
    title: (p) => localized(p, 'title', lang),
  }
}

/** Consulta general (botón flotante, navbar, footer). */
export const generalMessage = (lang = 'es') => translator(lang)('wa.general', { brand: BRAND })
export const GENERAL_MESSAGE = generalMessage('es')

/** Siempre al WhatsApp de atención: no acepta otro número a propósito (el de Yape solo recibe pagos). */
export function waLink(text) {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`
}

function describe(c, product, variant) {
  return `[${product.code}] ${c.title(product)}${variant ? ` (${variant})` : ''}`
}

function discountTag(product) {
  return Number(product.discount_percent) > 0 ? ` (-${Number(product.discount_percent)}%)` : ''
}

function fullLine(c, { product, variant, qty }) {
  return `- ${describe(c, product, variant)} (x${qty})${discountTag(product)} — ${c.money(lineTotal({ product, variant, qty }))}`
}

function compactLine(c, { product, variant, qty }) {
  return `- [${product.code}]${variant ? ` (${variant})` : ''} (x${qty}) — ${c.money(lineTotal({ product, variant, qty }))}`
}

/** Texto del admin en una línea, sin enlaces ni marcas de formato de WhatsApp. */
const plainText = (s) => String(s ?? '').replace(/(https?:\/\/|www\.)\S+/gi, '').replace(/\p{Extended_Pictographic}|[*_~`]/gu, '').replace(/\s+/g, ' ').trim()

/** País del envío DHL ({ name_es, name_en }) en el idioma pedido. */
export const shippingCountry = (shipping, lang = 'es') => plainText((lang === 'en' && shipping?.name_en) || shipping?.name_es)

/** Envío DHL con monto (los de carga pesada, sobre 25 kg, no tienen y se coordinan). */
const pricedShipping = (shipping) => shipping != null && shipping.pricePen != null && !shipping.exceedsMaxWeight

/** "0.70 kg → tramo 1.0 kg". */
export const dhlWeightText = (t, shipping) => t('wa.dhlWeight', {
  weight: `${Number(shipping.totalWeightKg).toFixed(2)} kg`,
  billed: `${Number(shipping.billedWeightKg).toFixed(1)} kg`,
})

function deliveryText(c, order) {
  const delivery = deliveryById(order.deliveryId)
  if (!delivery) return c.t('wa.toCoordinate')
  const label = deliveryLabel(c.t, delivery)
  const note = pricedShipping(order.shipping)
    ? c.t('wa.shippingIncluded')
    : order.shipping?.exceedsMaxWeight
      ? c.t('wa.dhlHeavy', { weight: `${Number(order.shipping.totalWeightKg).toFixed(2)} kg` })
      : deliveryMessageNote(c.t, delivery)
  if (delivery.id === 'punto-lima') {
    return `${label} — ${order.pickupPoint || c.t('wa.pointToCoordinate')} (${note})`
  }
  if (delivery.id === 'motorizado-propio') return `${label} (${note})`
  const withMode = order.location === 'provincias' || delivery.id === 'shalom'
  const mode = withMode && order.agencyMode ? ` · ${c.t(`checkout.mode.${order.agencyMode}`)}` : ''
  const place = order.location === 'extranjero'
    ? [order.city, order.shipping?.name_es ? shippingCountry(order.shipping, c.lang) : countryLabel(c.t, order.country)].filter(Boolean).join(', ')
    : [order.city, order.province].filter(Boolean).join(', ')
  return `${label}${mode} — ${plainText(place) || c.t('wa.toIndicate')} (${note})`
}

/** Datos para el courier que escribió el comprador (dirección, agencia, código postal), uno por línea. */
function shippingLines(c, order) {
  const lines = []
  const add = (key, value) => { const v = plainText(value); if (v) lines.push(`*${c.t(key)}:* ${v}`) }
  add('wa.agency', order.agency)
  add(order.addressNumber ? 'wa.street' : 'wa.address', order.address)
  add('wa.addressNumber', order.addressNumber)
  add('wa.addressUnit', order.addressUnit)
  add('wa.reference', order.reference)
  add('wa.postalCode', order.postalCode)
  return lines
}

/** Nombre, documento y contacto del comprador. */
function clientLines(c, order) {
  const lines = [`*${c.t('wa.client')}:* ${plainText(order.name)}`]
  // correo y teléfono tal cual (un "_" del correo es parte de la dirección), solo en una línea
  const add = (key, value) => { const v = String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, 254); if (v) lines.push(`*${c.t(key)}:* ${v}`) }
  add('wa.docId', order.docId)
  if (order.documentNumber) {
    add('wa.document', `${plainText(documentLabel(c.t, order.documentType, order.documentTypeOther))} ${order.documentNumber}`)
  }
  add('wa.phone', order.phone)
  add('wa.email', order.email)
  return lines
}

export { couponDiscount }

/** Cortesías elegidas (courtesyQuote validado): qué va GRATIS y qué es adicional pagado. */
function courtesyLines(c, order) {
  const q = order.courtesy
  if (!q?.ok || !q.lines?.length) return []
  const out = ['', `*${c.t('wa.courtesies')}:*`]
  for (const l of q.lines) {
    const title = plainText(courtesyText(l, 'title', c.lang))
    if (l.freeQty > 0) out.push(`- ${title} (x${l.freeQty}) — ${c.t('wa.courtesyFree')}`)
    if (l.paidQty > 0) out.push(`- ${title} (x${l.paidQty}) — ${c.t('wa.courtesyPaid', { amount: c.money(l.unitExtraPen) })} = ${c.money(l.extraPen)}`)
  }
  return out
}

/**
 * Subtotal y comisión solo cuando hay recargo (PayPal) o cupón; si no, directo el total.
 * El cupón se descuenta del subtotal antes de calcular el recargo de la pasarela.
 */
function amountLines(c, order, sub) {
  const method = paymentById(order.paymentId)
  const label = method ? paymentLabel(c.t, method) : c.t('wa.toCoordinate')
  const discount = couponDiscount(order.coupon, sub)
  const priced = pricedShipping(order.shipping)
  const shipping = priced ? round2(Number(order.shipping.pricePen) || 0) : 0
  const courtesyExtra = order.courtesy?.ok ? round2(Number(order.courtesy.extraTotalPen) || 0) : 0
  // la pasarela cobra sobre todo el depósito: productos menos cupón más cortesías adicionales y envío DHL
  const base = round2(sub - discount + courtesyExtra + shipping)
  const s = surchargeFor(order.paymentId, base, order.country)
  const total = round2(base + s.amount)
  const bold = (key) => `*${c.t(key)}:*`
  const lines = []
  if (priced || discount > 0 || courtesyExtra > 0 || s.percent > 0 || s.fixedUsd > 0) lines.push(`${bold('wa.subtotal')} ${c.money(sub)}`)
  if (discount > 0) {
    // en dólares se deja el descuento en soles como referencia, igual que el total
    const ref = c.opts.currency === 'USD' ? ` (-${formatPen(discount)})` : ''
    lines.push(`${bold('wa.coupon')} ${normalizeCode(order.coupon.code)} — -${c.money(discount)}${ref}`)
  }
  if (courtesyExtra > 0) lines.push(`${bold('wa.courtesyExtra')} ${c.money(courtesyExtra)}`)
  if (priced) {
    lines.push(`${bold('wa.dhl')} ${shippingCountry(order.shipping, c.lang)} — ${c.money(shipping)} (${dhlWeightText(c.t, order.shipping)})`)
  }
  if (s.percent > 0 || s.fixedUsd > 0) {
    const parts = []
    if (s.percent > 0) parts.push(`${c.money(s.amount)} (${label} +${s.percent}%)`)
    if (s.fixedUsd > 0) parts.push(c.t('wa.fixedUsd', { amount: `$${s.fixedUsd} USD`, method: label }))
    lines.push(`${bold('wa.surcharge')} ${parts.join(' + ')}`)
  }
  // En dólares se deja el equivalente en soles para que la tienda lo confirme con sus precios.
  const penRef = c.opts.currency === 'USD' ? ` (${formatPen(total)})` : ''
  lines.push(`${bold('wa.total')} ${formatTotal(total, s.fixedUsd, c.opts)}${penRef}`)
  const note = surchargeNote(c.t, order.paymentId, s)
  // Yape / Plin: el mensaje dice a qué número se paga (no es el del chat)
  const payment = order.paymentId === 'yape-plin' ? c.t('wa.yape', { phone: YAPE_DISPLAY }) : label
  lines.push(`${bold('wa.payment')} ${payment}${note ? ` (${note.replace(/\.$/, '')})` : ''}`)
  return lines
}

/**
 * @param {{ lines: {product, variant, qty}[], location, country?, deliveryId, pickupPoint?,
 *           paymentId, name, phone?, email?, province?, city?, address?, addressNumber?, addressUnit?, reference?, postalCode?, docId?, agencyMode?,
 *           agency?, documentType?, documentTypeOther?, documentNumber?, acceptedPolicies: boolean, coupon?: { code, discountPen },
 *           shipping?: { name_es, name_en, pricePen } | null, courtesy?: ReturnType<typeof courtesyQuote> }} order
 * @param {{ lang?: string, currency?: string, rate?: number }} [locale]
 */
export function buildOrderMessage(order, locale) {
  if (order.acceptedPolicies !== true) {
    throw new Error('El cliente debe aceptar las políticas antes de enviar el pedido')
  }
  const c = context(locale)
  // Última barrera antes del dinero: sin vendidos/ocultos/agotados, sin versiones inexistentes,
  // y cantidad topada al stock disponible.
  const items = order.lines
    .filter((l) => !isPriceOnRequest(l.product) && l.qty > 0 && maxQty(l.product) > 0)
    .filter((l) => unitPrice(l.product, l.variant ?? null) != null)
    .map((l) => ({ ...l, qty: Math.min(l.qty, maxQty(l.product)) }))
  const sub = subtotal(items)
  const hasPreorder = items.some((l) => l.product.is_preorder)

  const head = [c.t('wa.orderIntro', { brand: BRAND }), '', `*${c.t('wa.products')}:*`]
  const tail = [
    ...courtesyLines(c, order),
    '',
    ...amountLines(c, order, sub),
    `*${c.t('wa.delivery')}:* ${deliveryText(c, order)}`,
    ...shippingLines(c, order),
    ...clientLines(c, order),
    '',
    ...(hasPreorder ? [c.t('wa.preorderAck')] : []),
    c.t('wa.accept', { days: CLAIM_DAYS }),
  ]
  const assemble = (body) => [...head, ...body, ...tail].join(NL)

  const full = assemble(items.map((l) => fullLine(c, l)))
  if (full.length <= MAX_MESSAGE) return full

  const compact = items.map((l) => compactLine(c, l))
  if (assemble(compact).length <= MAX_MESSAGE) return assemble(compact)

  // Demasiados productos: listar los que entren y resumir el resto.
  const budget = MAX_MESSAGE - assemble([]).length - 40
  const kept = []
  let used = 0
  for (const line of compact) {
    if (used + line.length + 1 > budget) break
    kept.push(line)
    used += line.length + 1
  }
  return assemble([...kept, c.t('wa.more', { n: compact.length - kept.length })])
}

/** Tras pagar con Izipay: avisa el código del pedido para coordinar la entrega. */
export function buildPaidMessage({ orderCode, name }, locale) {
  const c = context(locale)
  return c.t('wa.paid', { brand: BRAND, code: plainText(orderCode), name: plainText(name) })
}
