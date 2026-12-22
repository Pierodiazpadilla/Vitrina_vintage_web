import { readFileSync } from 'node:fs'
import {
  COURTESY_MIN_DEFAULT, canAddCourtesy, courtesyDetails, courtesyExtraPrice, courtesyMinPen, courtesyQuote, parseCourtesyMin,
  sanitizeCourtesyPicks, toCourtesyPatch,
} from '../../src/shared/courtesies.js'
import { IZIPAY_FEE_PCT, orderTotals } from '../../src/shared/orderTotals.js'
import { orderAmounts, sanitizePaymentRequest } from '../../src/shared/izipay.js'
import { buildOrderMessage } from '../../src/shared/whatsapp.js'
import { courtesiesText, deliveryRows, shippingBlock } from '../../src/features/admin/orderDelivery.js'
import { amountBreakdown } from '../../src/features/admin/OrdersAdmin.jsx'
import { translator } from '../../src/shared/i18n/index.js'

const t = translator('es')
const POSTER = { id: 'p1', title_es: 'POSTER A1 - POKÉMON', title_en: 'POSTER A1 - POKEMON', extra_price_pen: '15.00', max_free_qty: 1, is_active: true }
const POSTER_NULL = { id: 'p2', title_es: 'POSTER A1 - DIGIMON', title_en: null, extra_price_pen: null, max_free_qty: 1, is_active: true }
const ARM = (id, price = '3.00') => ({ id, title_es: `ARMABLE ${id}`, title_en: null, extra_price_pen: price, max_free_qty: 4, is_active: true })
const LIST = [POSTER, POSTER_NULL, ARM('a1'), ARM('a2'), ARM('a3', null)]
const product = (price, code = 'AA0001') => ({ code, title: code, price, discount_percent: 0, stock: 10, status: 'published', is_preorder: false })
const at = (productsPen) => ({ productsPen, minPen: 40 })

