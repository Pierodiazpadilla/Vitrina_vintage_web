import { IZIPAY_FEE_PCT, orderTotals } from '../../src/shared/orderTotals.js'
import { orderAmounts } from '../../src/shared/izipay.js'
import { formatTotal, formatUsd } from '../../src/shared/currency.js'

const line = (price) => [{ product: { code: 'A', title: 'A', price, discount_percent: 0, variants: [], stock: 9, status: 'published' }, variant: null, qty: 1 }]
const coupon = (discountPen) => ({ code: 'C10', discountPen })
const LIMA = { location: 'lima', deliveryId: 'punto-lima', country: '' }

describe('comisión de tarjeta (Izipay)', () => {
  it('es 5 %', () => expect(IZIPAY_FEE_PCT).toBe(5))

  it('solo producto, con cupón y con envío DHL', () => {
    expect(orderTotals(line(80), 'izipay', '')).toMatchObject({ base: 80, paymentFee: 4, paymentFeePct: 5, total: 84 })
    expect(orderTotals(line(80), 'izipay', '', coupon(8))).toMatchObject({ base: 72, paymentFee: 3.6, total: 75.6 })
    expect(orderTotals(line(290), 'izipay', 'US', null, 317.29)).toMatchObject({ base: 607.29, paymentFee: 30.36, total: 637.65 })
  })

  it('0 con cualquier pago manual', () => {
    for (const id of ['yape-plin', 'transferencia', 'efectivo', 'wu-mg', 'paypal', '']) {
      expect(orderTotals(line(80), id, 'ES'), id).toMatchObject({ paymentFee: 0, paymentFeePct: 0, total: 80 })
    }
    expect(orderTotals(line(100), 'paypal', 'MX')).toMatchObject({ surcharge: { amount: 8 }, paymentFee: 0, total: 108 })
  })

  it('en USD convierte el total final: S/ 84.00 a 3.75 = $ 22.40', () => {
    expect(orderAmounts({ lines: line(80), checkout: LIMA, usdRate: 3.75, currency: 'USD' }))
      .toMatchObject({ payment_fee: 4, total_pen: 84, total_charged: 22.4, amount_cents: 2240 })
  })

  it('lo que muestra el carrito es siempre lo que se cobra, al céntimo, en PEN y USD', () => {
    for (let cents = 1; cents <= 60000; cents += 37) {
      const lines = line(cents / 100)
      const cart = orderTotals(lines, 'izipay', '')
      // medio céntimo hacia arriba, sin errores de coma flotante
      expect(Math.round(cart.paymentFee * 100)).toBe(Math.floor((cents * 5 + 50) / 100))
      expect(Math.round(cart.total * 100)).toBe(cents + Math.round(cart.paymentFee * 100))
      for (const currency of ['PEN', 'USD']) {
        const a = orderAmounts({ lines, checkout: LIMA, usdRate: 3.4567, currency })
        const charged = (a.amount_cents / 100).toFixed(2)
        expect(formatTotal(cart.total, 0, { currency, rate: 3.4567 })).toBe(currency === 'USD' ? formatUsd(charged) : `S/ ${charged}`)
      }
    }
  })
})
