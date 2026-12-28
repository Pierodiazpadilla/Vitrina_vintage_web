// Pagos en línea con Izipay (API REST V4 / Krypton). Lógica pura, sin navegador ni Supabase:
// la usa la Edge Function izipay-create-payment para recalcular el pedido EN EL SERVIDOR con las mismas reglas
// del carrito (pricing.js, orderTotals.js, dhl.js, checkoutRules.js) y el navegador para mostrar montos.
import { maxQty, round2, unitPrice } from './pricing.js'
import { dhlItems, orderTotals, packageWeightKg } from './orderTotals.js'
import { dhlQuote, normalizeRates, normalizeZoneRates } from './dhl.js'
import {
  IZIPAY_PAYMENT_ID,
  LOCATIONS,
  NAME_MAX,
  PICKUP_POINTS,
  checkoutProblems,
  deliveryOptionsFor,
  normalizePhone,
  shippingData,
} from './checkoutRules.js'
import { documentData } from './document.js'
import { isCurrency, safeRate, toUsd } from './currency.js'
import { normalizeCode } from './coupons.js'
import { sanitizeCourtesyPicks } from './courtesies.js'

/** Minutos que los álbumes quedan separados mientras el cliente paga (igual que el formToken de Izipay). */
export const RESERVATION_MINUTES = 15
export const MAX_LINES = 40
export const MAX_QTY_PER_LINE = 99

export const ORDER_STATUSES = ['pending_payment', 'paid', 'failed', 'cancelled', 'expired']
export const ORDER_CODE_RE = /^VV-\d{4}-\d{4,}$/

/** Monto en la moneda cobrada → céntimos enteros, como lo pide Izipay. */
export const toCents = (amount) => Math.round(round2(Number(amount)) * 100)

/** Total en soles → monto a cobrar en la moneda elegida (USD con el tipo de cambio de store_settings). */
export function chargedAmount(totalPen, currency = 'PEN', rate) {
  return currency === 'USD' ? toUsd(totalPen, rate) : round2(Number(totalPen))
}

const str = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max)

/**
 * Cuerpo que manda el navegador → datos limpios. Nunca trae montos: solo qué y cuánto se compra.
 * @returns {{ ok: true, value } | { ok: false, errors: string[] }}
 */
export function sanitizePaymentRequest(body) {
  const errors = []
  const raw = body && typeof body === 'object' ? body : {}
  const rawLines = Array.isArray(raw.lines) ? raw.lines : []
  const merged = new Map()
  for (const l of rawLines.slice(0, MAX_LINES)) {
    if (!l || typeof l.code !== 'string' || !l.code.trim()) continue
    const qty = Number(l.qty)
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY_PER_LINE) continue
    const variant = typeof l.variant === 'string' && l.variant.trim() ? l.variant.trim().slice(0, 80) : null
    const key = `${l.code.trim()}|${variant ?? ''}`
    const prev = merged.get(key)
    merged.set(key, { code: l.code.trim().slice(0, 40), variant, qty: Math.min((prev?.qty ?? 0) + qty, MAX_QTY_PER_LINE) })
  }
  const lines = [...merged.values()]
  if (!lines.length) errors.push('missing.items')

  const c = raw.checkout && typeof raw.checkout === 'object' ? raw.checkout : {}
  const checkout = {
    location: LOCATIONS.includes(c.location) ? c.location : '',
    country: str(c.country, 12).toUpperCase(),
    deliveryId: str(c.deliveryId, 40),
    pickupPoint: str(c.pickupPoint, 120),
    paymentId: IZIPAY_PAYMENT_ID,
    name: str(c.name, NAME_MAX),
    email: String(c.email ?? '').trim().toLowerCase().slice(0, 254),
    phone: normalizePhone(c.phone),
    city: '', // lo completa shippingData solo si el destino lo pide
    acceptedPolicies: c.acceptedPolicies === true,
  }
  // Datos para el courier (dirección, agencia, DNI, código postal…): solo los que aplican al destino, limpios.
  Object.assign(checkout, shippingData({ ...c, location: checkout.location, deliveryId: checkout.deliveryId }))
  Object.assign(checkout, documentData({ ...c, location: checkout.location }))
  if (!checkout.location) errors.push('missing.location')
  if (checkout.location && !deliveryOptionsFor(checkout.location).some((d) => d.id === checkout.deliveryId)) {
    errors.push('missing.delivery')
  }
  if (checkout.deliveryId === 'punto-lima' && checkout.pickupPoint && !PICKUP_POINTS.includes(checkout.pickupPoint)) {
    errors.push('missing.pickup')
  }
  for (const key of checkoutProblems(checkout)) if (!errors.includes(key)) errors.push(key)

  const currency = isCurrency(raw.currency) ? raw.currency : 'PEN'
  const couponCode = normalizeCode(raw.couponCode).slice(0, 32) || null
  const lang = raw.lang === 'en' ? 'en' : 'es'
  // Cortesías: solo ids y cantidades; lo gratis y los precios los decide el servidor (courtesyQuote)
  const courtesies = sanitizeCourtesyPicks(raw.courtesies)
  if (errors.length) return { ok: false, errors }
  return { ok: true, value: { lines, checkout, currency, couponCode, lang, courtesies } }
}

