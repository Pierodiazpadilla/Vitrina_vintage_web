import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../../src/App.jsx'
import { renderApp } from './helpers.jsx'
import { PRODUCTS, byCode } from '../fixtures/products.js'
import { CART_KEY } from '../../src/features/cart/cartStore.js'
import { NAME_MAX } from '../../src/features/cart/CheckoutForm.jsx'
import { staticCustomer } from '../../src/lib/customer.jsx'

function seed(lines) {
  localStorage.setItem(CART_KEY, JSON.stringify(lines))
}

async function openPanel() {
  await userEvent.click(screen.getByRole('button', { name: /Mis colecciones,/ }))
  return screen.findByRole('dialog', { name: /MIS COLECCIONES/ }, { timeout: 5000 })
}

const deliveryNames = (dialog) =>
  within(within(dialog).getByRole('group', { name: 'Entrega' })).getAllByRole('radio')
    .filter((r) => r.name.endsWith('-del'))
    .map((r) => r.closest('label').querySelector('.font-bold').textContent)
const paymentNames = (dialog) =>
  within(within(dialog).getByRole('group', { name: 'Pago' })).getAllByRole('radio').map((r) => r.closest('label').querySelector('.font-bold').textContent)
const box = (dialog, name) => within(dialog).getByRole('textbox', { name })
const waText = (dialog) => decodeURIComponent(within(dialog).getByRole('link', { name: /Coordinar pedido/ }).getAttribute('href').split('text=')[1])
const DRAFT_KEY = 'vv:checkout:v2'

const SIGNED_IN = {
  status: 'signed-in',
  user: { id: 'u1', email: 'ana@example.com', user_metadata: { full_name: 'Ana (metadata)' } },
  profile: { user_id: 'u1', email: 'ana.ruiz@example.com', full_name: 'Ana Ruiz', phone: '999 111 222' },
  profileReady: true,
}

function storeTree(customer) {
  return (
    <MemoryRouter initialEntries={['/']}>
      <App catalog={{ products: PRODUCTS, loading: false, error: null }} customer={customer} />
    </MemoryRouter>
  )
}

// El panel se carga con lazy(): se precarga el módulo para que la primera prueba no pague su transformación
// bajo carga (era la causa del fallo intermitente de "al abrir revalida y muestra los avisos").
beforeAll(async () => {
  await import('../../src/features/cart/CartPanel.jsx')
})

beforeEach(() => localStorage.clear())

