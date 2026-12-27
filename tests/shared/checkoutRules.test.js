import {
  LOCATIONS, DELIVERY_OPTIONS, PAYMENT_METHODS, PICKUP_POINTS, deliveryOptionsFor, paymentById, paymentMethodsFor,
  COUNTRIES, isAmericas, checkoutProblems, shippingFieldsFor, shippingData, agencyModesFor, isValidDocId, isValidPostalCode,
} from '../../src/shared/checkoutRules.js'
import { DOCUMENT_TYPES, documentData } from '../../src/shared/document.js'
import { LIMA_PROVINCES, districtsFor, findDistrict, provinceOfDistrict, searchDistricts } from '../../src/shared/limaCallao.js'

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

  it('Extranjero: Izipay + PayPal y Western Union', () => {
    expect(paymentMethodsFor('extranjero', 'dhl').map((m) => m.id)).toEqual(['izipay', 'paypal', 'wu-mg'])
    // el id no cambia: así están guardados los pedidos históricos
    expect(paymentById('wu-mg').label).toBe('Western Union')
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
    expect(shippingFieldsFor({ location: 'lima', deliveryId: 'motorizado-indrive' })).toEqual({
      required: ['province', 'city', 'address', 'addressNumber'], optional: ['addressUnit', 'reference'],
    })
    expect(shippingFieldsFor({ location: 'lima', deliveryId: 'olva' }).required).toEqual(['province', 'city', 'address', 'addressNumber', 'docId'])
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
    expect(checkoutProblems({ ...contact, location: 'lima', deliveryId: 'motorizado-indrive' })).toEqual(['missing.province', 'missing.district', 'missing.address', 'missing.addressNumber'])
    const olva = { ...contact, location: 'lima', deliveryId: 'olva', province: 'Lima', city: 'Santiago de Surco', address: 'Av. Primavera', addressNumber: '123' }
    expect(checkoutProblems(olva)).toEqual(['missing.docId'])
    expect(checkoutProblems({ ...olva, docId: '45678912' })).toEqual([])
    // el distrito tiene que ser de la lista de esa provincia
    expect(checkoutProblems({ ...olva, docId: '45678912', province: 'Callao' })).toEqual(['missing.district'])
    expect(checkoutProblems({ ...olva, docId: '45678912', city: 'Cayma' })).toEqual(['missing.district'])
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
  })

  it('DHL internacional: país, ciudad / estado, dirección completa y código postal; referencia opcional', () => {
    const base = { ...contact, location: 'extranjero', deliveryId: 'dhl' }
    expect(checkoutProblems(base)).toEqual(['missing.country', 'missing.city', 'missing.address', 'missing.postalCode', 'missing.documentType', 'missing.documentNumber'])
    const ok = { ...base, documentType: 'passport', documentNumber: 'AB123456', country: 'US', city: 'Miami, FL', address: '100 Biscayne Blvd, Apt 12B', postalCode: '33132' }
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

describe('Lima y Callao', () => {
  it('43 distritos de Lima Metropolitana y 7 del Callao, sin repetir', () => {
    expect(LIMA_PROVINCES).toEqual(['Lima', 'Callao'])
    expect(districtsFor('Lima')).toHaveLength(43)
    expect(districtsFor('Callao')).toEqual(['Bellavista', 'Callao', 'Carmen de la Legua Reynoso', 'La Perla', 'La Punta', 'Mi Perú', 'Ventanilla'])
    expect(new Set([...districtsFor('Lima'), ...districtsFor('Callao')]).size).toBe(50)
    expect(districtsFor('Cusco')).toEqual([])
  })

  it('busca sin tildes ni mayúsculas y por el nombre de uso común', () => {
    expect(searchDistricts('Lima', 'jesus')).toEqual(['Jesús María'])
    expect(searchDistricts('Lima', 'SJL')).toEqual(['San Juan de Lurigancho'])
    expect(searchDistricts('Lima', 'surco')).toEqual(['Santiago de Surco'])
    expect(searchDistricts('Callao', 'miraflores')).toEqual([])
    expect(findDistrict('Callao', 'mi peru')).toBe('Mi Perú')
    expect(provinceOfDistrict('Ventanilla')).toBe('Callao')
    expect(provinceOfDistrict('Cayma')).toBeNull()
  })

  it('shippingData desglosa la dirección y corrige el nombre del distrito', () => {
    expect(shippingData({
      location: 'lima', deliveryId: 'motorizado-indrive', province: 'Callao', city: 'mi peru', address: ' Jr.  Ayacucho ', addressNumber: 'Mz. B Lt. 12', addressUnit: '', reference: 'Frente al parque',
    })).toEqual({ province: 'Callao', city: 'Mi Perú', address: 'Jr. Ayacucho', addressNumber: 'Mz. B Lt. 12', addressUnit: '', reference: 'Frente al parque' })
  })
})

describe('documento en envíos al extranjero', () => {
  const problems = (over) => checkoutProblems({
    name: 'Ana', phone: '987654321', email: 'ana@example.com', paymentId: 'izipay', acceptedPolicies: true,
    location: 'extranjero', deliveryId: 'dhl', country: 'US', city: 'Miami', address: '1 Main St', postalCode: '33132', ...over,
  })

  it('acepta los 4 tipos; "Otro" exige el nombre', () => {
    expect(DOCUMENT_TYPES).toEqual(['identity', 'passport', 'foreigner_card', 'other'])
    for (const documentType of ['identity', 'passport', 'foreigner_card']) expect(problems({ documentType, documentNumber: 'AB-123.456' })).toEqual([])
    expect(problems({ documentType: 'other', documentNumber: '1234' })).toEqual(['missing.documentTypeOther'])
    expect(problems({ documentType: 'other', documentTypeOther: 'Cédula', documentNumber: '1234' })).toEqual([])
    expect(problems({ documentType: 'brujo', documentNumber: '1234' })).toEqual(['missing.documentType'])
    expect(problems({ documentType: 'passport', documentNumber: 'A1' })).toEqual(['missing.documentNumber'])
  })

  it('el documento solo viaja al extranjero y el nombre libre solo con "Otro"', () => {
    const doc = { documentType: 'passport', documentTypeOther: 'sobra', documentNumber: 'ab 123-456' }
    expect(documentData({ location: 'extranjero', ...doc })).toEqual({ documentType: 'passport', documentTypeOther: '', documentNumber: 'AB123456' })
    expect(documentData({ location: 'lima', ...doc })).toEqual({})
  })
})
