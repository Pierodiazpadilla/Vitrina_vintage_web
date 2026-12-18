import {
  LOCATIONS, DELIVERY_OPTIONS, PAYMENT_METHODS, PICKUP_POINTS, deliveryOptionsFor, paymentMethodsFor,
  COUNTRIES, isAmericas, checkoutProblems, shippingFieldsFor, shippingData, agencyModesFor, isValidDocId, isValidPostalCode,
} from '../../src/shared/checkoutRules.js'

describe('checkout rules', () => {
  it('has the three locations', () => {
    expect(LOCATIONS).toEqual(['lima', 'provincias', 'extranjero'])
  })

  it('delivery options per location', () => {
    expect(deliveryOptionsFor('lima').map((d) => d.id)).toEqual(['punto-lima', 'motorizado-indrive', 'motorizado-propio', 'olva', 'shalom'])
    expect(deliveryOptionsFor('provincias').map((d) => d.id)).toEqual(['olva', 'shalom'])
    expect(deliveryOptionsFor('extranjero').map((d) => d.id)).toEqual(['dhl'])
    expect(deliveryOptionsFor('marte')).toEqual([])
  })

  it('free pickup lists the meeting points from the policies', () => {
    const punto = DELIVERY_OPTIONS.find((d) => d.id === 'punto-lima')
    expect(punto.pickupPoints).toBe(PICKUP_POINTS)
    expect(PICKUP_POINTS.join(' ')).toMatch(/Real Plaza Centro Cívico/)
    expect(PICKUP_POINTS.join(' ')).toMatch(/Naranjal/)
    expect(PICKUP_POINTS.join(' ')).toMatch(/Canaval y Moreyra/)
    expect(PICKUP_POINTS.join(' ')).toMatch(/Canta Callao/)
  })

  it('cash on delivery only with free pickup in Lima', () => {
    expect(paymentMethodsFor('lima', 'punto-lima').map((m) => m.id)).toContain('efectivo')
    expect(paymentMethodsFor('lima', 'olva').map((m) => m.id)).not.toContain('efectivo')
    expect(paymentMethodsFor('lima', 'motorizado-indrive').map((m) => m.id)).not.toContain('efectivo')
    expect(paymentMethodsFor('provincias', 'shalom').map((m) => m.id)).not.toContain('efectivo')
  })

  it('Lima con punto de encuentro: Izipay + Yape / Plin, transferencia y efectivo', () => {
    expect(paymentMethodsFor('lima', 'punto-lima').map((m) => m.id)).toEqual(['izipay', 'yape-plin', 'transferencia', 'efectivo'])
  })

  it('Provincias: Izipay + Yape / Plin y transferencia (sin Mercado Pago)', () => {
    expect(paymentMethodsFor('provincias', 'olva').map((m) => m.id)).toEqual(['izipay', 'yape-plin', 'transferencia'])
    expect(PAYMENT_METHODS.map((m) => m.id)).not.toContain('mercadopago')
  })

  it('Extranjero: Izipay + PayPal y Western Union / MoneyGram', () => {
    expect(paymentMethodsFor('extranjero', 'dhl').map((m) => m.id)).toEqual(['izipay', 'paypal', 'wu-mg'])
  })

  it('every payment method has a label', () => {
    for (const m of PAYMENT_METHODS) expect(m.label).toBeTruthy()
  })

  it('re-exports the country helpers', () => {
    expect(COUNTRIES.length).toBeGreaterThan(12)
    expect(isAmericas('CL')).toBe(true)
    expect(isAmericas('IT')).toBe(false)
  })
})

