import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from './helpers.jsx'
import { CART_KEY } from '../../src/features/cart/cartStore.js'
import * as izipay from '../../src/features/cart/izipayClient.js'

vi.mock('../../src/features/cart/izipayClient.js', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    createIzipayPayment: vi.fn(),
    cancelIzipayPayment: vi.fn(async () => ({ ok: true })),
    verifyIzipayPayment: vi.fn(),
    loadKrypton: vi.fn(),
  }
})

const SESSION = { formToken: 'tok-123', orderCode: 'VV-2026-0001', amountCharged: 52.5, paymentFeePct: 5, currency: 'PEN', cancelToken: 'c-1' }

let submit
let calls
function fakeKR(over = {}) {
  calls = []
  const log = (name, fn) => vi.fn(async (...args) => { calls.push(name); return fn?.(...args) })
  const kr = {
    removeForms: log('removeForms'),
    setFormConfig: log('setFormConfig', () => ({ KR: kr })),
    onError: vi.fn(),
    onSubmit: vi.fn((cb) => { submit = cb }),
    attachForm: log('attachForm', () => ({ KR: kr, result: { formId: 'F1' } })),
    showForm: log('showForm', () => ({ KR: kr })),
    ...over,
  }
  return kr
}

beforeAll(async () => {
  await import('../../src/features/cart/CartPanel.jsx')
})

beforeEach(() => {
  localStorage.clear()
  submit = null
  vi.clearAllMocks()
})

async function fillIzipayCheckout() {
  localStorage.setItem(CART_KEY, JSON.stringify([{ code: 'VR1111', variant: null, qty: 1 }]))
  renderApp('/')
  await userEvent.click(screen.getByRole('button', { name: /Mis colecciones,/ }))
  const dialog = await screen.findByRole('dialog', { name: /MIS COLECCIONES/ }, { timeout: 5000 })
  // Izipay viene elegido por defecto
  expect(within(dialog).getByRole('radio', { name: /Izipay/ })).toBeChecked()
  await userEvent.type(within(dialog).getByRole('textbox', { name: 'Nombre completo' }), 'Ana')
  await userEvent.type(within(dialog).getByRole('textbox', { name: 'Correo electrónico' }), 'ana@example.com')
  await userEvent.type(within(dialog).getByRole('textbox', { name: 'Celular / WhatsApp' }), '987 654 321')
  await userEvent.selectOptions(within(dialog).getByRole('combobox', { name: 'Punto de encuentro' }), 'Real Plaza Centro Cívico')
  await userEvent.click(within(dialog).getByRole('checkbox', { name: /acepto las Políticas/ }))
  return dialog
}