/**
 * Líneas pedidas + filas de public.products → líneas con precio real y snapshot para public.orders.
 * Solo productos publicados, con precio y dentro del stock (las reservas las revisa reserve_order_stock).
 * @returns {{ ok: true, lines, snapshot, subtotalPen } | { ok: false, problems: Array<{ code, reason, available? }> }}
 */
export function priceLines(lines, products) {
  const byCode = new Map((products ?? []).map((p) => [p.code, p]))
  const problems = []
  const priced = []
  const perProduct = new Map()
  for (const line of lines) {
    const p = byCode.get(line.code)
    if (!p || p.status !== 'published') {
      problems.push({ code: line.code, reason: p?.status === 'sold' ? 'sold' : 'unavailable' })
      continue
    }
    const price = unitPrice(p, line.variant)
    if (price == null || !(price > 0)) {
      problems.push({ code: line.code, reason: 'no_price' })
      continue
    }
    priced.push({ product: p, variant: line.variant, qty: line.qty, price })
    perProduct.set(p.code, (perProduct.get(p.code) ?? 0) + line.qty)
  }
  for (const [code, qty] of perProduct) {
    const max = maxQty(byCode.get(code))
    if (qty > max) problems.push({ code, reason: 'stock', available: Number.isFinite(max) ? max : null })
  }
  if (problems.length) return { ok: false, problems }
  const snapshot = priced.map((l) => ({
    product_id: l.product.id,
    code: l.product.code,
    title: l.product.title,
    version: l.variant,
    qty: l.qty,
    unit_price_pen: l.price,
    is_preorder: Boolean(l.product.is_preorder),
  }))
  const lineItems = priced.map(({ product, variant, qty }) => ({ product, variant, qty }))
  return { ok: true, lines: lineItems, snapshot, subtotalPen: orderTotals(lineItems, IZIPAY_PAYMENT_ID, null).sub }
}

/**
 * Montos finales del pedido: mismas reglas que el carrito (cupón sobre el subtotal, envío DHL Emprende por peso y
 * zona, y la comisión de Izipay sobre todo eso) y el total convertido a la moneda que se cobra.
 * Si el paquete pasa de 25 kg, `shipping.exceedsMaxWeight` es true: la Edge Function no cobra (carga pesada).
 * Las cortesías adicionales pagadas (courtesyExtraPen, ya validadas con courtesyQuote) se suman a la base antes de la comisión.
 * `zoneRateRows` son las tarifas FINALES en USD (finalZoneRates en dhlMargin.js), no las de la tabla base.
 * @param {{ lines, checkout, rateRows, zoneRateRows, settings, usdRate, coupon: {code, discountPen}|null, currency, courtesyExtraPen? }} input
 */
export function orderAmounts({ lines, checkout, rateRows = [], zoneRateRows = [], settings = {}, usdRate, coupon = null, currency = 'PEN', courtesyExtraPen = 0 }) {
  const rate = safeRate(usdRate)
  const shipping = dhlQuote({
    rates: normalizeRates(rateRows),
    zoneRates: normalizeZoneRates(zoneRateRows),
    settings,
    exchangeRate: rate,
    lines,
    ...checkout,
  })
  const totals = orderTotals(lines, IZIPAY_PAYMENT_ID, checkout.country, coupon, shipping?.exceedsMaxWeight ? 0 : shipping?.pricePen ?? 0, courtesyExtraPen)
  const totalCharged = chargedAmount(totals.total, currency, rate)
  return {
    shipping,
    // también con el envío "a cotizar" (país sin tarifa): el dueño necesita el peso para cotizar
    weight_kg: checkout.deliveryId === 'dhl' ? packageWeightKg(dhlItems(lines), settings) : null,
    currency,
    exchange_rate: rate,
    subtotal_pen: totals.sub,
    shipping_pen: totals.shipping,
    discount_pen: totals.discount,
    courtesy_extra_pen: totals.courtesyExtra,
    payment_fee: totals.paymentFee,
    payment_fee_pct: totals.paymentFeePct,
    total_pen: totals.total,
    total_charged: totalCharged,
    amount_cents: toCents(totalCharged),
    coupon_code: totals.discount > 0 ? coupon.code : null,
  }
}