describe('datos de envío por destino', () => {
  const contact = { name: 'Ana Torres', phone: '987 654 321', email: 'ana@example.com', paymentId: 'izipay', acceptedPolicies: true }

  it('qué campos pide cada destino', () => {
    expect(shippingFieldsFor({ location: 'lima', deliveryId: 'punto-lima' })).toEqual({ required: [], optional: [] })
    expect(shippingFieldsFor({ location: 'lima', deliveryId: 'motorizado-propio' })).toEqual({ required: [], optional: [] })
    expect(shippingFieldsFor({ location: 'lima', deliveryId: 'motorizado-indrive' }).required).toEqual(['city', 'address'])
    expect(shippingFieldsFor({ location: 'lima', deliveryId: 'olva' }).required).toEqual(['city', 'address', 'docId'])
    expect(shippingFieldsFor({ location: 'provincias', deliveryId: 'shalom', agencyMode: 'agencia' }).required).toEqual(['city', 'agencyMode', 'agency', 'docId'])
    expect(shippingFieldsFor({ location: 'provincias', deliveryId: 'olva', agencyMode: 'domicilio' }).required).toEqual(['city', 'agencyMode', 'address', 'docId'])
    expect(shippingFieldsFor({ location: 'extranjero', deliveryId: 'dhl' })).toEqual({ required: ['city', 'address', 'postalCode'], optional: ['reference'] })
  })

  it('celular siempre obligatorio; correo obligatorio con Izipay y opcional (pero válido) por WhatsApp', () => {
    const lima = { ...contact, location: 'lima', deliveryId: 'punto-lima', pickupPoint: PICKUP_POINTS[0] }
    expect(checkoutProblems(lima)).toEqual([])
    expect(checkoutProblems({ ...lima, phone: '' })).toEqual(['missing.phone'])
    expect(checkoutProblems({ ...lima, email: '' })).toEqual(['missing.email'])
    expect(checkoutProblems({ ...lima, paymentId: 'yape-plin', email: '' })).toEqual([])
    expect(checkoutProblems({ ...lima, paymentId: 'yape-plin', email: 'ana@' })).toEqual(['missing.email'])
    expect(checkoutProblems({ ...lima, paymentId: 'yape-plin', phone: '' })).toEqual(['missing.phone'])
  })

  it('Lima: motorizado propio sin dirección; InDrive pide distrito y dirección; Olva además DNI', () => {
    expect(checkoutProblems({ ...contact, location: 'lima', deliveryId: 'motorizado-propio' })).toEqual([])
    expect(checkoutProblems({ ...contact, location: 'lima', deliveryId: 'motorizado-indrive' })).toEqual(['missing.district', 'missing.address'])
    expect(checkoutProblems({ ...contact, location: 'lima', deliveryId: 'olva', city: 'Surco', address: 'Av. Primavera 123' })).toEqual(['missing.docId'])
    expect(checkoutProblems({ ...contact, location: 'lima', deliveryId: 'olva', city: 'Surco', address: 'Av. Primavera 123', docId: '45678912' })).toEqual([])
  })

  it('Provincias: Departamento / Provincia / Distrito, DNI / CE y agencia o dirección según la modalidad', () => {
    const base = { ...contact, location: 'provincias', deliveryId: 'olva', agencyMode: 'agencia' }
    expect(checkoutProblems(base)).toEqual(['missing.region', 'missing.agency', 'missing.docId'])
    const agencia = { ...base, city: 'Arequipa / Arequipa / Cayma', agency: 'Olva Av. Ejército', docId: '45678912' }
    expect(checkoutProblems(agencia)).toEqual([])
    expect(checkoutProblems({ ...agencia, agencyMode: 'domicilio' })).toEqual(['missing.address'])
    expect(checkoutProblems({ ...agencia, agencyMode: 'domicilio', address: 'Calle Mercaderes 200' })).toEqual([])
    expect(checkoutProblems({ ...agencia, docId: '1234' })).toEqual(['missing.docId'])
  })

  it('Shalom solo permite recojo en agencia; Olva, agencia o domicilio', () => {
    expect(agencyModesFor('shalom')).toEqual(['agencia'])
    expect(agencyModesFor('olva')).toEqual(['agencia', 'domicilio'])
    const shalom = {
      ...contact, location: 'provincias', deliveryId: 'shalom', agencyMode: 'agencia',
      city: 'Arequipa / Arequipa / Cayma', agency: 'Shalom Av. Ejército', address: 'Calle Mercaderes 200', docId: '45678912',
    }
    expect(checkoutProblems(shalom)).toEqual([])
    expect(checkoutProblems({ ...shalom, agencyMode: 'domicilio' })).toEqual(['missing.agencyMode'])
    expect(checkoutProblems({ ...shalom, agencyMode: 'home' })).toEqual(['missing.agencyMode'])
    expect(checkoutProblems({ ...shalom, agency: '' })).toEqual(['missing.agency'])
    expect(shippingFieldsFor({ ...shalom, agencyMode: 'domicilio' }).required).not.toContain('address')
    expect(checkoutProblems({ ...shalom, deliveryId: 'olva', agencyMode: 'domicilio' })).toEqual([])
  })

  it('Shalom en Lima: distrito, agencia y DNI / CE; rechaza domicilio', () => {
    const base = { ...contact, location: 'lima', deliveryId: 'shalom', agencyMode: 'agencia' }
    expect(checkoutProblems(base)).toEqual(['missing.district', 'missing.agency', 'missing.docId'])
    const ok = { ...base, city: 'Los Olivos', agency: 'Shalom Los Olivos', docId: '45678912', address: 'Av. Falsa 123' }
    expect(checkoutProblems(ok)).toEqual([])
    for (const agencyMode of ['home', 'domicilio', '', undefined]) {
      expect(checkoutProblems({ ...ok, agencyMode })).toEqual(['missing.agencyMode'])
    }
    expect(shippingData(ok)).toEqual({ city: 'Los Olivos', agencyMode: 'agencia', agency: 'Shalom Los Olivos', docId: '45678912' })
    // Olva en Lima no cambia
    expect(shippingFieldsFor({ location: 'lima', deliveryId: 'olva' }).required).toEqual(['city', 'address', 'docId'])
  })

  it('DHL internacional: país, ciudad / estado, dirección completa y código postal; referencia opcional', () => {
    const base = { ...contact, location: 'extranjero', deliveryId: 'dhl' }
    expect(checkoutProblems(base)).toEqual(['missing.country', 'missing.city', 'missing.address', 'missing.postalCode'])
    const ok = { ...base, country: 'US', city: 'Miami, FL', address: '100 Biscayne Blvd, Apt 12B', postalCode: '33132' }
    expect(checkoutProblems(ok)).toEqual([])
    expect(checkoutProblems({ ...ok, postalCode: '!' })).toEqual(['missing.postalCode'])
  })

  it('shippingData deja solo lo que aplica al destino, limpio', () => {
    const state = {
      location: 'provincias', deliveryId: 'olva', agencyMode: 'agencia',
      city: '  Cusco /  Cusco / Wanchaq ', agency: 'Olva Av. Sol', address: 'no aplica', docId: '45.678.912', postalCode: '999',
    }
    expect(shippingData(state)).toEqual({ city: 'Cusco / Cusco / Wanchaq', agencyMode: 'agencia', agency: 'Olva Av. Sol', docId: '45678912' })
    expect(shippingData({ location: 'lima', deliveryId: 'punto-lima', city: 'Surco', address: 'x' })).toEqual({})
    expect(shippingData({ location: 'extranjero', deliveryId: 'dhl', city: 'Madrid', address: 'Gran Vía 1', postalCode: 'sw1a 1aa', reference: '' }))
      .toEqual({ city: 'Madrid', address: 'Gran Vía 1', postalCode: 'SW1A 1AA', reference: '' })
  })

  it('valida DNI / CE y código postal', () => {
    expect(isValidDocId('45678912')).toBe(true)
    expect(isValidDocId('001234567')).toBe(true)
    expect(isValidDocId('1234567')).toBe(false)
    expect(isValidPostalCode('33132')).toBe(true)
    expect(isValidPostalCode('SW1A 1AA')).toBe(true)
    expect(isValidPostalCode('1')).toBe(false)
  })
})
