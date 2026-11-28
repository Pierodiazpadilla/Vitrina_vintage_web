// Mensajes y enlaces de WhatsApp (spec §9). Solo texto: sin enlaces ni emojis, con negritas de WhatsApp.
// `locale` = { lang: 'es'|'en', currency: 'PEN'|'USD', rate } (por defecto español y soles).
import { unitPrice, lineTotal, subtotal, surchargeFor, isPriceOnRequest, maxQty, round2 } from './pricing.js'
import { deliveryById, paymentById } from './checkoutRules.js'
import { formatMoney, formatPen, formatTotal } from './currency.js'
import { localized, translator } from './i18n/index.js'
import { countryLabel, deliveryLabel, deliveryMessageNote, paymentLabel, surchargeNote } from './labels.js'

const envNumber =
  (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_WHATSAPP_NUMBER) ||
  (typeof process !== 'undefined' && process.env && process.env.VITE_WHATSAPP_NUMBER) ||
  ''

export const WHATSAPP_NUMBER = String(envNumber || '51941392619').replace(/\D/g, '')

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

export function waLink(text, number = WHATSAPP_NUMBER) {
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`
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

function deliveryText(c, order) {
  const delivery = deliveryById(order.deliveryId)
  if (!delivery) return c.t('wa.toCoordinate')
  const label = deliveryLabel(c.t, delivery)
  const note = deliveryMessageNote(c.t, delivery)
  if (delivery.id === 'punto-lima') {
    return `${label} — ${order.pickupPoint || c.t('wa.pointToCoordinate')} (${note})`
  }
  const place = order.location === 'extranjero'
    ? [order.city, countryLabel(c.t, order.country)].filter(Boolean).join(', ')
    : order.city
  return `${label} — ${place || c.t('wa.toIndicate')} (${note})`
}

/** Subtotal y comisión solo cuando hay recargo (Mercado Pago, PayPal); si no, directo el total. */
function amountLines(c, order, sub) {
  const method = paymentById(order.paymentId)
  const label = method ? paymentLabel(c.t, method) : c.t('wa.toCoordinate')
  const s = surchargeFor(order.paymentId, sub, order.country)
  const total = round2(sub + s.amount)
  const bold = (key) => `*${c.t(key)}:*`
  const lines = []
  if (s.percent > 0 || s.fixedUsd > 0) {
    const parts = []
    if (s.percent > 0) parts.push(`${c.money(s.amount)} (${label} +${s.percent}%)`)
    if (s.fixedUsd > 0) parts.push(c.t('wa.fixedUsd', { amount: `$${s.fixedUsd} USD`, method: label }))
    lines.push(`${bold('wa.subtotal')} ${c.money(sub)}`)
    lines.push(`${bold('wa.surcharge')} ${parts.join(' + ')}`)
  }
  // En dólares se deja el equivalente en soles para que la tienda lo confirme con sus precios.
  const penRef = c.opts.currency === 'USD' ? ` (${formatPen(total)})` : ''
  lines.push(`${bold('wa.total')} ${formatTotal(total, s.fixedUsd, c.opts)}${penRef}`)
  const note = surchargeNote(c.t, order.paymentId, s)
  lines.push(`${bold('wa.payment')} ${label}${note ? ` (${note.replace(/\.$/, '')})` : ''}`)
  return lines
}

/**
 * @param {{ lines: {product, variant, qty}[], location, country?, deliveryId, pickupPoint?,
 *           paymentId, name, city, acceptedPolicies: boolean }} order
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
  const name = String(order.name ?? '').replace(/\s+/g, ' ').trim()

  const head = [c.t('wa.orderIntro', { brand: BRAND }), '', `*${c.t('wa.products')}:*`]
  const tail = [
    '',
    ...amountLines(c, order, sub),
    `*${c.t('wa.delivery')}:* ${deliveryText(c, order)}`,
    `*${c.t('wa.client')}:* ${name}`,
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

/**
 * Mensaje de un solo producto (botones de tarjeta, hero y detalle). Sin enlaces ni emojis.
 * kind: 'pedir' | 'reservar' | 'consultar' | 'avisar'
 */
export function buildProductMessage(product, { variant = null, kind = 'pedir', ...locale } = {}) {
  const c = context(locale)
  const item = describe(c, product, variant)
  const price = unitPrice(product, variant)
  const priced = price != null ? `- ${item}${discountTag(product)} — ${c.money(price)}` : `- ${item}`
  const brand = { brand: BRAND }
  switch (kind) {
    case 'reservar':
      return [c.t('wa.reserve', brand), '', priced, '', c.t('wa.reserveNote')].join(NL)
    case 'consultar':
      return [c.t('wa.ask', brand), '', `- ${item}`].join(NL)
    case 'avisar':
      return [c.t('wa.notify', brand), '', `- ${item}`].join(NL)
    default:
      return [c.t('wa.order', brand), '', priced, '', c.t('wa.stillAvailable')].join(NL)
  }
}
