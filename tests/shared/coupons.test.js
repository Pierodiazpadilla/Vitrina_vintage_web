import {
  applyValidated,
  computeDiscount,
  couponDescription,
  couponStatus,
  couponValueLabel,
  evaluateCoupon,
  normalizeCode,
  normalizeValidation,
  parseCouponForm,
} from '../../src/shared/coupons.js'
import { buildOrderMessage, couponDiscount } from '../../src/shared/whatsapp.js'
import { orderTotals } from '../../src/features/cart/OrderSummary.jsx'
import { PRODUCTS } from '../fixtures/products.js'

const NOW = new Date('2026-11-28T12:00:00Z')
const coupon = (over = {}) => ({
  code: 'BIENVENIDA10',
  description_es: '10 % de bienvenida',
  description_en: '10% welcome',
  discount_type: 'percentage',
  discount_value: 10,
  min_purchase_pen: 0,
  max_uses: null,
  used_count: 0,
  requires_login: true,
  show_to_members: true,
  is_active: true,
  expires_at: null,
  ...over,
})

describe('normalizeCode', () => {
  it('pasa a MAYÚSCULAS y quita todos los espacios (igual que el trigger)', () => {
    expect(normalizeCode('  bien venida 10 ')).toBe('BIENVENIDA10')
    expect(normalizeCode('\tvip_2026-a\n')).toBe('VIP_2026-A')
    expect(normalizeCode(null)).toBe('')
  })
})

describe('computeDiscount', () => {
  it('porcentaje con 2 decimales (mismo redondeo que validate_coupon)', () => {
    expect(computeDiscount(coupon(), 250)).toBe(25)
    expect(computeDiscount(coupon(), 255.55)).toBe(25.56)
    expect(computeDiscount(coupon({ discount_value: '15' }), 99.9)).toBe(14.99)
  })

  it('monto fijo en soles nunca supera el subtotal', () => {
    expect(computeDiscount(coupon({ discount_type: 'fixed_pen', discount_value: 20 }), 100)).toBe(20)
    expect(computeDiscount(coupon({ discount_type: 'fixed_pen', discount_value: 20 }), 15)).toBe(15)
    expect(computeDiscount(coupon({ discount_value: 100 }), 80)).toBe(80)
  })

  it('subtotal o descuento inválidos → 0', () => {
    expect(computeDiscount(coupon(), 0)).toBe(0)
    expect(computeDiscount(coupon(), -10)).toBe(0)
    expect(computeDiscount(coupon({ discount_value: 0 }), 100)).toBe(0)
    expect(computeDiscount(null, 100)).toBe(0)
  })
})

describe('evaluateCoupon: reglas de validate_coupon', () => {
  const ok = { subtotalPen: 200, loggedIn: true, now: NOW }

  it('cupón válido devuelve el descuento y los textos', () => {
    expect(evaluateCoupon(coupon(), ok)).toEqual({
      valid: true,
      code: 'BIENVENIDA10',
      discount_type: 'percentage',
      discount_value: 10,
      discount_pen: 20,
      min_purchase_pen: 0,
      description_es: '10 % de bienvenida',
      description_en: '10% welcome',
    })
  })

  it('inexistente o inactivo → not_found', () => {
    expect(evaluateCoupon(null, ok)).toEqual({ valid: false, reason: 'not_found' })
    expect(evaluateCoupon(coupon({ is_active: false }), ok)).toEqual({ valid: false, reason: 'not_found' })
  })

  it('expiración: vencido justo en el instante o antes; vigente si vence después', () => {
    expect(evaluateCoupon(coupon({ expires_at: '2026-11-28T12:00:00Z' }), ok).reason).toBe('expired')
    expect(evaluateCoupon(coupon({ expires_at: '2026-11-01T00:00:00Z' }), ok).reason).toBe('expired')
    expect(evaluateCoupon(coupon({ expires_at: '2026-11-28T12:00:01Z' }), ok).valid).toBe(true)
  })

  it('límite de usos alcanzado → exhausted', () => {
    expect(evaluateCoupon(coupon({ max_uses: 5, used_count: 5 }), ok).reason).toBe('exhausted')
    expect(evaluateCoupon(coupon({ max_uses: 5, used_count: 4 }), ok).valid).toBe(true)
  })

  it('login requerido sin sesión → login_required (antes de mirar el mínimo)', () => {
    const c = coupon({ min_purchase_pen: 500 })
    expect(evaluateCoupon(c, { ...ok, loggedIn: false })).toEqual({ valid: false, reason: 'login_required' })
    expect(evaluateCoupon(coupon({ requires_login: false }), { ...ok, loggedIn: false }).valid).toBe(true)
  })

  it('compra mínima: exacta vale; un centavo menos no', () => {
    const c = coupon({ min_purchase_pen: '150.00' })
    expect(evaluateCoupon(c, { ...ok, subtotalPen: 150 }).valid).toBe(true)
    expect(evaluateCoupon(c, { ...ok, subtotalPen: 149.99 })).toEqual({ valid: false, reason: 'min_purchase', min_purchase_pen: 150 })
  })
})