/** Detalles de entrega que se guardan en orders.delivery_details (snake_case, solo lo que aplica al destino). */
export function deliveryDetails(checkout, shipping, weightKg = null) {
  const out = { location: checkout.location }
  if (checkout.pickupPoint) out.pickup_point = checkout.pickupPoint
  if (checkout.city) out.city = checkout.city
  if (checkout.country) out.country = checkout.country
  const data = shippingData(checkout)
  if (data.agencyMode) out.agency_mode = data.agencyMode
  if (data.agency) out.agency = data.agency
  if (data.province) out.province = data.province
  if (data.address) out.address = data.address // en Lima y Callao, solo la calle
  if (data.addressNumber) out.address_number = data.addressNumber
  if (data.addressUnit) out.address_unit = data.addressUnit
  if (data.reference) out.reference = data.reference
  if (data.postalCode) out.postal_code = data.postalCode
  if (data.docId) out.dni = data.docId
  const doc = documentData(checkout)
  if (doc.documentType) out.document_type = doc.documentType
  if (doc.documentTypeOther) out.document_type_other = doc.documentTypeOther
  if (doc.documentNumber) out.document_number = doc.documentNumber
  if (weightKg > 0) out.weight_kg = weightKg
  if (shipping && !shipping.exceedsMaxWeight) {
    // el comprador puede leer su pedido (RLS orders_own_read): solo el total, nunca tarifa base, recargos ni margen
    out.dhl = {
      country: shipping.code,
      name_es: shipping.name_es,
      zone: shipping.zone,
      total_weight_kg: shipping.totalWeightKg,
      billed_weight_kg: shipping.billedWeightKg,
      total_usd: shipping.totalUsd,
      price_pen: shipping.pricePen,
      exchange_rate: shipping.exchangeRate,
    }
  }
  return out
}

/** Comisión de Izipay (en soles) para orders.delivery_details: la tabla no tiene columna propia. Vacío si no hubo. */
export const paymentFeeDetails = ({ payment_fee, payment_fee_pct }) => (payment_fee > 0 ? { payment_fee, payment_fee_pct } : {})

/** Cuerpo de POST /api-payment/V4/Charge/CreatePayment. */
export function createPaymentBody({ amounts, orderCode, checkout, ipnTargetUrl, lang = 'es' }) {
  const body = {
    amount: amounts.amount_cents,
    currency: amounts.currency,
    orderId: orderCode,
    customer: {
      email: checkout.email,
      reference: orderCode,
      billingDetails: {
        firstName: checkout.name,
        cellPhoneNumber: checkout.phone,
        language: lang === 'en' ? 'EN' : 'ES',
      },
    },
    metadata: { orderCode },
  }
  if (ipnTargetUrl) body.ipnTargetUrl = ipnTargetUrl
  return body
}

/**
 * kr-answer ya verificado → lo que necesita la base.
 * orderStatus: PAID | UNPAID | RUNNING | PARTIALLY_PAID | ABANDONED.
 */
export function parseKrAnswer(answer) {
  const a = typeof answer === 'string' ? JSON.parse(answer) : answer
  const tx = Array.isArray(a?.transactions) ? a.transactions[0] ?? {} : {}
  const details = a?.orderDetails ?? {}
  return {
    orderStatus: String(a?.orderStatus ?? ''),
    orderCode: String(details.orderId ?? ''),
    amountCents: Number(details.orderTotalAmount ?? tx.amount),
    currency: String(details.orderCurrency ?? tx.currency ?? ''),
    transactionId: tx.transactionDetails?.cardDetails?.legacyTransId ?? tx.uuid ?? null,
    uuid: tx.uuid ?? null,
    rawStatus: String(tx.detailedStatus ?? tx.status ?? a?.orderStatus ?? ''),
  }
}

/** Qué hacer con el pedido según el estado de Izipay. */
export function actionForStatus(orderStatus) {
  if (orderStatus === 'PAID') return 'confirm'
  if (orderStatus === 'UNPAID') return 'failed'
  if (orderStatus === 'ABANDONED') return 'cancelled'
  return 'wait' // RUNNING, PARTIALLY_PAID: el pago aún no termina
}
