import {
  MAX_QTY_PER_LINE,
  actionForStatus,
  chargedAmount,
  createPaymentBody,
  deliveryDetails,
  orderAmounts,
  paymentFeeDetails,
  parseKrAnswer,
  priceLines,
  sanitizePaymentRequest,
  toCents,
} from '../../src/shared/izipay.js'
import { orderTotals } from '../../src/shared/orderTotals.js'
import { checkoutProblems, isValidEmail, isValidPhone, normalizePhone, paymentMethodsFor } from '../../src/shared/checkoutRules.js'
import { couponDiscount } from '../../src/shared/whatsapp.js'

const product = (over = {}) => ({
  id: `id-${over.code ?? 'DB1082'}`,
  code: 'DB1082',
  title: 'Dragon Ball Z 3 álbum',
  price: 250,
  discount_percent: 0,
  variants: [],
  stock: 1,
  is_preorder: false,
  status: 'published',
  ...over,
})

const CHECKOUT = {
  location: 'lima',
  country: '',
  deliveryId: 'punto-lima',
  pickupPoint: 'Real Plaza Centro Cívico',
  name: 'Ana Torres',
  email: 'ana@example.com',
  phone: '+51 999 888 777',
  city: '',
  acceptedPolicies: true,
}

const RATES = [
  { country_code: 'US', country_name_es: 'Estados Unidos', country_name_en: 'United States', zone: 1, is_active: true },
  { country_code: 'CL', country_name_es: 'Chile', country_name_en: 'Chile', zone: 1, is_active: false },
]
// tramo 1.0 kg del tarifario oficial (numeric llega como texto)
const ZONE_RATES = [{ weight_kg: '1.0', zone_1_usd: '49.88', zone_2_usd: '58.20', zone_3_usd: '67.01', zone_4_usd: '77.37' }]

describe('montos para Izipay', () => {
  it('toCents redondea a céntimos enteros sin errores de coma flotante', () => {
    expect(toCents(0.1 + 0.2)).toBe(30)
    expect(toCents(19.99)).toBe(1999)
    expect(toCents(1.005)).toBe(101)
    expect(toCents(250)).toBe(25000)
  })

  it('chargedAmount convierte a USD con el tipo de cambio y deja PEN igual', () => {
    expect(chargedAmount(100, 'PEN', 3.75)).toBe(100)
    expect(chargedAmount(100, 'USD', 3.75)).toBe(26.67)
    // tipo de cambio inválido → el default de la tienda (3.75)
    expect(chargedAmount(375, 'USD', 0)).toBe(100)
  })
})

describe('sanitizePaymentRequest', () => {
  const valid = { lines: [{ code: 'DB1082', variant: null, qty: 1 }], checkout: CHECKOUT, currency: 'PEN' }

  it('acepta un pedido completo, fuerza Izipay y normaliza el contacto', () => {
    const r = sanitizePaymentRequest({ ...valid, checkout: { ...CHECKOUT, email: '  ANA@Example.com ', paymentId: 'efectivo' } })
    expect(r.ok).toBe(true)
    expect(r.value.checkout.paymentId).toBe('izipay')
    expect(r.value.checkout.email).toBe('ana@example.com')
    expect(r.value.checkout.phone).toBe('+51999888777')
    expect(r.value.currency).toBe('PEN')
  })

  it('ignora cualquier monto que mande el navegador', () => {
    const r = sanitizePaymentRequest({ ...valid, total: 1, amount: 1, lines: [{ code: 'DB1082', qty: 1, price: 0.01 }] })
    expect(r.ok).toBe(true)
    expect(r.value).not.toHaveProperty('total')
    expect(r.value.lines).toEqual([{ code: 'DB1082', variant: null, qty: 1 }])
  })

  it('une líneas repetidas y descarta cantidades inválidas', () => {
    const r = sanitizePaymentRequest({
      ...valid,
      lines: [{ code: 'A', qty: 1 }, { code: 'A', qty: 2 }, { code: 'B', qty: 0 }, { code: 'C', qty: 1.5 }, { code: 'D', qty: 500 }],
    })
    expect(r.value.lines).toEqual([{ code: 'A', variant: null, qty: 3 }])
    expect(MAX_QTY_PER_LINE).toBe(99)
  })

  it('rechaza datos faltantes con las mismas claves del formulario', () => {
    const r = sanitizePaymentRequest({ lines: [], checkout: { ...CHECKOUT, email: 'no', phone: '12', acceptedPolicies: false } })
    expect(r.ok).toBe(false)
    expect(r.errors).toEqual(expect.arrayContaining(['missing.items', 'missing.email', 'missing.phone', 'missing.policies']))
  })

  it('rechaza entregas que no corresponden a la ubicación y puntos inventados', () => {
    expect(sanitizePaymentRequest({ ...valid, checkout: { ...CHECKOUT, deliveryId: 'dhl' } }).errors).toContain('missing.delivery')
    expect(sanitizePaymentRequest({ ...valid, checkout: { ...CHECKOUT, pickupPoint: 'Mi casa' } }).errors).toContain('missing.pickup')
    expect(sanitizePaymentRequest({ ...valid, checkout: { ...CHECKOUT, location: 'marte' } }).errors).toContain('missing.location')
  })

  it('una moneda desconocida cae a PEN y el cupón se normaliza', () => {
    const r = sanitizePaymentRequest({ ...valid, currency: 'EUR', couponCode: ' fijo 20 ' })
    expect(r.value.currency).toBe('PEN')
    expect(r.value.couponCode).toBe('FIJO20')
  })
})