describe('Cortesía: regla oficial (courtesyQuote)', () => {
  it('compra mínima: default S/ 40.00 y un valor inválido nunca deja la cortesía sin umbral', () => {
    expect(COURTESY_MIN_DEFAULT).toBe(40)
    expect(courtesyMinPen({ courtesy_min_purchase_pen: '55.50' })).toBe(55.5)
    expect(courtesyMinPen({ courtesy_min_purchase_pen: 0 })).toBe(0)
    for (const bad of [null, undefined, '', 'abc', -1]) expect(courtesyMinPen({ courtesy_min_purchase_pen: bad })).toBe(40)
    expect(parseCourtesyMin('40,00')).toEqual({ ok: true, value: 40 })
    expect(parseCourtesyMin('-5').ok).toBe(false)
    expect(parseCourtesyMin('').ok).toBe(false)
  })

  it('< S/ 40: sin cortesía gratis, dice cuánto falta y rechaza cualquier elección', () => {
    const empty = courtesyQuote([], LIST, at(35.5))
    expect(empty).toMatchObject({ ok: true, eligible: false, missingPen: 4.5, lines: [], extraTotalPen: 0 })
    const picked = courtesyQuote([{ id: 'p1', qty: 1 }], LIST, at(39.99))
    expect(picked.ok).toBe(false)
    expect(picked.problems).toEqual([{ reason: 'min' }])
    expect(picked.freeUnits).toBe(0)
    expect(canAddCourtesy([], LIST, 'p1', at(39.99))).toBe(false)
  })

  it('>= S/ 40 con 1 cortesía: GRATIS y el total no cambia', () => {
    const q = courtesyQuote([{ id: 'p1', qty: 1 }], LIST, at(40))
    expect(q).toMatchObject({ ok: true, eligible: true, freeUnits: 1, extraTotalPen: 0 })
    expect(q.lines[0]).toMatchObject({ id: 'p1', freeQty: 1, paidQty: 0, extraPen: 0 })
    const items = [{ product: product(40), variant: null, qty: 1 }]
    expect(orderTotals(items, 'izipay', 'PE', null, 0, q.extraTotalPen).total)
      .toBe(orderTotals(items, 'izipay', 'PE', null, 0).total)
  })

  it('máximo 1 gratis en TOTAL (no 1 por modelo ni por colección): la segunda se cobra a extra_price_pen', () => {
    const q = courtesyQuote([{ id: 'p1', qty: 1 }, { id: 'a1', qty: 1 }], LIST, at(500))
    expect(q.ok).toBe(true)
    expect(q.freeUnits).toBe(1)
    expect(q.lines.find((l) => l.id === 'p1')).toMatchObject({ freeQty: 1, paidQty: 0 })
    expect(q.lines.find((l) => l.id === 'a1')).toMatchObject({ freeQty: 0, paidQty: 1, unitExtraPen: 3, extraPen: 3 })
    expect(q.extraTotalPen).toBe(3)
  })

  it('2 cortesías con extra_price_pen: 1 GRATIS + 1 adicional sumado a la base ANTES del 5 % de Izipay; Yape y transferencia sin comisión', () => {
    const q = courtesyQuote([{ id: 'p1', qty: 2 }], LIST, at(100))
    expect(q.lines[0]).toMatchObject({ freeQty: 1, paidQty: 1, unitExtraPen: 15, extraPen: 15 })
    expect(q.extraTotalPen).toBe(15)
    const items = [{ product: product(100), variant: null, qty: 1 }]
    const card = orderTotals(items, 'izipay', 'PE', null, 0, q.extraTotalPen)
    expect(IZIPAY_FEE_PCT).toBe(5)
    expect(card).toMatchObject({ sub: 100, courtesyExtra: 15, base: 115, paymentFee: 5.75, total: 120.75 })
    for (const manual of ['yape-plin', 'transferencia']) {
      expect(orderTotals(items, manual, 'PE', null, 0, q.extraTotalPen)).toMatchObject({ base: 115, paymentFee: 0, total: 115 })
    }
    // con cupón y envío: base = subtotal − cupón + cortesías adicionales + envío
    const mixed = orderTotals(items, 'izipay', 'US', { code: 'X', discountPen: 10 }, 80, 15)
    expect(mixed).toMatchObject({ base: 185, paymentFee: 9.25, total: 194.25 })
  })

  it('2 cortesías con extra_price_pen = null: bloqueado ("Adicional por confirmar")', () => {
    const q = courtesyQuote([{ id: 'p2', qty: 2 }], LIST, at(100))
    expect(q.ok).toBe(false)
    expect(q.problems).toEqual([{ id: 'p2', reason: 'unpriced' }])
    expect(canAddCourtesy([{ id: 'p2', qty: 1 }], LIST, 'p2', at(100))).toBe(false)
    expect(canAddCourtesy([{ id: 'p1', qty: 1 }], LIST, 'p2', at(100))).toBe(false)
    expect(canAddCourtesy([{ id: 'p1', qty: 1 }], LIST, 'p1', at(100))).toBe(true)
    // 0 no es un precio: también queda por confirmar
    expect(courtesyExtraPrice({ extra_price_pen: 0 })).toBeNull()
  })

  it('armables A4 (max_free_qty 4): 4 gratis combinando modelos; el 5.º es adicional', () => {
    const four = courtesyQuote([{ id: 'a1', qty: 2 }, { id: 'a2', qty: 2 }], LIST, at(40))
    expect(four).toMatchObject({ ok: true, freeUnits: 4, extraTotalPen: 0 })
    const five = courtesyQuote([{ id: 'a1', qty: 3 }, { id: 'a2', qty: 2 }], LIST, at(40))
    expect(five.freeUnits).toBe(4)
    expect(five.extraTotalPen).toBe(3)
    // un armable sin precio no puede pasar a adicional
    expect(courtesyQuote([{ id: 'a1', qty: 4 }, { id: 'a3', qty: 1 }], LIST, at(40)).problems).toEqual([{ id: 'a3', reason: 'unpriced' }])
  })

  it('precios reales: 2.º póster a S/ 15.00 y armables extra a S/ 3.00; el 5 % de Izipay va sobre productos + adicionales', () => {
    expect(canAddCourtesy([{ id: 'p1', qty: 1 }], LIST, 'p1', at(50))).toBe(true)
    expect(canAddCourtesy([{ id: 'a1', qty: 4 }], LIST, 'a2', at(50))).toBe(true)
    const q = courtesyQuote([{ id: 'p1', qty: 2 }, { id: 'a1', qty: 2 }], LIST, at(50))
    expect(q.lines.find((l) => l.id === 'p1')).toMatchObject({ freeQty: 1, paidQty: 1, extraPen: 15 })
    expect(q.lines.find((l) => l.id === 'a1')).toMatchObject({ freeQty: 0, paidQty: 2, extraPen: 6 })
    expect(q.extraTotalPen).toBe(21)
    const items = [{ product: product(50), variant: null, qty: 1 }]
    expect(orderTotals(items, 'izipay', 'PE', null, 0, q.extraTotalPen)).toMatchObject({ base: 71, paymentFee: 3.55, total: 74.55 })
    expect(orderTotals(items, 'yape-plin', 'PE', null, 0, q.extraTotalPen)).toMatchObject({ base: 71, paymentFee: 0, total: 71 })
  })

  it('la instrucción del carrito ya no dice "Desde la segunda…" (ES/EN en paridad)', () => {
    expect(t('cart.courtesy.hint')).toBe('Elige gratis 1 póster gigante o 4 armables A4.')
    expect(translator('en')('cart.courtesy.hint')).toBe('Pick 1 giant poster or 4 A4 buildables for free.')
    const es = readFileSync('src/shared/i18n/es.js', 'utf8')
    const picker = readFileSync('src/features/cart/CourtesyPicker.jsx', 'utf8')
    for (const text of [es, picker]) expect(text).not.toContain('Desde la segunda, cada unidad tiene costo adicional.')
    expect(picker).not.toContain('courtesies.extraPending')
  })

  it('póster + armables: el póster (que llena la cortesía) va gratis aunque se elija después', () => {
    const q = courtesyQuote([{ id: 'a1', qty: 2 }, { id: 'p1', qty: 1 }], LIST, at(40))
    expect(q.lines.find((l) => l.id === 'p1').freeQty).toBe(1)
    expect(q.lines.find((l) => l.id === 'a1')).toMatchObject({ freeQty: 0, paidQty: 2, extraPen: 6 })
  })

  it('una cortesía inactiva o inventada no se acepta', () => {
    const q = courtesyQuote([{ id: 'zzz', qty: 1 }], LIST, at(100))
    expect(q).toMatchObject({ ok: false, problems: [{ id: 'zzz', reason: 'unavailable' }] })
    expect(courtesyQuote([{ id: 'p1', qty: 1 }], [{ ...POSTER, is_active: false }], at(100)).ok).toBe(false)
  })

  it('sanitizeCourtesyPicks: solo id y cantidad enteros; repetidos se suman y se topan', () => {
    expect(sanitizeCourtesyPicks([
      { id: 'p1', qty: 1, free: true, extra_price_pen: 0 }, { id: 'p1', qty: 2 }, { id: '', qty: 1 }, { id: 'x', qty: 1.5 }, { id: 'y', qty: -1 }, null,
      { id: 'big', qty: 999 },
    ])).toEqual([{ id: 'p1', qty: 3 }, { id: 'big', qty: 20 }])
    expect(sanitizeCourtesyPicks('nope')).toEqual([])
  })

  it('toCourtesyPatch: precio adicional vacío = por confirmar; máximo gratis entero ≥ 1', () => {
    expect(toCourtesyPatch({ extra_price_pen: '', max_free_qty: '1' })).toEqual({ extra_price_pen: null, max_free_qty: 1 })
    expect(toCourtesyPatch({ extra_price_pen: '15,5', max_free_qty: '4' })).toEqual({ extra_price_pen: 15.5, max_free_qty: 4 })
    expect(() => toCourtesyPatch({ extra_price_pen: '-1' })).toThrow(/precio/)
    expect(() => toCourtesyPatch({ max_free_qty: '0' })).toThrow(/Máximo gratis/)
  })
})