describe('applyValidated / normalizeValidation', () => {
  const server = normalizeValidation({
    valid: true, code: 'vip', discount_type: 'percentage', discount_value: '10.00', discount_pen: '20.00',
    min_purchase_pen: '100.00', description_es: 'VIP', description_en: null,
  })

  it('normaliza la respuesta del RPC (numeric como texto)', () => {
    expect(server).toMatchObject({ valid: true, code: 'VIP', discount_value: 10, discount_pen: 20, min_purchase_pen: 100 })
    expect(normalizeValidation({ valid: false, reason: 'min_purchase', min_purchase_pen: '50.00' }))
      .toEqual({ valid: false, reason: 'min_purchase', min_purchase_pen: 50 })
    expect(normalizeValidation({ valid: false, reason: 'raro' })).toEqual({ valid: false, reason: 'not_found' })
    expect(normalizeValidation(null)).toEqual({ valid: false, reason: 'not_found' })
  })

  it('recalcula al instante con el subtotal nuevo y deja de valer bajo el mínimo', () => {
    expect(applyValidated(server, 300).discount_pen).toBe(30)
    expect(applyValidated(server, 99)).toEqual({ valid: false, reason: 'min_purchase', min_purchase_pen: 100 })
    expect(applyValidated({ valid: false, reason: 'expired' }, 300)).toMatchObject({ valid: false, reason: 'expired' })
  })
})

describe('textos del cupón', () => {
  it('descripción en inglés con respaldo al español y etiqueta del valor', () => {
    expect(couponDescription(coupon(), 'en')).toBe('10% welcome')
    expect(couponDescription(coupon({ description_en: '  ' }), 'en')).toBe('10 % de bienvenida')
    expect(couponValueLabel(coupon())).toBe('10 %')
    expect(couponValueLabel(coupon({ discount_type: 'fixed_pen', discount_value: '20' }))).toBe('S/ 20.00')
  })

  it('estado en el panel', () => {
    expect(couponStatus(coupon(), NOW)).toBe('active')
    expect(couponStatus(coupon({ is_active: false }), NOW)).toBe('inactive')
    expect(couponStatus(coupon({ expires_at: '2026-01-01T00:00:00Z' }), NOW)).toBe('expired')
    expect(couponStatus(coupon({ max_uses: 1, used_count: 1 }), NOW)).toBe('exhausted')
  })
})