describe('priceLines: precios reales desde public.products', () => {
  it('usa el precio de la base con descuento y versión, y arma el snapshot', () => {
    const products = [
      product({ code: 'DB1082', price: 250, discount_percent: 10 }),
      product({ code: 'VR1111', price: 50, stock: 5, variants: [{ label: 'Tapa dura', price: 80 }] }),
    ]
    const r = priceLines([{ code: 'DB1082', variant: null, qty: 1 }, { code: 'VR1111', variant: 'Tapa dura', qty: 2 }], products)
    expect(r.ok).toBe(true)
    expect(r.subtotalPen).toBe(225 + 160)
    expect(r.snapshot).toEqual([
      { product_id: 'id-DB1082', code: 'DB1082', title: 'Dragon Ball Z 3 álbum', version: null, qty: 1, unit_price_pen: 225, is_preorder: false },
      { product_id: 'id-VR1111', code: 'VR1111', title: 'Dragon Ball Z 3 álbum', version: 'Tapa dura', qty: 2, unit_price_pen: 80, is_preorder: false },
    ])
  })

  it('rechaza vendidos, ocultos, borradores, sin precio y cantidades sobre el stock', () => {
    const products = [
      product({ code: 'S', status: 'sold' }),
      product({ code: 'H', status: 'hidden' }),
      product({ code: 'D', status: 'draft' }),
      product({ code: 'P', is_preorder: true, price: null }),
      product({ code: 'K', stock: 2 }),
    ]
    const r = priceLines([
      { code: 'S', qty: 1 }, { code: 'H', qty: 1 }, { code: 'D', qty: 1 }, { code: 'P', qty: 1 }, { code: 'K', qty: 3 }, { code: 'X', qty: 1 },
    ], products)
    expect(r.ok).toBe(false)
    expect(r.problems).toEqual([
      { code: 'S', reason: 'sold' },
      { code: 'H', reason: 'unavailable' },
      { code: 'D', reason: 'unavailable' },
      { code: 'P', reason: 'no_price' },
      { code: 'X', reason: 'unavailable' },
      { code: 'K', reason: 'stock', available: 2 },
    ])
  })

  it('suma las versiones del mismo producto contra un solo stock', () => {
    const products = [product({ code: 'V', stock: 2, variants: [{ label: 'A', price: 10 }, { label: 'B', price: 12 }] })]
    const r = priceLines([{ code: 'V', variant: 'A', qty: 1 }, { code: 'V', variant: 'B', qty: 2 }], products)
    expect(r).toEqual({ ok: false, problems: [{ code: 'V', reason: 'stock', available: 2 }] })
  })

  it('las preventas con precio no tienen tope de stock', () => {
    const r = priceLines([{ code: 'P', qty: 7 }], [product({ code: 'P', is_preorder: true, price: 100, stock: 1 })])
    expect(r.ok).toBe(true)
    expect(r.snapshot[0].is_preorder).toBe(true)
  })
})