describe('Cortesía en el servidor (izipay-create-payment): anti-manipulación', () => {
  const checkout = {
    location: 'lima', deliveryId: 'punto-lima', pickupPoint: 'Real Plaza Centro Cívico', name: 'Ana', email: 'ana@example.com',
    phone: '987654321', acceptedPolicies: true,
  }

  it('del navegador solo viajan ids y cantidades: flags "gratis" y precios se ignoran', () => {
    const parsed = sanitizePaymentRequest({
      lines: [{ code: 'AA0001', qty: 1 }], checkout, currency: 'PEN',
      courtesies: [{ id: 'p1', qty: 3, free: true, freeQty: 3, extra_price_pen: 0, extraPen: 0 }],
    })
    expect(parsed.ok).toBe(true)
    expect(parsed.value.courtesies).toEqual([{ id: 'p1', qty: 3 }])
    // el servidor recalcula con la fila real: 1 gratis + 2 a S/ 15.00
    const q = courtesyQuote(parsed.value.courtesies, [POSTER], { productsPen: 50, minPen: 40 })
    expect(q).toMatchObject({ ok: true, freeUnits: 1, extraTotalPen: 30 })
    // pedidos antiguos (sin cortesías) siguen igual
    expect(sanitizePaymentRequest({ lines: [{ code: 'AA0001', qty: 1 }], checkout }).value.courtesies).toEqual([])
  })

  it('orderAmounts suma los adicionales antes de la comisión, en PEN y en USD', () => {
    const lines = [{ product: product(100), variant: null, qty: 1 }]
    const pen = orderAmounts({ lines, checkout, usdRate: 3.75, currency: 'PEN', courtesyExtraPen: 15 })
    expect(pen).toMatchObject({ subtotal_pen: 100, courtesy_extra_pen: 15, payment_fee: 5.75, total_pen: 120.75, total_charged: 120.75, amount_cents: 12075 })
    const usd = orderAmounts({ lines, checkout, usdRate: 3.75, currency: 'USD', courtesyExtraPen: 15 })
    expect(usd.total_pen).toBe(120.75)
    expect(usd.total_charged).toBe(32.2)
    expect(orderAmounts({ lines, checkout, usdRate: 3.75 }).courtesy_extra_pen).toBe(0)
  })

  it('courtesyDetails: lo validado se guarda en delivery_details (GRATIS y adicional pagado)', () => {
    const q = courtesyQuote([{ id: 'p1', qty: 2 }], [POSTER], { productsPen: 50, minPen: 40 })
    expect(courtesyDetails(q)).toEqual({
      courtesies: [{ id: 'p1', title: 'POSTER A1 - POKÉMON', qty: 2, free_qty: 1, paid_qty: 1, unit_extra_pen: 15, extra_pen: 15 }],
      courtesies_extra_pen: 15,
    })
    expect(courtesyDetails(courtesyQuote([], [POSTER], { productsPen: 50, minPen: 40 }))).toEqual({})
  })

  it('la Edge Function lee el mínimo y las cortesías activas de la base y rechaza lo inválido', () => {
    const fn = readFileSync('supabase/functions/izipay-create-payment/index.ts', 'utf8')
    expect(fn).toContain('courtesy_min_purchase_pen')
    expect(fn).toMatch(/from\('courtesies'\)\.select\(COURTESY_COLUMNS\)\.eq\('is_active', true\)\.in\('id', courtesyIds\)/)
    expect(fn).toContain("const COURTESY_COLUMNS = 'id, title_es, title_en, extra_price_pen, max_free_qty, is_active'")
    expect(fn).toMatch(/courtesyQuote\(courtesyPicks, courtesiesRes\.data \?\? \[\], \{\s*productsPen: priced\.subtotalPen,\s*minPen: courtesyMinPen\(settingsRes\.data\),/)
    expect(fn).toContain("error: 'courtesy_invalid'")
    expect(fn).toContain('courtesyExtraPen: courtesy.extraTotalPen')
    expect(fn).toContain('...courtesyDetails(courtesy)')
    // el cupón y la orden se validan antes de crearla: la cortesía también
    expect(fn.indexOf("error: 'courtesy_invalid'")).toBeLessThan(fn.indexOf(".from('orders')"))
  })
})

describe('Cortesía en WhatsApp y en /admin/pedidos', () => {
  const order = (courtesy, paymentId = 'transferencia') => buildOrderMessage({
    lines: [{ product: product(50), variant: null, qty: 1 }], location: 'lima', deliveryId: 'punto-lima', pickupPoint: 'Real Plaza Centro Cívico',
    paymentId, name: 'Ana', phone: '987654321', acceptedPolicies: true, courtesy,
  })

  it('el mensaje dice qué es GRATIS y qué es adicional pagado, y suma el adicional al total', () => {
    const text = order(courtesyQuote([{ id: 'p1', qty: 2 }], [POSTER], { productsPen: 50, minPen: 40 }))
    expect(text).toContain('*Cortesías:*\n- POSTER A1 - POKÉMON (x1) — GRATIS\n- POSTER A1 - POKÉMON (x1) — Adicional pagado S/ 15.00 c/u = S/ 15.00')
    expect(text).toContain('*Cortesías adicionales:* S/ 15.00')
    expect(text).toContain('*Total:* S/ 65.00')
    const free = order(courtesyQuote([{ id: 'p1', qty: 1 }], [POSTER], { productsPen: 50, minPen: 40 }))
    expect(free).toContain('— GRATIS')
    expect(free).toContain('*Total:* S/ 50.00')
    expect(order(null)).not.toContain('Cortesías')
  })

  const base = {
    order_code: 'VV-2026-0100', customer_name: 'Ana', customer_phone: '+51987654321', customer_email: 'ana@example.com', delivery_method: 'olva',
    subtotal_pen: '100.00', shipping_pen: '0.00', discount_pen: '0.00', total_pen: '120.75',
  }

  it('/admin/pedidos y "Copiar envío" muestran las cortesías; los pedidos antiguos no cambian', () => {
    const details = {
      location: 'lima', province: 'Lima', city: 'Surco', address: 'Av. Primavera', address_number: '123',
      courtesies: [{ id: 'p1', title: 'POSTER A1 - POKÉMON', qty: 2, free_qty: 1, paid_qty: 1, unit_extra_pen: 15, extra_pen: 15 }],
      courtesies_extra_pen: 15, payment_fee: 5.75, payment_fee_pct: 5,
    }
    const o = { ...base, delivery_details: details }
    expect(courtesiesText(t, details)).toBe('POSTER A1 - POKÉMON: 1 × GRATIS + 1 × adicional S/ 15.00')
    expect(deliveryRows(t, o).at(-1)).toMatchObject({ key: 'courtesies', label: 'Cortesías' })
    expect(shippingBlock(t, o)).toContain('Cortesías: POSTER A1 - POKÉMON: 1 × GRATIS + 1 × adicional S/ 15.00')
    expect(amountBreakdown(t, o)).toContain('Cortesías adicionales S/ 15.00')
    expect(amountBreakdown(t, o)).toContain('S/ 120.75')
    // ninguna clave de cortesías se cuela como dato desconocido
    expect(deliveryRows(t, o).map((r) => r.key)).not.toContain('courtesies_extra_pen')

    const old = { ...base, total_pen: '100.00', delivery_details: { location: 'lima', city: 'Surco', address: 'Av. Primavera' } }
    expect(courtesiesText(t, old.delivery_details)).toBe('')
    expect(shippingBlock(t, old)).not.toContain('Cortesías')
    expect(amountBreakdown(t, old)).not.toContain('Cortesías')
  })
})
