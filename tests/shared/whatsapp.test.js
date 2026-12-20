import { waLink, buildOrderMessage, MAX_MESSAGE, GENERAL_MESSAGE } from '../../src/shared/whatsapp.js'
import { byCode } from '../fixtures/products.js'

const DB1082 = byCode('DB1082')
const VR1149 = byCode('VR1149')
const DISNEY = byCode('TMP-3f9a1c2b')
const PRE_NO_PRICE = byCode('PV0001')
const PRE_PRICED = byCode('PV0002')

const sampleOrder = {
  lines: [
    { product: DB1082, variant: null, qty: 1 },
    { product: VR1149, variant: null, qty: 1 },
  ],
  location: 'provincias',
  deliveryId: 'olva',
  paymentId: 'transferencia',
  name: 'Juan Pérez',
  city: 'Arequipa',
  acceptedPolicies: true,
}

describe('waLink', () => {
  it('points to wa.me with the encoded text', () => {
    const link = waLink('Hola & #1 ñandú 👋 + más\nlínea 2')
    expect(link.startsWith('https://wa.me/51941392619?text=')).toBe(true)
    expect(decodeURIComponent(link.split('text=')[1])).toBe('Hola & #1 ñandú 👋 + más\nlínea 2')
    const query = link.split('text=')[1]
    expect(query).not.toMatch(/[\s&#+]/)
  })
})

describe('buildOrderMessage', () => {
  const msg = buildOrderMessage(sampleOrder)

  it('lists each product with code, title, quantity and final price', () => {
    expect(msg.startsWith('Hola *Vitrina Vintage*, quiero hacer este pedido:\n\n*Productos:*\n')).toBe(true)
    expect(msg).toContain('- [DB1082] Dragon Ball Z 3 álbum (x1) — S/ 250.00')
    expect(msg).toContain('- [VR1149] Álbum Tapa dura, COPA MUNDIAL 2026 (x1) (-35%) — S/ 162.50')
  })
  it('sin recargo va directo al total y nombra el pago manual', () => {
    expect(msg).not.toContain('*Subtotal:*')
    expect(msg).not.toContain('Comisión de pago')
    expect(msg).toContain('*Total:* S/ 412.50')
    expect(msg).toContain('*Pago:* Transferencia bancaria directa')
    expect(msg).not.toMatch(/Mercado Pago/)
  })
  it('describes the delivery', () => {
    expect(msg).toContain('*Entrega:* Olva Courier — Arequipa (envío a cotizar)')
    expect(msg).toContain('*Cliente:* Juan Pérez')
    expect(msg).toContain('Acepto las políticas de compra, envíos y preventas (plazo de reclamos: 5 días).')
  })
  it('shows quantity and variant', () => {
    const m = buildOrderMessage({ ...sampleOrder, lines: [{ product: DISNEY, variant: 'Tapa dura', qty: 2 }] })
    expect(m).toContain('- [TMP-3f9a1c2b] Album WALT DISNEY TU Y YO (Tapa dura) (x2) — S/ 180.00')
  })
  it('PayPal in the Americas: 8% and the fixed $10 USD', () => {
    const m = buildOrderMessage({ ...sampleOrder, location: 'extranjero', country: 'MX', deliveryId: 'dhl', paymentId: 'paypal', city: 'Monterrey' })
    expect(m).toContain('*Comisión de pago:* S/ 33.00 (PayPal +8%) + $10 USD fijos de PayPal')
    expect(m).toContain('*Total:* S/ 445.50 + $10 USD')
    expect(m).toContain('*Entrega:* DHL internacional — Monterrey, México (envío a cotizar, referencial $55–80 USD)')
  })
  it('PayPal outside the Americas: only $10 USD and the note', () => {
    const m = buildOrderMessage({ ...sampleOrder, location: 'extranjero', country: 'ES', deliveryId: 'dhl', paymentId: 'paypal', city: 'Madrid' })
    expect(m).toContain('*Comisión de pago:* $10 USD fijos de PayPal')
    expect(m).toMatch(/8 ?% podría aplicar/)
    expect(m).toContain('*Total:* S/ 412.50 + $10 USD')
  })
  it('free pickup mentions the meeting point', () => {
    const m = buildOrderMessage({ ...sampleOrder, location: 'lima', deliveryId: 'punto-lima', pickupPoint: 'Real Plaza Centro Cívico', paymentId: 'efectivo', city: 'Lima' })
    expect(m).toContain('*Entrega:* Entrega gratuita — Real Plaza Centro Cívico (gratis)')
    expect(m).toContain('*Pago:* Efectivo contraentrega')
    // sin recargo: directo el total, sin repetir el monto
    expect(m).not.toContain('*Subtotal:*')
    expect(m).not.toContain('*Comisión de pago:*')
    expect(m).toContain('*Total:* S/ 412.50')
  })
  it('Shalom says shipping is paid at destination', () => {
    const m = buildOrderMessage({ ...sampleOrder, deliveryId: 'shalom', paymentId: 'yape-plin', city: 'Cusco' })
    expect(m).toContain('*Entrega:* Shalom — Cusco (envío se paga en destino)')
  })
  it('Yape / Plin indica el número de pagos', () => {
    const order = { ...sampleOrder, paymentId: 'yape-plin' }
    expect(buildOrderMessage(order)).toContain('*Pago:* Yape (al 981 753 926)')
    expect(buildOrderMessage(order, { lang: 'en' })).toContain('*Payment:* Yape (to 981 753 926)')
    expect(msg).not.toContain('981')
  })
  it('adds the preorder clause when a preorder is included', () => {
    const m = buildOrderMessage({ ...sampleOrder, lines: [{ product: PRE_PRICED, variant: null, qty: 2 }] })
    expect(m).toMatch(/preventa/i)
    expect(m).toMatch(/pago total/i)
  })
  it('never includes price-on-request preorders', () => {
    const m = buildOrderMessage({ ...sampleOrder, lines: [...sampleOrder.lines, { product: PRE_NO_PRICE, variant: null, qty: 1 }] })
    expect(m).not.toContain(PRE_NO_PRICE.code)
    expect(m).toContain('*Total:* S/ 412.50')
  })
  it('compacts long orders to stay within the limit and keeps every code', () => {
    const lines = Array.from({ length: 40 }, (_, i) => ({ product: { ...DB1082, code: `DB${1000 + i}` }, variant: null, qty: 1 }))
    const m = buildOrderMessage({ ...sampleOrder, lines })
    expect(m.length).toBeLessThanOrEqual(MAX_MESSAGE)
    expect(m).toContain('DB1000')
    expect(m).toContain('DB1039')
  })
  it('truncates absurdly long orders with a count of the rest', () => {
    const lines = Array.from({ length: 200 }, (_, i) => ({ product: { ...DB1082, code: `DB${1000 + i}` }, variant: null, qty: 1 }))
    const m = buildOrderMessage({ ...sampleOrder, lines })
    expect(m.length).toBeLessThanOrEqual(MAX_MESSAGE)
    expect(m).toMatch(/y \d+ productos más/)
    expect(m).toContain('*Total:* S/ 50000.00')
  })
  it('refuses to build an order without accepting the policies', () => {
    expect(() => buildOrderMessage({ ...sampleOrder, acceptedPolicies: false })).toThrow()
  })
})

describe('review fixes', () => {
  it('drops sold, hidden and out-of-stock lines and caps quantity at stock', () => {
    const sold = { ...DB1082, code: 'SOLD1', status: 'sold' }
    const empty = { ...DB1082, code: 'EMPTY1', stock: 0 }
    const two = { ...DB1082, code: 'TWO1', stock: 2 }
    const m = buildOrderMessage({ ...sampleOrder, lines: [
      { product: sold, variant: null, qty: 3 },
      { product: empty, variant: null, qty: 1 },
      { product: two, variant: null, qty: 5 },
    ] })
    expect(m).not.toContain('SOLD1')
    expect(m).not.toContain('EMPTY1')
    expect(m).toContain('- [TWO1] Dragon Ball Z 3 álbum (x2) — S/ 500.00')
    expect(m).toContain('*Total:* S/ 500.00')
  })
  it('drops lines whose variant no longer exists', () => {
    const m = buildOrderMessage({ ...sampleOrder, lines: [{ product: DISNEY, variant: 'Edición oro', qty: 1 }] })
    expect(m).not.toContain('Edición oro')
    expect(m).toContain('*Total:* S/ 0.00')
  })
})

describe('limpieza de mensajes', () => {
  const EMOJI = /\p{Extended_Pictographic}/u
  const all = () => [
    GENERAL_MESSAGE,
    buildOrderMessage(sampleOrder),
    buildOrderMessage({ ...sampleOrder, location: 'extranjero', country: 'ES', deliveryId: 'dhl', paymentId: 'paypal', city: 'Madrid' }),
    buildOrderMessage({ ...sampleOrder, lines: [{ product: PRE_PRICED, variant: null, qty: 1 }] }),
  ]
  it('ningún mensaje lleva emojis ni enlaces', () => {
    for (const m of all()) {
      expect(m).not.toMatch(EMOJI)
      expect(m).not.toMatch(/https?:|www\./)
    }
  })
  it('consulta general', () => {
    expect(GENERAL_MESSAGE).toBe('Hola *Vitrina Vintage*, tengo una consulta sobre un álbum del catálogo.')
  })
})

describe('datos de envío y contacto en el mensaje', () => {
  const lines = [{ product: DB1082, variant: null, qty: 1 }]

  it('Provincias con recojo en agencia: modalidad, destino, agencia, DNI y contacto', () => {
    const m = buildOrderMessage({
      lines, location: 'provincias', deliveryId: 'shalom', paymentId: 'yape-plin', acceptedPolicies: true,
      name: 'Rosa Quispe', phone: '+51 987 654 321', email: 'rosa_q@example.com',
      city: 'Arequipa / Arequipa / Cayma', agencyMode: 'agencia', agency: 'Shalom Av. Ejército', docId: '45678912',
    })
    expect(m).toContain('*Entrega:* Shalom · Recojo en agencia — Arequipa / Arequipa / Cayma (envío se paga en destino)')
    expect(m).toContain('*Agencia:* Shalom Av. Ejército')
    expect(m).toContain('*Cliente:* Rosa Quispe\n*DNI / CE:* 45678912\n*Celular:* +51 987 654 321\n*Correo:* rosa_q@example.com')
    expect(m).not.toContain('*Dirección:*')
  })

  it('Lima con motorizado InDrive: distrito y dirección exacta; sin correo no hay línea de correo', () => {
    const m = buildOrderMessage({
      lines, location: 'lima', deliveryId: 'motorizado-indrive', paymentId: 'transferencia', acceptedPolicies: true,
      name: 'Luis', phone: '999888777', email: '', city: 'Surco', address: 'Av. Primavera 123, dpto. 401 (frente al parque)',
    })
    expect(m).toContain('*Entrega:* Motorizado (InDrive) — Surco (envío a cotizar, se paga al recibir)')
    expect(m).toContain('*Dirección:* Av. Primavera 123, dpto. 401 (frente al parque)')
    expect(m).not.toContain('*Correo:*')
  })

  it('motorizado propio no lleva dirección', () => {
    const m = buildOrderMessage({
      lines, location: 'lima', deliveryId: 'motorizado-propio', paymentId: 'yape-plin', acceptedPolicies: true, name: 'Luis', phone: '999888777',
    })
    expect(m).toContain('*Entrega:* Motorizado propio (lo gestiona el comprador)')
    expect(m).not.toContain('*Dirección:*')
  })

  it('DHL internacional: ciudad, país, dirección, referencia y código postal', () => {
    const m = buildOrderMessage({
      lines, location: 'extranjero', country: 'US', deliveryId: 'dhl', paymentId: 'paypal', acceptedPolicies: true,
      name: 'John Doe', phone: '+1 305 555 0101', email: 'john@example.com',
      city: 'Miami, FL', address: '100 Biscayne Blvd, Apt 12B', reference: 'Front desk', postalCode: '33132',
    })
    expect(m).toContain('*Entrega:* DHL internacional — Miami, FL, Estados Unidos')
    expect(m).toContain('*Dirección:* 100 Biscayne Blvd, Apt 12B\n*Referencia:* Front desk\n*Código postal:* 33132')
  })

  it('Lima y Callao: distrito, provincia y dirección desglosada, sin líneas vacías', () => {
    const m = buildOrderMessage({
      lines, location: 'lima', deliveryId: 'motorizado-indrive', paymentId: 'transferencia', acceptedPolicies: true, name: 'Luis', phone: '999888777',
      province: 'Callao', city: 'Bellavista', address: 'Av. Colonial', addressNumber: 'Mz. B Lt. 12', addressUnit: '', reference: 'Frente al parque',
    })
    expect(m).toContain('*Entrega:* Motorizado (InDrive) — Bellavista, Callao (')
    expect(m).toContain('*Calle / Av.:* Av. Colonial\n*Número / Mz. y Lote:* Mz. B Lt. 12\n*Referencia:* Frente al parque')
    expect(m).not.toContain('Interior')
  })

  it('extranjero: documento con su tipo, o el nombre escrito si es "Otro"', () => {
    const base = { lines, location: 'extranjero', country: 'US', deliveryId: 'dhl', paymentId: 'paypal', acceptedPolicies: true, name: 'John', city: 'Miami' }
    const line = (doc, locale) => buildOrderMessage({ ...base, ...doc }, locale).split('\n').find((l) => /Docum/.test(l))
    expect(line({ documentType: 'passport', documentNumber: 'AB123456' })).toBe('*Documento:* Pasaporte AB123456')
    expect(line({ documentType: 'foreigner_card', documentNumber: 'CE1234' }, { lang: 'en' })).toBe('*Document:* Foreigner ID card CE1234')
    expect(line({ documentType: 'other', documentTypeOther: 'Cédula', documentNumber: '1234' })).toBe('*Documento:* Cédula 1234')
    expect(line({})).toBeUndefined()
  })
})