describe('Lista de pedido y checkout', () => {
  it('al abrir revalida y muestra los avisos', async () => {
    seed([{ code: 'DB1082', variant: null, qty: 1 }, { code: 'VR1111', variant: null, qty: 4 }])
    const products = PRODUCTS.map((p) =>
      p.code === 'DB1082' ? { ...p, status: 'sold' } : p.code === 'VR1111' ? { ...p, stock: 2 } : p)
    renderApp('/', { products })
    const dialog = await openPanel()
    // el panel se carga diferido: el aviso de revalidación puede llegar un instante después
    const status = await within(dialog).findByRole('status', {}, { timeout: 5000 })
    await waitFor(() => expect(status).toHaveTextContent('DB1082 ya fue vendido'), { timeout: 5000 })
    expect(status).toHaveTextContent(/VR1111: solo quedan 2/)
    expect(within(dialog).queryByTestId('line-DB1082')).toBeNull()
    expect(within(within(dialog).getByTestId('line-VR1111')).getByText('2')).toBeInTheDocument()
  }, 15000)

  it('lista vacía invita a ver el catálogo', async () => {
    renderApp('/')
    const dialog = await openPanel()
    expect(within(dialog).getByText('Tus colecciones están vacías')).toBeInTheDocument()
  })

  it('las cantidades se topan al stock', async () => {
    seed([{ code: 'VR1111', variant: null, qty: 5 }])
    renderApp('/')
    const dialog = await openPanel()
    expect(within(dialog).getByRole('button', { name: 'Agregar uno' })).toBeDisabled()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Quitar uno' }))
    expect(within(dialog).getByRole('button', { name: 'Agregar uno' })).toBeEnabled()
  })

  it('Provincias deja solo Olva y Shalom', async () => {
    seed([{ code: 'VR1111', variant: null, qty: 1 }])
    renderApp('/')
    const dialog = await openPanel()
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Provincias (Perú)' }))
    expect(deliveryNames(dialog)).toEqual(['Olva Courier', 'Shalom'])
  })

  it('Efectivo contraentrega solo con la entrega gratuita en punto de encuentro', async () => {
    seed([{ code: 'VR1111', variant: null, qty: 1 }])
    renderApp('/')
    const dialog = await openPanel()
    expect(paymentNames(dialog)).toContain('Efectivo contraentrega')
    await userEvent.click(within(dialog).getByRole('radio', { name: /Olva Courier/ }))
    expect(paymentNames(dialog)).not.toContain('Efectivo contraentrega')
    await userEvent.click(within(dialog).getByRole('radio', { name: /Entrega gratuita en punto de encuentro/ }))
    expect(paymentNames(dialog)).toContain('Efectivo contraentrega')
  })

  it('Izipay (solo tarjeta) viene elegido; los pagos manuales van agrupados por destino y sin Mercado Pago', async () => {
    seed([{ code: 'DB1082', variant: null, qty: 1 }, { code: 'VR1149', variant: null, qty: 1 }])
    renderApp('/')
    const dialog = await openPanel()
    expect(within(dialog).getByRole('radio', { name: /Izipay/ })).toBeChecked()
    expect(paymentNames(dialog)[0]).toBe('Pagar en línea con tarjeta (Izipay)')
    expect(within(dialog).getByRole('radio', { name: /Izipay/ }).closest('label')).not.toHaveTextContent(/Yape|Plin/)
    const manual = within(dialog).getByRole('group', { name: 'O paga y coordina por WhatsApp (941 392 619)' })
    const manualNames = () => within(manual).getAllByRole('radio').map((r) => r.closest('label').querySelector('.font-bold').textContent)
    expect(within(dialog).queryByText(/Mercado Pago/)).toBeNull()
    expect(within(dialog).getByTestId('order-total')).toHaveTextContent('S/ 433.13')
    expect(within(dialog).getByRole('radio', { name: /Izipay/ }).closest('label')).toHaveTextContent('Recargo de 5 % por comisión de pago con tarjeta.')

    expect(manualNames()).toEqual(['Yape / Plin', 'Transferencia bancaria directa', 'Efectivo contraentrega'])
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Provincias (Perú)' }))
    expect(manualNames()).toEqual(['Yape / Plin', 'Transferencia bancaria directa'])
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Extranjero' }))
    expect(manualNames()).toEqual(['PayPal', 'Western Union / MoneyGram'])
  })

  it('el botón inferior cambia: Izipay cobra en línea; un pago manual avisa y coordina por WhatsApp', async () => {
    seed([{ code: 'VR1111', variant: null, qty: 1 }])
    renderApp('/')
    const dialog = await openPanel()
    const whatsapp = () => within(dialog).queryByRole('button', { name: 'Coordinar pedido por WhatsApp' })
    expect(within(dialog).getByTestId('izipay-pay')).toHaveTextContent(/^Pagar S\/ 52\.50$/)
    expect(within(dialog).getByTestId('summary-fee')).toHaveTextContent('Comisión tarjeta (5 %)S/ 2.50')
    expect(whatsapp()).toBeNull()
    expect(within(dialog).queryByTestId('manual-notice')).toBeNull()

    for (const name of [/^Yape/, /^Transferencia/, /^Efectivo/]) {
      await userEvent.click(within(dialog).getByRole('radio', { name }))
      expect(within(dialog).getByTestId('manual-notice')).toHaveTextContent(/chat de WhatsApp \(941 392 619\)/)
      expect(whatsapp()).toBeInTheDocument()
      expect(within(dialog).queryByTestId('izipay-pay')).toBeNull()
      expect(within(dialog).queryByTestId('summary-fee')).toBeNull()
      expect(within(dialog).getByTestId('order-total')).toHaveTextContent('S/ 50.00')
    }

    await userEvent.click(within(dialog).getByRole('radio', { name: /Izipay/ }))
    expect(within(dialog).getByTestId('izipay-pay')).toHaveTextContent('Pagar S/ 52.50')
    expect(whatsapp()).toBeNull()
    expect(within(dialog).queryByTestId('manual-notice')).toBeNull()
  })

  it('Yape / Plin muestra el número de pagos, lo copia y aclara el WhatsApp de atención', async () => {
    const user = userEvent.setup() // portapapeles simulado
    seed([{ code: 'VR1111', variant: null, qty: 1 }])
    renderApp('/')
    const dialog = await openPanel()
    expect(within(dialog).queryByTestId('yape-box')).toBeNull()
    await user.click(within(dialog).getByRole('radio', { name: /^Yape/ }))
    const yape = within(dialog).getByTestId('yape-box')
    expect(yape).toHaveTextContent('Yape para pagos: 981 753 926')
    expect(yape).toHaveTextContent('Número exclusivo para pagos. Envía tu constancia y coordina tu pedido únicamente por nuestro WhatsApp de atención: 941 392 619.')
    await user.click(within(yape).getByRole('button', { name: 'Copiar' }))
    expect(await within(yape).findByRole('button', { name: 'Copiado' })).toBeInTheDocument()
    expect(await navigator.clipboard.readText()).toBe('981753926')
    // el número de pagos nunca es un enlace
    expect(dialog.querySelector('a[href*="981753926"]')).toBeNull()
    await user.click(within(dialog).getByRole('radio', { name: /^Transferencia/ }))
    expect(within(dialog).queryByTestId('yape-box')).toBeNull()
  })

  it('Extranjero pide país; PayPal con España muestra "podría aplicar" y los $10 USD aparte', async () => {
    seed([{ code: 'VR1111', variant: null, qty: 1 }])
    renderApp('/')
    const dialog = await openPanel()
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Extranjero' }))
    expect(deliveryNames(dialog)).toEqual(['DHL internacional'])
    await userEvent.selectOptions(within(dialog).getByRole('combobox', { name: 'País' }), 'ES')
    await userEvent.click(within(dialog).getByRole('radio', { name: /PayPal/ }))
    const summary = within(dialog).getByTestId('order-summary')
    expect(summary).toHaveTextContent(/podría aplicar/)
    expect(summary).toHaveTextContent('+ $10 USD')
    expect(within(dialog).getByTestId('order-total')).toHaveTextContent('S/ 50.00')
  })

  it('PayPal en México suma 8 %', async () => {
    seed([{ code: 'VR1111', variant: null, qty: 2 }])
    renderApp('/')
    const dialog = await openPanel()
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Extranjero' }))
    await userEvent.selectOptions(within(dialog).getByRole('combobox', { name: 'País' }), 'MX')
    await userEvent.click(within(dialog).getByRole('radio', { name: /PayPal/ }))
    expect(within(dialog).getByTestId('order-total')).toHaveTextContent('S/ 108.00')
  })

  it('enviar está deshabilitado hasta completar datos y aceptar las políticas; luego abre wa.me con el pedido', async () => {
    seed([{ code: 'DB1082', variant: null, qty: 1 }, { code: 'VR1149', variant: null, qty: 1 }])
    renderApp('/')
    const dialog = await openPanel()
    const send = () =>
      within(dialog).queryByRole('link', { name: /Coordinar pedido por WhatsApp/ }) ??
      within(dialog).getByRole('button', { name: /Coordinar pedido por WhatsApp/ })
    // con Izipay (por defecto) el botón es el de pagar, deshabilitado hasta completar
    expect(within(dialog).getByTestId('izipay-pay')).toBeDisabled()

    await userEvent.click(within(dialog).getByRole('radio', { name: 'Provincias (Perú)' }))
    await userEvent.click(within(dialog).getByRole('radio', { name: /Olva Courier/ }))
    await userEvent.click(within(dialog).getByRole('radio', { name: /Transferencia/ }))
    await userEvent.type(box(dialog, 'Nombre completo'), 'Juan Pérez')
    await userEvent.type(box(dialog, 'Celular / WhatsApp'), '987 654 321')
    await userEvent.type(box(dialog, 'Departamento / Provincia / Distrito'), 'Arequipa / Arequipa / Cayma')
    await userEvent.type(box(dialog, 'Agencia / Sede de recojo'), 'Olva Av. Ejército')
    expect(send()).toBeDisabled()
    expect(within(dialog).getByText(/Falta: DNI \/ CE válido, aceptar las políticas/)).toBeInTheDocument()
    await userEvent.type(box(dialog, 'DNI / Carnet de Extranjería'), '45678912')
    expect(within(dialog).getByText(/Falta: aceptar las políticas/)).toBeInTheDocument()

    await userEvent.click(within(dialog).getByRole('checkbox', { name: /acepto las Políticas/ }))
    const link = send()
    expect(link.tagName).toBe('A')
    const href = link.getAttribute('href')
    expect(href.startsWith('https://wa.me/51941392619?text=')).toBe(true)
    const text = decodeURIComponent(href.split('text=')[1])
    expect(text).toContain('- [DB1082] ')
    expect(text).toContain('*Total:* S/ 412.50')
    expect(text).toContain('*Pago:* Transferencia bancaria directa')
    expect(text).toContain('*Entrega:* Olva Courier · Recojo en agencia — Arequipa / Arequipa / Cayma (envío a cotizar)')
    expect(text).toContain('*Agencia:* Olva Av. Ejército')
    expect(text).toContain('*Cliente:* Juan Pérez\n*DNI / CE:* 45678912\n*Celular:* 987 654 321')
    expect(text).not.toContain('*Correo:*')
    expect(text).toContain('plazo de reclamos: 5 días')
    expect(text).not.toMatch(/https?:/)
  })

  it('limita el largo del nombre y lo deja en una línea', async () => {
    seed([{ code: 'VR1111', variant: null, qty: 1 }])
    renderApp('/')
    const dialog = await openPanel()
    const name = box(dialog, 'Nombre completo')
    expect(name).toHaveAttribute('maxLength', String(NAME_MAX))
    await userEvent.type(name, 'A'.repeat(NAME_MAX + 20))
    expect(name.value.length).toBe(NAME_MAX)
  })

  it('con preventa en la lista muestra el resumen de la política de preventa', async () => {
    seed([{ code: 'PV0002', variant: null, qty: 1 }])
    renderApp('/')
    const dialog = await openPanel()
    expect(within(dialog).getByTestId('preorder-policy')).toHaveTextContent(/pago total/)
  })

  it('el punto de encuentro es obligatorio en la entrega gratuita', async () => {
    seed([{ code: byCode('VR1111').code, variant: null, qty: 1 }])
    renderApp('/')
    const dialog = await openPanel()
    await userEvent.click(within(dialog).getByRole('radio', { name: /^Yape/ }))
    await userEvent.type(box(dialog, 'Nombre completo'), 'Ana')
    await userEvent.type(box(dialog, 'Celular / WhatsApp'), '987654321')
    await userEvent.click(within(dialog).getByRole('checkbox', { name: /acepto las Políticas/ }))
    expect(within(dialog).getByText(/Falta: punto de encuentro/)).toBeInTheDocument()
    // en el punto de encuentro no se pide dirección
    expect(within(dialog).queryByTestId('shipping-fields')).toBeNull()
    await userEvent.selectOptions(within(dialog).getByRole('combobox', { name: 'Punto de encuentro' }), 'Real Plaza Centro Cívico')
    const text = decodeURIComponent(within(dialog).getByRole('link', { name: /Coordinar pedido/ }).getAttribute('href').split('text=')[1])
    expect(text).toContain('Entrega gratuita — Real Plaza Centro Cívico (gratis)')
    expect(text).toContain('*Pago:* Yape (al 981 753 926)')
  })

  it('Lima: InDrive pide distrito y dirección; Olva además DNI; motorizado propio no pide dirección', async () => {
    seed([{ code: 'VR1111', variant: null, qty: 1 }])
    renderApp('/')
    const dialog = await openPanel()
    await userEvent.click(within(dialog).getByRole('radio', { name: /Motorizado \(InDrive\)/ }))
    expect(box(dialog, 'Distrito')).toBeInTheDocument()
    expect(box(dialog, 'Dirección exacta y referencia')).toBeInTheDocument()
    expect(within(dialog).queryByRole('textbox', { name: 'DNI / Carnet de Extranjería' })).toBeNull()
    expect(within(dialog).getByText(/Falta: distrito, dirección/)).toBeInTheDocument()

    await userEvent.click(within(dialog).getByRole('radio', { name: /Olva Courier/ }))
    expect(box(dialog, 'DNI / Carnet de Extranjería')).toBeInTheDocument()

    await userEvent.click(within(dialog).getByRole('radio', { name: /Motorizado propio/ }))
    expect(within(dialog).queryByTestId('shipping-fields')).toBeNull()
    expect(within(dialog).getByTestId('no-address-note')).toBeInTheDocument()
    expect(within(dialog).getByText(/Falta: nombre, celular válido, correo válido, aceptar las políticas/)).toBeInTheDocument()
  })

  it('Olva en Provincias: recojo en agencia pide la agencia; entrega a domicilio pide la dirección', async () => {
    seed([{ code: 'VR1111', variant: null, qty: 1 }])
    renderApp('/')
    const dialog = await openPanel()
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Provincias (Perú)' }))
    expect(within(dialog).getByRole('radio', { name: 'Recojo en agencia' })).toBeChecked()
    expect(box(dialog, 'Agencia / Sede de recojo')).toBeInTheDocument()
    expect(within(dialog).queryByRole('textbox', { name: 'Dirección exacta y referencia' })).toBeNull()
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Entrega a domicilio' }))
    expect(box(dialog, 'Dirección exacta y referencia')).toBeInTheDocument()
    expect(within(dialog).queryByRole('textbox', { name: 'Agencia / Sede de recojo' })).toBeNull()
    expect(box(dialog, 'Departamento / Provincia / Distrito')).toBeInTheDocument()
    expect(box(dialog, 'DNI / Carnet de Extranjería')).toBeInTheDocument()
  })

  it('Shalom en Provincias: sin selector de modalidad, siempre recojo en agencia (aunque venga "a domicilio" de Olva)', async () => {
    seed([{ code: 'VR1111', variant: null, qty: 1 }])
    renderApp('/')
    const dialog = await openPanel()
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Provincias (Perú)' }))
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Entrega a domicilio' }))
    await userEvent.click(within(dialog).getByRole('radio', { name: /Shalom/ }))
    expect(within(dialog).queryByRole('radiogroup', { name: 'Modalidad de entrega' })).toBeNull()
    expect(within(dialog).queryByRole('radio', { name: 'Entrega a domicilio' })).toBeNull()
    const fields = within(within(dialog).getByTestId('shipping-fields')).getAllByRole('textbox').map((i) => i.name)
    expect(fields).toEqual(['city', 'agency', 'docId'])
    expect(JSON.parse(localStorage.getItem(DRAFT_KEY))).toMatchObject({ deliveryId: 'shalom', agencyMode: 'agencia' })

    await userEvent.click(within(dialog).getByRole('radio', { name: /Olva Courier/ }))
    expect(within(dialog).getByRole('radiogroup', { name: 'Modalidad de entrega' })).toBeInTheDocument()
  })

  it('Shalom en Lima: pide distrito, agencia y DNI, sin opción a domicilio, y lo manda por WhatsApp', async () => {
    seed([{ code: 'VR1111', variant: null, qty: 1 }])
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ location: 'lima', deliveryId: 'shalom', agencyMode: 'domicilio' }))
    renderApp('/')
    const dialog = await openPanel()
    expect(deliveryNames(dialog)).toEqual(['Entrega gratuita en punto de encuentro', 'Motorizado (InDrive)', 'Motorizado propio', 'Olva Courier', 'Shalom'])
    expect(within(dialog).getByRole('radio', { name: /Shalom/ })).toBeChecked()
    expect(within(dialog).queryByRole('radio', { name: 'Entrega a domicilio' })).toBeNull()
    expect(within(within(dialog).getByTestId('shipping-fields')).getAllByRole('textbox').map((i) => i.name)).toEqual(['city', 'agency', 'docId'])
    expect(within(dialog).queryByRole('radio', { name: /^Efectivo/ })).toBeNull()

    await userEvent.click(within(dialog).getByRole('radio', { name: /^Transferencia/ }))
    await userEvent.type(box(dialog, 'Distrito'), 'Los Olivos')
    await userEvent.type(box(dialog, 'Agencia / Sede de recojo'), 'Shalom Los Olivos')
    await userEvent.type(box(dialog, 'DNI / Carnet de Extranjería'), '45678912')
    await userEvent.type(box(dialog, 'Nombre completo'), 'Ana')
    await userEvent.type(box(dialog, 'Celular / WhatsApp'), '987654321')
    await userEvent.click(within(dialog).getByRole('checkbox', { name: /acepto las Políticas/ }))
    const text = waText(dialog)
    expect(text).toContain('*Entrega:* Shalom · Recojo en agencia — Los Olivos (envío se paga en destino)')
    expect(text).toContain('*Agencia:* Shalom Los Olivos')
    expect(text).not.toContain('*Dirección:*')
  })

  it('un borrador guardado con Shalom a domicilio se corrige a recojo en agencia', async () => {
    seed([{ code: 'VR1111', variant: null, qty: 1 }])
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ location: 'provincias', deliveryId: 'shalom', agencyMode: 'domicilio' }))
    renderApp('/')
    const dialog = await openPanel()
    expect(box(dialog, 'Agencia / Sede de recojo')).toBeInTheDocument()
    expect(within(dialog).queryByRole('textbox', { name: 'Dirección exacta y referencia' })).toBeNull()
  })

  it('Extranjero (DHL): ciudad / estado, dirección completa y código postal obligatorios; referencia opcional', async () => {
    seed([{ code: 'VR1111', variant: null, qty: 1 }])
    renderApp('/')
    const dialog = await openPanel()
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Extranjero' }))
    expect(box(dialog, 'Ciudad / Estado')).toBeInTheDocument()
    expect(box(dialog, 'Dirección física completa (calle, número, interior/apto)')).toBeInTheDocument()
    expect(box(dialog, 'Código postal (ZIP / Postal Code)')).toBeInTheDocument()
    expect(box(dialog, 'Referencia (opcional)')).toBeInTheDocument()
    expect(within(dialog).getByText(/Falta: país, ciudad \/ estado, dirección, código postal/)).toBeInTheDocument()
  })

  it('correo obligatorio con Izipay y opcional al coordinar por WhatsApp', async () => {
    seed([{ code: 'VR1111', variant: null, qty: 1 }])
    renderApp('/')
    const dialog = await openPanel()
    expect(box(dialog, 'Correo electrónico')).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('radio', { name: /^Yape/ }))
    expect(box(dialog, 'Correo electrónico (opcional)')).toBeInTheDocument()
  })

  it('recuerda los datos de entrega para la próxima compra (sin el pago ni las políticas)', async () => {
    seed([{ code: 'VR1111', variant: null, qty: 1 }])
    const first = renderApp('/')
    let dialog = await openPanel()
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Provincias (Perú)' }))
    await userEvent.type(box(dialog, 'Departamento / Provincia / Distrito'), 'Cusco / Cusco / Wanchaq')
    await userEvent.type(box(dialog, 'DNI / Carnet de Extranjería'), '45678912')
    await userEvent.type(box(dialog, 'Agencia / Sede de recojo'), 'Shalom Av. Sol')
    await userEvent.click(within(dialog).getByRole('checkbox', { name: /acepto las Políticas/ }))
    const saved = JSON.parse(localStorage.getItem(DRAFT_KEY))
    expect(saved).toMatchObject({ location: 'provincias', city: 'Cusco / Cusco / Wanchaq', docId: '45678912', agency: 'Shalom Av. Sol' })
    expect(saved).not.toHaveProperty('acceptedPolicies')
    expect(saved).not.toHaveProperty('paymentId')
    first.unmount()

    renderApp('/')
    dialog = await openPanel()
    expect(within(dialog).getByRole('radio', { name: 'Provincias (Perú)' })).toBeChecked()
    expect(box(dialog, 'Departamento / Provincia / Distrito')).toHaveValue('Cusco / Cusco / Wanchaq')
    expect(box(dialog, 'DNI / Carnet de Extranjería')).toHaveValue('45678912')
    expect(within(dialog).getByRole('checkbox', { name: /acepto las Políticas/ })).not.toBeChecked()
  })
})