describe('orderAmounts: mismas reglas que el carrito', () => {
  const lines = [{ product: product({ price: 250 }), variant: null, qty: 1 }, { product: product({ code: 'B', price: 50, stock: 3 }), variant: null, qty: 2 }]

  it('sin cupón ni envío: el total es el subtotal más la comisión de tarjeta', () => {
    const a = orderAmounts({ lines, checkout: CHECKOUT, usdRate: 3.75 })
    expect(a).toMatchObject({ subtotal_pen: 350, shipping_pen: 0, discount_pen: 0, payment_fee: 17.5, payment_fee_pct: 5, total_pen: 367.5, total_charged: 367.5, amount_cents: 36750, currency: 'PEN', coupon_code: null })
  })

  it('cupón y DHL Emprende (peso × zona + Fuel + IGV): igual que orderTotals del carrito', () => {
    const checkout = { ...CHECKOUT, location: 'extranjero', country: 'US', deliveryId: 'dhl', pickupPoint: '', city: 'Miami' }
    const coupon = { code: 'FIJO20', discountPen: 20 }
    // 3 álbumes sin peso cargado × 0.35 kg = 1.05 kg → tramo 1.5 kg; solo hay tramo 1.0 → sin tarifa
    expect(orderAmounts({ lines, checkout, rateRows: RATES, zoneRateRows: ZONE_RATES, usdRate: 3.75 }).shipping).toBe(null)
    const light = lines.map((l) => ({ ...l, product: { ...l.product, weight: '300 g' } })) // 0.90 kg → tramo 1.0
    const a = orderAmounts({ lines: light, checkout, rateRows: RATES, zoneRateRows: ZONE_RATES, usdRate: 3.75, coupon, currency: 'PEN' })
    // 49.88 × 1.43 × 1.18 = 84.17 USD → × 3.75 = S/ 315.64
    const cart = orderTotals(light, 'izipay', 'US', coupon, 315.64)
    expect(a.total_pen).toBe(cart.total)
    expect(a).toMatchObject({ subtotal_pen: 350, discount_pen: 20, shipping_pen: 315.64, payment_fee: 32.28, total_pen: 677.92, amount_cents: 67792, coupon_code: 'FIJO20' })
    expect(a.shipping).toMatchObject({ code: 'US', zone: 1, totalWeightKg: 0.9, billedWeightKg: 1, totalUsd: 84.17, pricePen: 315.64 })
    expect(deliveryDetails(checkout, a.shipping).dhl).toMatchObject({ country: 'US', zone: 1, billed_weight_kg: 1, total_usd: 84.17, price_pen: 315.64 })
  })

  it('más de 25 kg: marca carga pesada y no suma envío (la Edge Function no cobra)', () => {
    const checkout = { ...CHECKOUT, location: 'extranjero', country: 'US', deliveryId: 'dhl', pickupPoint: '', city: 'Miami' }
    const heavy = [{ product: product({ price: 250, weight: '26 kg' }), variant: null, qty: 1 }]
    const a = orderAmounts({ lines: heavy, checkout, rateRows: RATES, zoneRateRows: ZONE_RATES, usdRate: 3.75 })
    expect(a.shipping).toMatchObject({ exceedsMaxWeight: true, totalWeightKg: 26, pricePen: null })
    expect(a.shipping_pen).toBe(0)
    expect(deliveryDetails(checkout, a.shipping).dhl).toBeUndefined()
  })

  it('en USD cobra el total convertido con el tipo de cambio de la tienda', () => {
    const a = orderAmounts({ lines, checkout: CHECKOUT, usdRate: '3.5000', currency: 'USD' })
    expect(a).toMatchObject({ payment_fee: 17.5, total_pen: 367.5, total_charged: 105, amount_cents: 10500, currency: 'USD', exchange_rate: 3.5 })
  })

  it('un destino DHL inactivo u "Otro país" no suma envío (se cotiza aparte)', () => {
    const checkout = { ...CHECKOUT, location: 'extranjero', country: 'CL', deliveryId: 'dhl', pickupPoint: '', city: 'Santiago' }
    expect(orderAmounts({ lines, checkout, rateRows: RATES, zoneRateRows: ZONE_RATES, usdRate: 3.75 }).shipping_pen).toBe(0)
  })

  it('el cupón nunca deja el total negativo ni se registra si no descuenta', () => {
    const a = orderAmounts({ lines, checkout: CHECKOUT, usdRate: 3.75, coupon: { code: 'TODO', discountPen: 9999 } })
    expect(a.discount_pen).toBe(350)
    expect(a.total_pen).toBe(0)
    expect(a.amount_cents).toBe(0)
    expect(orderAmounts({ lines, checkout: CHECKOUT, usdRate: 3.75, coupon: { code: 'CERO', discountPen: 0 } }).coupon_code).toBe(null)
  })

  it('couponDiscount sigue disponible desde whatsapp.js (mismo módulo compartido)', () => {
    expect(couponDiscount({ code: 'X', discountPen: 30 }, 20)).toBe(20)
  })
})

