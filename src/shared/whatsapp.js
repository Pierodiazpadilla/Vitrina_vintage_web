// Mensajes y enlaces de WhatsApp (spec §9). Solo texto: sin enlaces ni emojis, con negritas de WhatsApp.
// `locale` = { lang: 'es'|'en', currency: 'PEN'|'USD', rate } (por defecto español y soles).
import { unitPrice, lineTotal, subtotal, surchargeFor, isPriceOnRequest, maxQty, round2 } from './pricing.js'
import { deliveryById, paymentById } from './checkoutRules.js'
import { formatMoney, formatPen, formatTotal } from './currency.js'
import { localized, translator } from './i18n/index.js'
import { countryLabel, deliveryLabel, deliveryMessageNote, paymentLabel, surchargeNote } from './labels.js'
import { normalizeCode } from './coupons.js'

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

/** Texto del admin en una línea, sin enlaces ni marcas de formato de WhatsApp. */
const plainText = (s) => String(s ?? '').replace(/(https?:\/\/|www\.)\S+/gi, '').replace(/\p{Extended_Pictographic}|[*_~`]/gu, '').replace(/\s+/g, ' ').trim()

/** País del envío DHL ({ name_es, name_en }) en el idioma pedido. */
export const shippingCountry = (shipping, lang = 'es') => plainText((lang === 'en' && shipping?.name_en) || shipping?.name_es)

function deliveryText(c, order) {
  const delivery = deliveryById(order.deliveryId)
  if (!delivery) return c.t('wa.toCoordinate')
  const label = deliveryLabel(c.t, delivery)
  const note = order.shipping ? c.t('wa.shippingIncluded') : deliveryMessageNote(c.t, delivery)
  if (delivery.id === 'punto-lima') {
    return `${label} — ${order.pickupPoint || c.t('wa.pointToCoordinate')} (${note})`
  }
  const place = order.location === 'extranjero'
    ? [order.city, order.shipping ? shippingCountry(order.shipping, c.lang) : countryLabel(c.t, order.country)].filter(Boolean).join(', ')
    : order.city
  return `${label} — ${place || c.t('wa.toIndicate')} (${note})`
}

/** Descuento del cupón en soles ({ code, discountPen }), nunca mayor que el subtotal. */
export function couponDiscount(coupon, sub) {
  const d = round2(Number(coupon?.discountPen) || 0)
  return coupon?.code && d > 0 ? Math.min(d, round2(Number(sub) || 0)) : 0
}

/**
 * Subtotal y comisión solo cuando hay recargo (Mercado Pago, PayPal) o cupón; si no, directo el total.
 * El cupón se descuenta del subtotal antes de calcular el recargo de la pasarela.
 */
function amountLines(c, order, sub) {
  const method = paymentById(order.paymentId)
  const label = method ? paymentLabel(c.t, method) : c.t('wa.toCoordinate')
  const discount = couponDiscount(order.coupon, sub)
  const shipping = order.shipping ? round2(Number(order.shipping.pricePen) || 0) : 0
  // la pasarela cobra sobre todo el depósito: productos menos cupón más envío DHL
  const base = round2(sub - discount + shipping)
  const s = surchargeFor(order.paymentId, base, order.country)
  const total = round2(base + s.amount)
  const bold = (key) => `*${c.t(key)}:*`
  const lines = []
  if (order.shipping || discount > 0 || s.percent > 0 || s.fixedUsd > 0) lines.push(`${bold('wa.subtotal')} ${c.money(sub)}`)
  if (discount > 0) {
    // en dólares se deja el descuento en soles como referencia, igual que el total
    const ref = c.opts.currency === 'USD' ? ` (-${formatPen(discount)})` : ''
    lines.push(`${bold('wa.coupon')} ${normalizeCode(order.coupon.code)} — -${c.money(discount)}${ref}`)
  }
  if (order.shipping) lines.push(`${bold('wa.dhl')} ${shippingCountry(order.shipping, c.lang)} — ${c.money(shipping)}`)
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
  lines.push(`${bold('wa.payment')} ${label}${note ? ` (${note.replace(/\.$/, '')})` : ''}`)
  return lines
}

/**
 * @param {{ lines: {product, variant, qty}[], location, country?, deliveryId, pickupPoint?,
 *           paymentId, name, city, acceptedPolicies: boolean, coupon?: { code, discountPen },
 *           shipping?: { name_es, name_en, pricePen } | null }} order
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
