// Montos de un pedido (sin React ni navegador): los usan el carrito, el mensaje de WhatsApp y la Edge Function
// izipay-create-payment, para que el servidor recalcule con exactamente las mismas reglas.
import { round2, subtotal, surchargeFor } from './pricing.js'

/** Descuento del cupón en soles ({ code, discountPen }), nunca mayor que el subtotal. */
export function couponDiscount(coupon, sub) {
  const d = round2(Number(coupon?.discountPen) || 0)
  return coupon?.code && d > 0 ? Math.min(d, round2(Number(sub) || 0)) : 0
}

/**
 * El cupón ({ code, discountPen }) se descuenta del subtotal y el envío DHL se suma antes del recargo:
 * la pasarela cobra sobre todo el depósito (políticas §4B).
 * @param {Array<{ product, variant, qty }>} items
 */
export function orderTotals(items, paymentId, country, coupon = null, shippingPen = 0) {
  const shipping = round2(Number(shippingPen) || 0)
  const sub = subtotal(items)
  const discount = couponDiscount(coupon, sub)
  const base = round2(sub - discount + shipping)
  const s = surchargeFor(paymentId, base, country)
  return { sub, discount, shipping, base, surcharge: s, total: round2(base + s.amount) }
}