describe('Autocompletado desde la cuenta del cliente', () => {
  it('precarga nombre, correo y celular desde customer_profiles', async () => {
    seed([{ code: 'VR1111', variant: null, qty: 1 }])
    renderApp('/', { customer: staticCustomer(SIGNED_IN) })
    const dialog = await openPanel()
    await waitFor(() => expect(box(dialog, 'Nombre completo')).toHaveValue('Ana Ruiz'))
    expect(box(dialog, 'Correo electrónico')).toHaveValue('ana.ruiz@example.com')
    expect(box(dialog, 'Celular / WhatsApp')).toHaveValue('999 111 222')
  })

  it('sin perfil usa el nombre y el correo de la sesión', async () => {
    seed([{ code: 'VR1111', variant: null, qty: 1 }])
    renderApp('/', { customer: staticCustomer({ ...SIGNED_IN, profile: null }) })
    const dialog = await openPanel()
    await waitFor(() => expect(box(dialog, 'Nombre completo')).toHaveValue('Ana (metadata)'))
    expect(box(dialog, 'Correo electrónico')).toHaveValue('ana@example.com')
    expect(box(dialog, 'Celular / WhatsApp')).toHaveValue('')
  })

  it('no pisa lo que el comprador ya escribió', async () => {
    seed([{ code: 'VR1111', variant: null, qty: 1 }])
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ location: 'lima', name: 'Ana Torres', phone: '911 222 333' }))
    renderApp('/', { customer: staticCustomer(SIGNED_IN) })
    const dialog = await openPanel()
    await waitFor(() => expect(box(dialog, 'Correo electrónico')).toHaveValue('ana.ruiz@example.com'))
    expect(box(dialog, 'Nombre completo')).toHaveValue('Ana Torres')
    expect(box(dialog, 'Celular / WhatsApp')).toHaveValue('911 222 333')
  })

  it('al cerrar sesión limpia lo precargado, pero conserva lo editado a mano', async () => {
    seed([{ code: 'VR1111', variant: null, qty: 1 }])
    const view = render(storeTree(staticCustomer(SIGNED_IN)))
    const dialog = await openPanel()
    await waitFor(() => expect(box(dialog, 'Nombre completo')).toHaveValue('Ana Ruiz'))
    const phone = box(dialog, 'Celular / WhatsApp')
    await userEvent.clear(phone)
    await userEvent.type(phone, '988 777 666')

    view.rerender(storeTree(staticCustomer()))
    await waitFor(() => expect(box(dialog, 'Nombre completo')).toHaveValue(''))
    expect(box(dialog, 'Correo electrónico')).toHaveValue('')
    expect(box(dialog, 'Celular / WhatsApp')).toHaveValue('988 777 666')
    expect(JSON.parse(localStorage.getItem(DRAFT_KEY))).toMatchObject({ name: '', email: '', phone: '988 777 666', prefilled: {} })
  })
})