describe('CreatePayment y respuesta de Izipay', () => {
  it('arma el cuerpo con céntimos, moneda, orderId y correo', () => {
    const amounts = orderAmounts({ lines: [{ product: product(), variant: null, qty: 1 }], checkout: CHECKOUT, usdRate: 3.75 })
    const body = createPaymentBody({ amounts, orderCode: 'VV-2026-0001', checkout: { ...CHECKOUT, phone: '+51999888777' }, ipnTargetUrl: 'https://x.supabase.co/functions/v1/izipay-webhook' })
    expect(body).toMatchObject({
      amount: 26250,
      currency: 'PEN',
      orderId: 'VV-2026-0001',
      customer: { email: 'ana@example.com', billingDetails: { firstName: 'Ana Torres', cellPhoneNumber: '+51999888777' } },
      ipnTargetUrl: 'https://x.supabase.co/functions/v1/izipay-webhook',
    })
    expect(Number.isInteger(body.amount)).toBe(true)
  })

  it('paymentFeeDetails guarda monto y porcentaje, o nada si no hubo comisión', () => {
    expect(paymentFeeDetails({ payment_fee: 30.36, payment_fee_pct: 5 })).toEqual({ payment_fee: 30.36, payment_fee_pct: 5 })
    expect(paymentFeeDetails({ payment_fee: 0, payment_fee_pct: 0 })).toEqual({})
  })

  it('deliveryDetails guarda punto, ciudad, país y tarifa DHL', () => {
    expect(deliveryDetails(CHECKOUT, null)).toEqual({ location: 'lima', pickup_point: 'Real Plaza Centro Cívico' })
    expect(deliveryDetails({ location: 'extranjero', country: 'US', city: 'Miami' }, { code: 'US', name_es: 'Estados Unidos', pricePen: 240 }))
      .toEqual({ location: 'extranjero', city: 'Miami', country: 'US', dhl: { country: 'US', name_es: 'Estados Unidos', price_pen: 240 } })
  })

  it('parseKrAnswer lee pedido, monto, moneda y transacción', () => {
    const info = parseKrAnswer(JSON.stringify({
      orderStatus: 'PAID',
      orderDetails: { orderId: 'VV-2026-0007', orderTotalAmount: 25000, orderCurrency: 'PEN' },
      transactions: [{ uuid: 'abc123', detailedStatus: 'AUTHORISED', transactionDetails: { cardDetails: { legacyTransId: '912345' } } }],
    }))
    expect(info).toEqual({ orderStatus: 'PAID', orderCode: 'VV-2026-0007', amountCents: 25000, currency: 'PEN', transactionId: '912345', uuid: 'abc123', rawStatus: 'AUTHORISED' })
  })

  it('actionForStatus: PAID confirma, UNPAID/ABANDONED liberan, el resto espera', () => {
    expect(actionForStatus('PAID')).toBe('confirm')
    expect(actionForStatus('UNPAID')).toBe('failed')
    expect(actionForStatus('ABANDONED')).toBe('cancelled')
    expect(actionForStatus('RUNNING')).toBe('wait')
    expect(actionForStatus('PARTIALLY_PAID')).toBe('wait')
  })
})