describe('parseCouponForm (panel)', () => {
  const form = (over = {}) => ({
    code: ' vip 10 ', description_es: ' VIP ', description_en: '', discount_type: 'percentage', discount_value: '10',
    min_purchase_pen: '', max_uses: '', expires_at: '', requires_login: true, show_to_members: false, ...over,
  })

  it('limpia y tipa la fila', () => {
    expect(parseCouponForm(form(), { now: NOW })).toEqual({
      ok: true,
      value: {
        code: 'VIP10', description_es: 'VIP', description_en: null, discount_type: 'percentage', discount_value: 10,
        min_purchase_pen: 0, max_uses: null, expires_at: null, requires_login: true, show_to_members: false, is_active: true,
      },
    })
  })

  it('montos con coma, límite entero y vencimiento al final del día en Lima', () => {
    const r = parseCouponForm(form({ discount_type: 'fixed_pen', discount_value: '12,5', min_purchase_pen: '100', max_uses: '3', expires_at: '2026-12-31' }), { now: NOW })
    expect(r.value).toMatchObject({ discount_value: 12.5, min_purchase_pen: 100, max_uses: 3, expires_at: '2027-01-01T04:59:59.000Z' })
  })

  it('rechaza datos inválidos con mensajes en español', () => {
    const r = parseCouponForm(form({ code: 'a', description_es: '', discount_value: '0', max_uses: '1.5', expires_at: '2026-01-01' }), { now: NOW })
    expect(r.ok).toBe(false)
    expect(r.errors).toHaveLength(5)
    expect(parseCouponForm(form({ discount_value: '120' }), { now: NOW }).errors).toEqual(['El porcentaje no puede pasar de 100.'])
    expect(parseCouponForm(form({ code: 'ÑANDÚ' }), { now: NOW }).ok).toBe(false)
  })
})

describe('totales y WhatsApp con cupón', () => {
  const byCode = (code) => PRODUCTS.find((p) => p.code === code)
  const items = [{ product: byCode('DB1082'), variant: null, qty: 1 }] // S/ 250
  const order = (extra = {}) => ({
    lines: items, location: 'extranjero', country: 'MX', deliveryId: 'dhl', paymentId: 'paypal', name: 'Ana', city: 'Monterrey',
    acceptedPolicies: true, coupon: { code: 'vip10', discountPen: 25 }, ...extra,
  })

  it('el descuento va antes del recargo de la pasarela', () => {
    // 250 − 25 = 225; PayPal en América 8 % de 225 = 18 → 243 (+ $10 USD fijos aparte)
    expect(orderTotals(items, 'paypal', 'MX', { code: 'VIP10', discountPen: 25 })).toMatchObject({ sub: 250, discount: 25, base: 225, total: 243 })
    expect(orderTotals(items, 'paypal', 'MX').total).toBe(270)
    expect(couponDiscount({ code: 'X', discountPen: 999 }, 250)).toBe(250)
    expect(couponDiscount({ code: '', discountPen: 10 }, 250)).toBe(0)
  })

  it('mensaje en español con código y monto descontado', () => {
    const msg = buildOrderMessage(order())
    expect(msg).toContain('*Subtotal:* S/ 250.00\n*Cupón:* VIP10 — -S/ 25.00\n*Comisión de pago:* S/ 18.00 (PayPal +8%)')
    expect(msg).toContain('*Total:* S/ 243.00 + $10 USD')
  })

  it('mensaje en inglés y dólares: descuento convertido con su referencia en soles', () => {
    const msg = buildOrderMessage(order({ paymentId: 'yape-plin' }), { lang: 'en', currency: 'USD', rate: 3.75 })
    expect(msg).toContain('*Subtotal:* $ 66.67 USD')
    expect(msg).toContain('*Coupon:* VIP10 — -$ 6.67 USD (-S/ 25.00)')
    expect(msg).toContain('*Total:* $ 60.00 USD (S/ 225.00)')
  })

  it('sin cupón el mensaje no cambia (sin línea de subtotal si no hay recargo)', () => {
    const msg = buildOrderMessage(order({ coupon: null, paymentId: 'yape-plin' }))
    expect(msg).not.toMatch(/Subtotal|Cupón/)
    expect(msg).toContain('*Total:* S/ 250.00')
  })
})