describe('Checkout con Izipay', () => {
  it('Izipay aparece primero, solo tarjeta y elegido; los pagos por WhatsApp van en su propio grupo', async () => {
    localStorage.setItem(CART_KEY, JSON.stringify([{ code: 'VR1111', variant: null, qty: 1 }]))
    renderApp('/')
    await userEvent.click(screen.getByRole('button', { name: /Mis colecciones,/ }))
    const dialog = await screen.findByRole('dialog', { name: /MIS COLECCIONES/ }, { timeout: 5000 })
    const radios = within(within(dialog).getByRole('group', { name: 'Pago' })).getAllByRole('radio')
    expect(radios[0]).toHaveAccessibleName(/Pagar en línea con tarjeta \(Izipay\)/)
    expect(radios[0]).toBeChecked()
    expect(within(dialog).getByTestId('manual-payments')).not.toContainElement(radios[0])
    expect(within(dialog).queryByTestId('manual-notice')).toBeNull()
    // datos personales siempre visibles; con Izipay el correo es obligatorio
    expect(within(dialog).getByRole('textbox', { name: 'Correo electrónico' })).toBeInTheDocument()
    expect(within(dialog).getByRole('textbox', { name: 'Celular / WhatsApp' })).toBeInTheDocument()
    expect(within(dialog).getByTestId('izipay-pay')).toBeDisabled()
    expect(within(dialog).getByText(/Falta: .*celular válido, correo válido/)).toBeInTheDocument()
  }, 15000)

  it('manda al servidor los datos para el courier del destino (Provincias, entrega a domicilio)', async () => {
    izipay.createIzipayPayment.mockRejectedValue(Object.assign(new Error('x'), { code: 'server_error' }))
    localStorage.setItem(CART_KEY, JSON.stringify([{ code: 'VR1111', variant: null, qty: 1 }]))
    renderApp('/')
    await userEvent.click(screen.getByRole('button', { name: /Mis colecciones,/ }))
    const dialog = await screen.findByRole('dialog', { name: /MIS COLECCIONES/ }, { timeout: 5000 })
    const type = (name, text) => userEvent.type(within(dialog).getByRole('textbox', { name }), text)
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Provincias (Perú)' }))
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Entrega a domicilio' }))
    await type('Departamento / Provincia / Distrito', 'Arequipa / Arequipa / Cayma')
    await type('Dirección exacta y referencia', 'Calle Mercaderes 200, frente a la plaza')
    await type('DNI / Carnet de Extranjería', '45678912')
    await type('Nombre completo', 'Rosa Quispe')
    await type('Celular / WhatsApp', '987654321')
    await type('Correo electrónico', 'rosa@example.com')
    await userEvent.click(within(dialog).getByRole('checkbox', { name: /acepto las Políticas/ }))
    await userEvent.click(within(dialog).getByTestId('izipay-pay'))
    const sent = izipay.createIzipayPayment.mock.calls[0][0]
    expect(sent.checkout).toEqual({
      location: 'provincias', country: '', deliveryId: 'olva', pickupPoint: '',
      name: 'Rosa Quispe', email: 'rosa@example.com', phone: '987654321',
      city: 'Arequipa / Arequipa / Cayma', agencyMode: 'domicilio', address: 'Calle Mercaderes 200, frente a la plaza', docId: '45678912',
      acceptedPolicies: true,
    })
  }, 15000)

  it('paga, verifica la firma en el servidor, vacía la lista y muestra el comprobante', async () => {
    const kr = fakeKR()
    izipay.loadKrypton.mockResolvedValue(kr)
    izipay.createIzipayPayment.mockResolvedValue(SESSION)
    izipay.verifyIzipayPayment.mockResolvedValue({ ok: true, orderCode: SESSION.orderCode, status: 'paid' })
    const dialog = await fillIzipayCheckout()

    const pay = within(dialog).getByTestId('izipay-pay')
    expect(pay).toHaveTextContent('Pagar S/ 52.50')
    await userEvent.click(pay)

    // el navegador manda qué compra, nunca montos
    expect(izipay.createIzipayPayment).toHaveBeenCalledTimes(1)
    const sent = izipay.createIzipayPayment.mock.calls[0][0]
    expect(sent.lines).toEqual([{ code: 'VR1111', variant: null, qty: 1 }])
    expect(sent.checkout).toMatchObject({ location: 'lima', deliveryId: 'punto-lima', pickupPoint: 'Real Plaza Centro Cívico', name: 'Ana', email: 'ana@example.com', phone: '987 654 321', acceptedPolicies: true })
    expect(sent.currency).toBe('PEN')
    expect(JSON.stringify(sent)).not.toMatch(/amount|total|price/i)

    expect(await within(dialog).findByTestId('izipay-order-code')).toHaveTextContent('VV-2026-0001')
    expect(within(dialog).getByTestId('izipay-checkout')).toHaveTextContent('Total a pagarS/ 52.50')
    expect(within(dialog).getByTestId('izipay-fee-note')).toHaveTextContent('Incluye 5 % de comisión por pago con tarjeta.')
    await waitFor(() => expect(kr.showForm).toHaveBeenCalledWith('F1'))
    // limpiar → configurar → adjuntar al host → mostrar, sobre la estructura kr-embedded explícita
    expect(calls).toEqual(['removeForms', 'setFormConfig', 'attachForm', 'showForm'])
    expect(kr.setFormConfig).toHaveBeenCalledWith({ formToken: 'tok-123', 'kr-language': 'es-PE' })
    expect(kr.attachForm).toHaveBeenCalledWith('#izipay-form-host')
    const host = within(dialog).getByTestId('izipay-form-host')
    expect(host.id).toBe('izipay-form-host')
    for (const cls of ['kr-embedded', 'kr-pan', 'kr-expiry', 'kr-security-code', 'kr-payment-button', 'kr-form-error']) {
      expect(host.querySelector(`.${cls}`)).not.toBeNull()
    }
    // los handlers se registran antes de adjuntar el formulario
    expect(kr.onSubmit.mock.invocationCallOrder[0]).toBeLessThan(kr.attachForm.mock.invocationCallOrder[0])

    const paymentData = { rawClientAnswer: '{"orderStatus":"PAID"}', hash: 'h', hashAlgorithm: 'sha256_hmac', hashKey: 'sha256_hmac' }
    let returned
    await act(async () => { returned = await submit(paymentData) })
    expect(returned).toBe(false)
    expect(izipay.verifyIzipayPayment).toHaveBeenCalledWith(paymentData)

    expect(await within(dialog).findByTestId('receipt-code')).toHaveTextContent('VV-2026-0001')
    expect(within(dialog).getByText('¡Pago confirmado!')).toBeInTheDocument()
    expect(within(dialog).getByTestId('izipay-receipt')).toHaveTextContent('S/ 52.50')
    const wa = decodeURIComponent(within(dialog).getByRole('link', { name: /Coordinar la entrega/ }).getAttribute('href'))
    expect(wa).toContain('VV-2026-0001')
    await waitFor(() => expect(JSON.parse(localStorage.getItem(CART_KEY))).toEqual([]))
    expect(izipay.cancelIzipayPayment).not.toHaveBeenCalled()
  }, 20000)

  it('si el servidor no confirma el pago, no hay comprobante y se puede reintentar', async () => {
    izipay.loadKrypton.mockResolvedValue(fakeKR())
    izipay.createIzipayPayment.mockResolvedValue(SESSION)
    izipay.verifyIzipayPayment.mockResolvedValue({ ok: true, orderCode: SESSION.orderCode, status: 'failed' })
    const dialog = await fillIzipayCheckout()
    await userEvent.click(within(dialog).getByTestId('izipay-pay'))
    await within(dialog).findByTestId('izipay-checkout')
    await waitFor(() => expect(submit).toBeTypeOf('function'))
    await act(async () => { await submit({ rawClientAnswer: '{}', hash: 'x', hashAlgorithm: 'sha256_hmac' }) })
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('El pago no se completó')
    expect(within(dialog).queryByTestId('izipay-receipt')).toBeNull()
    expect(JSON.parse(localStorage.getItem(CART_KEY))).toHaveLength(1)
  }, 20000)

  it('volver atrás libera la reserva con el token del pedido', async () => {
    izipay.loadKrypton.mockResolvedValue(fakeKR())
    izipay.createIzipayPayment.mockResolvedValue(SESSION)
    const dialog = await fillIzipayCheckout()
    await userEvent.click(within(dialog).getByTestId('izipay-pay'))
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Volver y cambiar el pedido' }))
    expect(izipay.cancelIzipayPayment).toHaveBeenCalledWith(SESSION)
    expect(within(dialog).getByTestId('izipay-pay')).toBeEnabled()
  }, 20000)

  it('sin stock suficiente muestra qué álbum falta', async () => {
    izipay.createIzipayPayment.mockRejectedValue(new izipay.IzipayError('items_unavailable', { items: [{ code: 'VR1111', reason: 'stock', available: 0 }] }))
    const dialog = await fillIzipayCheckout()
    await userEvent.click(within(dialog).getByTestId('izipay-pay'))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Ya no hay stock suficiente de: VR1111')
    expect(within(dialog).queryByTestId('izipay-checkout')).toBeNull()
  }, 20000)

  it('con un pago en curso, clic en el fondo o Esc no cierran el cajón ni cancelan la reserva', async () => {
    izipay.loadKrypton.mockResolvedValue(fakeKR())
    izipay.createIzipayPayment.mockResolvedValue(SESSION)
    const dialog = await fillIzipayCheckout()
    await userEvent.click(within(dialog).getByTestId('izipay-pay'))
    await within(dialog).findByTestId('izipay-checkout')
    await userEvent.click(screen.getByTestId('cart-scrim'))
    await userEvent.keyboard('{Escape}')
    expect(screen.getByRole('dialog', { name: /MIS COLECCIONES/ })).toBeInTheDocument()
    expect(within(dialog).getByTestId('izipay-checkout')).toBeInTheDocument()
    expect(izipay.cancelIzipayPayment).not.toHaveBeenCalled()
    // al volver al formulario del pedido, el fondo vuelve a cerrar
    await userEvent.click(within(dialog).getByRole('button', { name: 'Volver y cambiar el pedido' }))
    await userEvent.click(screen.getByTestId('cart-scrim'))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /MIS COLECCIONES/ })).toBeNull())
  }, 20000)

  it('si KR falla al montar, muestra un error visible con el detalle', async () => {
    izipay.loadKrypton.mockResolvedValue(fakeKR({
      attachForm: vi.fn(async () => { throw Object.assign(new Error('CLIENT_300'), { errorMessage: 'Invalid formToken' }) }),
    }))
    izipay.createIzipayPayment.mockResolvedValue(SESSION)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const dialog = await fillIzipayCheckout()
    await userEvent.click(within(dialog).getByTestId('izipay-pay'))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('No se pudo mostrar el formulario de pago')
    expect(within(dialog).getByTestId('izipay-error-detail')).toHaveTextContent('Detalle: Invalid formToken')
    expect(within(dialog).getByRole('button', { name: 'Volver y cambiar el pedido' })).toBeEnabled()
  }, 20000)

  it('si el SDK no carga, lo dice y permite volver', async () => {
    izipay.loadKrypton.mockRejectedValue(new izipay.IzipayError('sdk_error'))
    izipay.createIzipayPayment.mockResolvedValue(SESSION)
    const dialog = await fillIzipayCheckout()
    await userEvent.click(within(dialog).getByTestId('izipay-pay'))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('No se pudo cargar el formulario de pago')
    expect(within(dialog).getByRole('button', { name: 'Volver y cambiar el pedido' })).toBeEnabled()
  }, 20000)
})