describe('checkout con Izipay', () => {
  it('Izipay se ofrece primero en todas las ubicaciones', () => {
    for (const [loc, del] of [['lima', 'punto-lima'], ['provincias', 'olva'], ['extranjero', 'dhl']]) {
      expect(paymentMethodsFor(loc, del)[0].id).toBe('izipay')
    }
  })

  it('el correo es obligatorio solo al pagar en línea; el celular, siempre', () => {
    const base = { ...CHECKOUT, email: '', phone: '' }
    expect(checkoutProblems({ ...base, paymentId: 'yape-plin' })).toEqual(['missing.phone'])
    expect(checkoutProblems({ ...base, paymentId: 'yape-plin', phone: '987654321' })).toEqual([])
    expect(checkoutProblems({ ...base, paymentId: 'izipay' })).toEqual(['missing.phone', 'missing.email'])
    expect(checkoutProblems({ ...base, paymentId: 'izipay', email: 'a@b.pe', phone: '987654321' })).toEqual([])
  })

  it('sanitize acepta los datos para el courier del destino y deliveryDetails los guarda', () => {
    const body = {
      lines: [{ code: 'DB1082', qty: 1 }],
      checkout: {
        location: 'provincias', deliveryId: 'olva', name: 'Rosa', email: 'rosa@example.com', phone: '987654321',
        city: 'Arequipa / Arequipa / Cayma', agencyMode: 'domicilio', address: 'Calle Mercaderes 200', agency: 'ignorada',
        docId: '45678912', postalCode: '04001', acceptedPolicies: true,
      },
    }
    const parsed = sanitizePaymentRequest(body)
    expect(parsed.ok).toBe(true)
    expect(parsed.value.checkout).toMatchObject({ city: 'Arequipa / Arequipa / Cayma', agencyMode: 'domicilio', address: 'Calle Mercaderes 200', docId: '45678912' })
    expect(parsed.value.checkout.agency).toBeUndefined()
    expect(deliveryDetails(parsed.value.checkout, null)).toEqual({
      location: 'provincias', city: 'Arequipa / Arequipa / Cayma', agency_mode: 'domicilio', address: 'Calle Mercaderes 200', dni: '45678912',
    })
  })

  it('sanitize rechaza DHL sin dirección ni código postal, y Provincias sin DNI', () => {
    const lines = [{ code: 'DB1082', qty: 1 }]
    const base = { name: 'Ana', email: 'ana@example.com', phone: '987654321', acceptedPolicies: true }
    const dhl = sanitizePaymentRequest({ lines, checkout: { ...base, location: 'extranjero', deliveryId: 'dhl', country: 'US', city: 'Miami' } })
    expect(dhl).toEqual({ ok: false, errors: ['missing.address', 'missing.postalCode', 'missing.documentType', 'missing.documentNumber'] })
    const prov = sanitizePaymentRequest({ lines, checkout: { ...base, location: 'provincias', deliveryId: 'shalom', city: 'Cusco', agencyMode: 'agencia', agency: 'Shalom Centro' } })
    expect(prov).toEqual({ ok: false, errors: ['missing.docId'] })
  })

  it('el servidor rechaza Shalom a domicilio y guarda agencia y DNI cuando es recojo', () => {
    const lines = [{ code: 'DB1082', qty: 1 }]
    const checkout = {
      name: 'Ana', email: 'ana@example.com', phone: '987654321', acceptedPolicies: true, location: 'provincias', deliveryId: 'shalom',
      city: 'Cusco / Cusco / Wanchaq', agency: 'Shalom Av. Sol', address: 'Calle Falsa 123', docId: '45678912',
    }
    for (const agencyMode of ['domicilio', 'home', undefined]) {
      expect(sanitizePaymentRequest({ lines, checkout: { ...checkout, agencyMode } })).toEqual({ ok: false, errors: ['missing.agencyMode'] })
    }
    const ok = sanitizePaymentRequest({ lines, checkout: { ...checkout, agencyMode: 'agencia' } })
    expect(deliveryDetails(ok.value.checkout, null)).toEqual({
      location: 'provincias', city: 'Cusco / Cusco / Wanchaq', agency_mode: 'agencia', agency: 'Shalom Av. Sol', dni: '45678912',
    })
  })

  it('Shalom en Lima: el servidor rechaza domicilio y guarda distrito, agencia y DNI', () => {
    const lines = [{ code: 'DB1082', qty: 1 }]
    const checkout = {
      name: 'Ana', email: 'ana@example.com', phone: '987654321', acceptedPolicies: true, location: 'lima', deliveryId: 'shalom',
      city: 'Los Olivos', agency: 'Shalom Los Olivos', address: 'Av. Falsa 123', docId: '45678912',
    }
    for (const agencyMode of ['domicilio', 'home', undefined]) {
      expect(sanitizePaymentRequest({ lines, checkout: { ...checkout, agencyMode } })).toEqual({ ok: false, errors: ['missing.agencyMode'] })
    }
    const ok = sanitizePaymentRequest({ lines, checkout: { ...checkout, agencyMode: 'agencia' } })
    expect(deliveryDetails(ok.value.checkout, null)).toEqual({
      location: 'lima', city: 'Los Olivos', agency_mode: 'agencia', agency: 'Shalom Los Olivos', dni: '45678912',
    })
  })

  it('DHL: deliveryDetails guarda dirección, referencia y código postal', () => {
    const parsed = sanitizePaymentRequest({
      lines: [{ code: 'DB1082', qty: 1 }],
      checkout: {
        location: 'extranjero', deliveryId: 'dhl', country: 'us', name: 'John', email: 'john@example.com', phone: '+1 305 555 0101',
        city: 'Miami, FL', address: '100 Biscayne Blvd, Apt 12B', reference: 'Front desk', postalCode: '33132', acceptedPolicies: true,
        documentType: 'other', documentTypeOther: ' Driver  license ', documentNumber: 'd-123 4567',
      },
    })
    expect(deliveryDetails(parsed.value.checkout, null)).toEqual({
      location: 'extranjero', city: 'Miami, FL', country: 'US', address: '100 Biscayne Blvd, Apt 12B', reference: 'Front desk', postal_code: '33132',
      document_type: 'other', document_type_other: 'Driver license', document_number: 'D1234567',
    })
  })

  it('Lima y Callao: el servidor exige distrito de la lista y guarda la dirección desglosada', () => {
    const lines = [{ code: 'DB1082', qty: 1 }]
    const checkout = {
      name: 'Ana', email: 'ana@example.com', phone: '987654321', acceptedPolicies: true, location: 'lima', deliveryId: 'motorizado-indrive',
      province: 'Callao', city: 'La Punta', address: 'Jr. Bolognesi', addressNumber: '345', addressUnit: 'Dpto. 401', reference: 'Frente al malecón',
      documentType: 'passport', documentNumber: 'NOAPLICA',
    }
    const ok = sanitizePaymentRequest({ lines, checkout })
    expect(deliveryDetails(ok.value.checkout, null)).toEqual({
      location: 'lima', province: 'Callao', city: 'La Punta', address: 'Jr. Bolognesi', address_number: '345', address_unit: 'Dpto. 401', reference: 'Frente al malecón',
    })
    expect(sanitizePaymentRequest({ lines, checkout: { ...checkout, city: 'Miraflores' } })).toEqual({ ok: false, errors: ['missing.district'] })
    expect(sanitizePaymentRequest({ lines, checkout: { ...checkout, province: 'Cusco', addressNumber: '' } }))
      .toEqual({ ok: false, errors: ['missing.province', 'missing.district', 'missing.addressNumber'] })
  })

  it('DHL guarda el peso estimado aunque el país no tenga tarifa (a cotizar); en Perú no se guarda peso', () => {
    const checkout = { ...CHECKOUT, location: 'extranjero', country: 'OTHER', deliveryId: 'dhl', pickupPoint: '', city: 'Lugano', address: 'Via Nassa 1', postalCode: '6900' }
    const twoBooks = [{ product: product({ price: 50, weight: '0.5 kg' }), variant: null, qty: 2 }]
    const a = orderAmounts({ lines: twoBooks, checkout, rateRows: RATES, zoneRateRows: ZONE_RATES, usdRate: 3.75 })
    expect(a.shipping).toBeNull()
    expect(deliveryDetails(checkout, a.shipping, a.weight_kg)).toMatchObject({ address: 'Via Nassa 1', postal_code: '6900', weight_kg: 1 })
    const lima = orderAmounts({ lines: twoBooks, checkout: CHECKOUT, usdRate: 3.75 })
    expect(deliveryDetails(CHECKOUT, lima.shipping, lima.weight_kg)).not.toHaveProperty('weight_kg')
  })

  it('valida correos y teléfonos', () => {
    expect(isValidEmail('ana@example.com')).toBe(true)
    expect(isValidEmail('ana@example')).toBe(false)
    expect(isValidEmail('a b@c.pe')).toBe(false)
    expect(normalizePhone(' +51 (999) 888-777 ')).toBe('+51999888777')
    expect(isValidPhone('987 654 321')).toBe(true)
    expect(isValidPhone('12345')).toBe(false)
    expect(isValidPhone('+1234567890123456789012')).toBe(false)
  })
})
