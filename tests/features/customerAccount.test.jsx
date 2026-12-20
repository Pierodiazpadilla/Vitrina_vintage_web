import { useState } from 'react'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../../src/App.jsx'
import { CustomerProvider, staticCustomer } from '../../src/lib/customer.jsx'
import Navbar from '../../src/features/layout/Navbar.jsx'
import ProfileTab from '../../src/features/account/ProfileTab.jsx'
import { CartProvider } from '../../src/features/cart/cartStore.js'
import { WishlistProvider } from '../../src/lib/wishlist.jsx'
import { CART_KEY } from '../../src/features/cart/cartStore.js'
import { COUPON_KEY } from '../../src/features/cart/CouponBox.jsx'
import { evaluateCoupon } from '../../src/shared/coupons.js'
import { LANG_KEY, CURRENCY_KEY } from '../../src/lib/locale.jsx'
import { addressToCheckout, checkoutToAddress, sameDelivery } from '../../src/shared/addresses.js'
import { deliveryProblems } from '../../src/shared/checkoutRules.js'
import { PRODUCTS } from '../fixtures/products.js'
import { LocationProbe } from './helpers.jsx'

const COUPONS = [
  { id: 'c1', code: 'VIP100', description_es: '10 % desde S/ 100', description_en: '10% from S/ 100', discount_type: 'percentage', discount_value: 10, min_purchase_pen: 100, max_uses: null, used_count: 0, requires_login: true, show_to_members: true, is_active: true, expires_at: null },
  { id: 'c2', code: 'FIJO20', description_es: 'S/ 20 menos', description_en: null, discount_type: 'fixed_pen', discount_value: 20, min_purchase_pen: 0, max_uses: null, used_count: 0, requires_login: false, show_to_members: false, is_active: true, expires_at: null },
]

const signedIn = (over = {}) => ({
  status: 'signed-in',
  user: { id: 'u1', email: 'ana@example.com' },
  profile: {
    user_id: 'u1', email: 'ana@example.com', full_name: 'Ana Ruiz', phone: '999 111 222', accepts_marketing: true, created_at: '2026-11-20T15:00:00Z',
    accepted_terms_at: '2026-12-08T15:00:00Z', accepted_cookies_at: '2026-12-08T15:00:00Z', terms_version: '2026-12-v1', marketing_consent_at: '2026-12-08T15:00:00Z',
  },
  ...over,
})

/** Cliente falso: valida con las mismas reglas que validate_coupon. */
function fakeCustomer(session = {}) {
  const loggedIn = session.status === 'signed-in'
  return staticCustomer({
    ...session,
    signIn: vi.fn(async () => null),
    signUp: vi.fn(async () => ({ error: null, needsConfirmation: true })),
    signOut: vi.fn(async () => {}),
    acceptTerms: vi.fn(async ({ acceptsMarketing, fullName }) => ({
      ...(session.profile ?? { user_id: 'u1', email: session.user?.email, full_name: fullName, created_at: '2026-12-08T15:00:00Z' }),
      accepts_marketing: acceptsMarketing, accepted_terms_at: '2026-12-08T16:00:00Z', terms_version: '2026-12-v1',
    })),
    updateProfile: vi.fn(async (form) => ({ ...session.profile, full_name: form.fullName })),
    listMemberCoupons: vi.fn(async () => COUPONS.filter((c) => c.show_to_members)),
    validateCoupon: vi.fn(async (code, sub) => evaluateCoupon(COUPONS.find((c) => c.code === code), { subtotalPen: sub, loggedIn })),
  })
}

function renderStore(path, customer) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App catalog={{ products: PRODUCTS, loading: false, error: null }} customer={customer} />
      <LocationProbe />
    </MemoryRouter>,
  )
}

async function openPanel() {
  await userEvent.click(screen.getByRole('button', { name: /Mis colecciones,|My collections/ }))
  return screen.findByRole('dialog', { name: /MIS COLECCIONES|MY COLLECTIONS/ }, { timeout: 5000 })
}

// precarga las páginas diferidas: la primera prueba no depende de lo que tarde el módulo
beforeAll(async () => {
  await Promise.all([import('../../src/features/account/AccountPage.jsx'), import('../../src/features/cart/CartPanel.jsx')])
}, 30000)
beforeEach(() => localStorage.clear())

describe('Header: Invitado / alias / primer nombre', () => {
  const link = () => screen.getByTestId('account-link')
  const text = () => screen.getByTestId('account-label')

  it('sin sesión dice "Invitado" y lleva a /cuenta (un solo enlace, visible en todas las resoluciones)', () => {
    renderStore('/', fakeCustomer())
    expect(link()).toHaveAccessibleName('Invitado — Iniciar sesión o ver mi cuenta')
    expect(link()).toHaveAttribute('href', '/cuenta')
    expect(link()).toHaveAttribute('title', 'Invitado')
    expect(link()).not.toHaveClass('hidden')
    expect(link().querySelector('svg')).not.toBeNull()
    expect(text()).toHaveTextContent(/^Invitado$/)
    expect(text()).not.toHaveClass('hidden')
    // "Invitado" sí se puede traducir; solo se protege el nombre de la persona
    expect(text()).not.toHaveClass('notranslate')
    expect(screen.getAllByTestId('account-link')).toHaveLength(1)
  })

  it('en inglés dice "Guest"', () => {
    localStorage.setItem(LANG_KEY, JSON.stringify('en'))
    renderStore('/', fakeCustomer())
    expect(text()).toHaveTextContent(/^Guest$/)
    expect(link()).toHaveAccessibleName('Guest — Sign in or view my account')
  })

  it('con sesión muestra el primer nombre, sin traducirlo', () => {
    renderStore('/', fakeCustomer(signedIn()))
    expect(text()).toHaveTextContent(/^Ana$/)
    expect(text()).toHaveClass('notranslate', 'truncate')
    expect(text()).toHaveAttribute('translate', 'no')
    expect(link()).toHaveAccessibleName('Mi cuenta: Ana')
  })

  it('con alias muestra el alias, y el completo en title', () => {
    localStorage.setItem(LANG_KEY, JSON.stringify('en'))
    const alias = 'Coleccionista Legendario'
    const base = signedIn()
    renderStore('/', fakeCustomer({ ...base, profile: { ...base.profile, alias } }))
    expect(text()).toHaveTextContent(alias)
    expect(link()).toHaveAttribute('title', alias)
    expect(link()).toHaveAccessibleName(`My account: ${alias}`)
  })

  it('mientras revisa la sesión no muestra "Invitado"', () => {
    renderStore('/', fakeCustomer({ status: 'loading', profileReady: false }))
    expect(text()).toHaveClass('invisible')
    expect(link()).toHaveAccessibleName('Mi cuenta')
  })
})

describe('Alias en Perfil', () => {
  /** Cliente falso de supabase-js con una sola fila de perfil: ejercita el estado compartido real de CustomerProvider. */
  function fakeClient() {
    let row = { ...signedIn().profile, alias: null }
    const updates = []
    const user = { id: 'u1', email: 'ana@example.com' }
    const client = {
      auth: {
        getSession: async () => ({ data: { session: { user } } }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      },
      from: () => {
        const q = {
          select: () => q,
          eq: () => q,
          update: (patch) => { updates.push(patch); row = { ...row, ...patch }; return q },
          maybeSingle: async () => ({ data: row, error: null }),
          single: async () => ({ data: row, error: null }),
        }
        return q
      },
    }
    return { client, updates }
  }

  it('guardar y borrar el alias cambia el botón del header al instante', async () => {
    const { client, updates } = fakeClient()
    render(
      <MemoryRouter initialEntries={['/cuenta']}>
        <CustomerProvider client={client}>
          <WishlistProvider><CartProvider><Navbar /></CartProvider></WishlistProvider>
          <ProfileTab />
        </CustomerProvider>
      </MemoryRouter>,
    )
    const input = await screen.findByLabelText('Alias / Apodo')
    const label = screen.getByTestId('account-label')
    expect(label).toHaveTextContent(/^Ana$/)
    expect(input).toHaveValue('')
    expect(input).toHaveAttribute('maxlength', '24')
    expect(input).toHaveAccessibleDescription(/en lugar de tu primer nombre/)

    await userEvent.type(input, '  Rey   Tazo ')
    expect(label).toHaveTextContent(/^Ana$/)
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    await waitFor(() => expect(screen.getByTestId('account-label')).toHaveTextContent(/^Rey Tazo$/))
    expect(updates.at(-1)).toMatchObject({ alias: 'Rey Tazo', full_name: 'Ana Ruiz' })
    expect(screen.getByText('Datos guardados.')).toBeInTheDocument()
    expect(input).toHaveValue('Rey Tazo')

    await userEvent.clear(input)
    await userEvent.type(input, '   ')
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    await waitFor(() => expect(screen.getByTestId('account-label')).toHaveTextContent(/^Ana$/))
    expect(updates.at(-1).alias).toBeNull()
  })
})

describe('/cuenta', () => {
  it('pestañas de iniciar sesión y crear cuenta; términos obligatorios y publicidad opcional, ambos sin marcar', async () => {
    const customer = fakeCustomer()
    renderStore('/cuenta', customer)
    expect(await screen.findByRole('tab', { name: 'Iniciar sesión', selected: true })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: 'Crear cuenta' }))
    const terms = screen.getByRole('checkbox', { name: /Acepto las Políticas/ })
    const marketing = screen.getByRole('checkbox', { name: /publicidad, novedades y cupones/ })
    expect(terms).not.toBeChecked()
    expect(terms).toBeRequired()
    expect(marketing).not.toBeChecked()
    await userEvent.type(screen.getByLabelText('Nombre completo'), 'Ana Ruiz')
    await userEvent.type(screen.getByLabelText('Correo'), 'ana@example.com')
    await userEvent.type(screen.getByLabelText('Contraseña'), 'secreta123')
    await userEvent.type(screen.getByLabelText('Teléfono (opcional)'), '999111222')
    await userEvent.click(terms)
    await userEvent.click(marketing)
    await userEvent.click(screen.getByRole('button', { name: 'Crear mi cuenta' }))
    expect(customer.signUp).toHaveBeenCalledWith({
      fullName: 'Ana Ruiz', email: 'ana@example.com', password: 'secreta123', phone: '999111222', acceptsMarketing: true, acceptsTerms: true,
    })
    // con confirmación de correo pendiente vuelve a "Iniciar sesión" con el aviso y el correo puesto
    expect(await screen.findByText(/Te enviamos un correo/)).toBeInTheDocument()
    expect(screen.getByLabelText('Correo')).toHaveValue('ana@example.com')
  })

  it('el registro valida antes de llamar a Supabase', async () => {
    const customer = fakeCustomer()
    renderStore('/cuenta', customer)
    await userEvent.click(await screen.findByRole('tab', { name: 'Crear cuenta' }))
    await userEvent.type(screen.getByLabelText('Contraseña'), 'corta')
    await userEvent.click(screen.getByRole('button', { name: 'Crear mi cuenta' }))
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Escribe tu nombre completo.')
    expect(alert).toHaveTextContent('al menos 8 caracteres')
    expect(customer.signUp).not.toHaveBeenCalled()
  })

  it('iniciar sesión envía correo y contraseña y muestra el error traducido', async () => {
    const customer = fakeCustomer()
    customer.signIn.mockResolvedValueOnce('account.err.credentials')
    renderStore('/cuenta', customer)
    await userEvent.type(await screen.findByLabelText('Correo'), 'ana@example.com')
    await userEvent.type(screen.getByLabelText('Contraseña'), 'mala')
    await userEvent.click(screen.getByRole('button', { name: 'Ingresar' }))
    expect(customer.signIn).toHaveBeenCalledWith('ana@example.com', 'mala')
    expect(await screen.findByRole('alert')).toHaveTextContent('Correo o contraseña incorrectos.')
  })

  it('con sesión: datos del comprador y cupones para miembros con "Copiar código"', async () => {
    const writeText = vi.fn(async () => {})
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    const customer = fakeCustomer(signedIn())
    renderStore('/cuenta', customer)
    expect(await screen.findByText('¡Hola, Ana!')).toBeInTheDocument()
    expect(screen.getByTestId('profile-email')).toHaveTextContent('ana@example.com')
    expect(screen.getByLabelText('Nombre completo')).toHaveValue('Ana Ruiz')
    expect(screen.getByLabelText('País del teléfono')).toHaveValue('PE')
    await userEvent.click(screen.getByRole('tab', { name: 'Mis cupones' }))
    const ticket = await screen.findByTestId('member-coupon-VIP100')
    expect(within(ticket).getByText('10 % de descuento')).toBeInTheDocument()
    expect(within(ticket).getByText('Compra mínima S/ 100.00')).toBeInTheDocument()
    expect(screen.queryByTestId('member-coupon-FIJO20')).toBeNull()
    await userEvent.click(within(ticket).getByRole('button', { name: 'Copiar el código VIP100' }))
    expect(writeText).toHaveBeenCalledWith('VIP100')
    expect(await within(ticket).findByText('¡Copiado!')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: 'Perfil' }))
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }))
    expect(customer.signOut).toHaveBeenCalled()
  })

  it('Perfil: guarda el documento (opcional) y avisa si está incompleto', async () => {
    const customer = fakeCustomer(signedIn())
    renderStore('/cuenta', customer)
    const type = await screen.findByLabelText('Tipo de documento (opcional)')
    expect(type).toHaveValue('')
    expect(screen.queryByLabelText('Número de documento')).toBeNull()
    await userEvent.selectOptions(type, 'other')
    await userEvent.type(screen.getByLabelText('Número de documento'), 'l-98765')
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Completa el documento')
    expect(customer.updateProfile).not.toHaveBeenCalled()
    await userEvent.type(screen.getByLabelText('Nombre del documento'), 'Licencia')
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    expect(customer.updateProfile).toHaveBeenCalledWith(expect.objectContaining({ documentType: 'other', documentTypeOther: 'Licencia', documentNumber: 'L98765' }))
  })

  it('Mis pedidos: pide solo los de la cuenta y muestra estado, comisión y total; vacío explica lo de invitado', async () => {
    const order = {
      id: 'o1', order_code: 'VV-2026-0009', status: 'expired', created_at: '2026-12-18T15:00:00Z', delivery_method: 'shalom',
      delivery_details: { location: 'lima', city: 'Los Olivos', agency: 'Shalom Los Olivos', payment_fee: 5, payment_fee_pct: 5 },
      items: [{ code: 'VR1111', title: 'Álbum X', qty: 2, unit_price_pen: 50 }], currency: 'PEN',
      subtotal_pen: 100, shipping_pen: 0, discount_pen: 0, total_pen: 105, total_charged: 105, coupon_code: null,
    }
    const listOrders = vi.fn(async () => [order])
    const first = renderStore('/cuenta?tab=pedidos', { ...fakeCustomer(signedIn()), listOrders })
    const card = await screen.findByTestId('my-order-VV-2026-0009')
    expect(listOrders).toHaveBeenCalledWith('u1')
    expect(card).toHaveTextContent('Cancelado')
    expect(card).toHaveTextContent('Comisión por tarjeta (5 %)S/ 5.00')
    expect(card).toHaveTextContent('TotalS/ 105.00')
    first.unmount()
    renderStore('/cuenta?tab=pedidos', { ...fakeCustomer(signedIn()), listOrders: async () => [] })
    expect(await screen.findByText(/solo aparecen los pedidos pagados en línea con tu sesión iniciada/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Escríbenos: 941 392 619/ }).getAttribute('href')).toContain('wa.me/51941392619')
  })
})

describe('Libreta de direcciones', () => {
  const HOME = {
    id: 'a1', label: 'Casa', destination: 'provincia', courier: 'olva', delivery_mode: 'domicilio', meeting_point: null,
    department: 'Arequipa', province: 'Arequipa', district: 'Cayma', agency: null, address: 'Calle 1', reference: null,
    postal_code: null, country_code: null, city: null, dni: '12345678', is_default: true,
  }
  const book = (rows) => ({ listAddresses: vi.fn(async () => rows), saveAddress: vi.fn(async () => {}) })

  it('crea una dirección de agencia Shalom con las reglas del checkout', async () => {
    const api = book([])
    renderStore('/cuenta?tab=direcciones', { ...fakeCustomer(signedIn()), ...api })
    await userEvent.click(await screen.findByRole('button', { name: 'Agregar dirección' }))
    const form = within(screen.getByTestId('address-form'))
    await userEvent.click(form.getByRole('radio', { name: 'Provincias (Perú)' }))
    await userEvent.click(form.getByRole('radio', { name: /^Shalom/ }))
    await userEvent.click(form.getByRole('button', { name: 'Guardar dirección' }))
    expect(form.getByRole('alert')).toHaveTextContent('nombre de la dirección')
    expect(api.saveAddress).not.toHaveBeenCalled()
    await userEvent.type(form.getByLabelText('Nombre de la dirección'), 'Agencia')
    await userEvent.type(form.getByRole('textbox', { name: 'Departamento / Provincia / Distrito' }), 'Cusco / Cusco / Wanchaq')
    await userEvent.type(form.getByRole('textbox', { name: 'Agencia / Sede de recojo' }), 'Shalom Wanchaq')
    await userEvent.type(form.getByRole('textbox', { name: 'DNI / Carnet de Extranjería' }), '12345678')
    await userEvent.click(form.getByRole('button', { name: 'Guardar dirección' }))
    expect(api.saveAddress).toHaveBeenCalledWith('u1', expect.objectContaining({
      label: 'Agencia', destination: 'provincia', courier: 'shalom', delivery_mode: 'agencia', department: 'Cusco', province: 'Cusco',
      district: 'Wanchaq', agency: 'Shalom Wanchaq', dni: '12345678', address: null, is_default: true,
    }), null)
  }, 15000)

  it('en el carrito precarga la predeterminada solo si la entrega está vacía y guarda una nueva al enviar', async () => {
    localStorage.setItem(CART_KEY, JSON.stringify([{ code: 'VR1111', variant: null, qty: 1 }]))
    const api = book([HOME])
    const first = renderStore('/', { ...fakeCustomer(signedIn()), ...api })
    let dialog = await openPanel()
    expect(await within(dialog).findByRole('textbox', { name: 'Departamento / Provincia / Distrito' })).toHaveValue('Arequipa / Arequipa / Cayma')
    expect(within(dialog).getByRole('button', { name: /^Casa/ })).toHaveAttribute('aria-pressed', 'true')
    expect(within(dialog).queryByTestId('save-address')).toBeNull()
    const street = within(dialog).getByRole('textbox', { name: 'Dirección exacta y referencia' })
    await userEvent.clear(street)
    await userEvent.type(street, 'Calle 2')
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Guardar en mi libreta de envío' }))
    await userEvent.click(within(dialog).getByRole('radio', { name: /^Yape/ }))
    await userEvent.click(within(dialog).getByRole('checkbox', { name: /acepto las Políticas/ }))
    await userEvent.click(within(dialog).getByRole('link', { name: /WhatsApp/ }))
    expect(api.saveAddress).toHaveBeenCalledWith('u1', expect.objectContaining({ address: 'Calle 2', label: 'Cayma', is_default: false }), null)
    first.unmount()

    // lo escrito a mano no se pisa al volver; al cerrar sesión se borra lo que vino de la libreta
    const second = renderStore('/', { ...fakeCustomer(signedIn()), ...api })
    dialog = await openPanel()
    await within(dialog).findByTestId('saved-addresses')
    expect(within(dialog).getByRole('textbox', { name: 'Dirección exacta y referencia' })).toHaveValue('Calle 2')
    await userEvent.click(within(dialog).getByRole('button', { name: /^Casa/ }))
    expect(within(dialog).getByRole('textbox', { name: 'Dirección exacta y referencia' })).toHaveValue('Calle 1')
    second.unmount()
    renderStore('/', fakeCustomer())
    dialog = await openPanel()
    expect(within(dialog).getByRole('radio', { name: 'Lima y Callao' })).toBeChecked()
    expect(within(dialog).queryByTestId('saved-addresses')).toBeNull()
    expect(localStorage.getItem('vv:checkout:v2')).not.toContain('12345678')
  }, 20000)
})

describe('Libreta en Lima y Callao', () => {
  const base = {
    id: 'a9', label: 'Casa', destination: 'lima', courier: 'motorizado-indrive', delivery_mode: null, meeting_point: null, department: null,
    agency: null, reference: null, postal_code: null, country_code: null, city: null, dni: null, is_default: false,
  }

  it('la dirección desglosada va y vuelve completa', () => {
    const row = { ...base, province: 'Callao', district: 'La Punta', address: 'Jr. Bolognesi', address_number: '345', address_unit: 'Dpto. 2' }
    const state = addressToCheckout(row)
    expect(state).toMatchObject({ province: 'Callao', city: 'La Punta', address: 'Jr. Bolognesi', addressNumber: '345', addressUnit: 'Dpto. 2' })
    expect(checkoutToAddress(state)).toMatchObject({ province: 'Callao', district: 'La Punta', address: 'Jr. Bolognesi', address_number: '345', address_unit: 'Dpto. 2' })
    expect(sameDelivery(state, row)).toBe(true)
  })

  it('una antigua (solo distrito y dirección) recupera la provincia y solo pide el número', () => {
    const row = { ...base, province: null, district: 'surco', address: 'Av. Primavera 123' }
    const state = addressToCheckout(row)
    expect(state).toMatchObject({ province: 'Lima', city: 'Santiago de Surco', address: 'Av. Primavera 123', addressNumber: '' })
    expect(deliveryProblems(state)).toEqual(['missing.addressNumber'])
    expect(sameDelivery(state, row)).toBe(true)
  })
})

describe('Cupón en Mi lista', () => {
  const seed = (qty) => localStorage.setItem(CART_KEY, JSON.stringify([{ code: 'VR1111', variant: null, qty }]))

  it('aplica el cupón, muestra el descuento en PEN y USD y lo revalida al bajar del mínimo', async () => {
    seed(2) // 2 × S/ 50 = S/ 100
    const customer = fakeCustomer(signedIn())
    renderStore('/', customer)
    const dialog = await openPanel()
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Cupón de descuento' }), 'vip 100')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Aplicar' }))
    expect(await within(dialog).findByText('Cupón VIP100 aplicado')).toBeInTheDocument()
    expect(customer.validateCoupon).toHaveBeenLastCalledWith('VIP100', 100)
    const row = within(dialog).getByTestId('summary-coupon')
    expect(row).toHaveTextContent('-S/ 10.00')
    expect(row).toHaveTextContent('≈ -$ 2.67 USD')
    expect(within(dialog).getByTestId('order-total')).toHaveTextContent('S/ 94.50')

    await userEvent.click(within(dialog).getByRole('button', { name: 'Quitar uno' }))
    // al instante deja de descontar y el servidor confirma el motivo
    expect(within(dialog).queryByTestId('summary-coupon')).toBeNull()
    expect(await within(dialog).findByText('Este cupón requiere una compra mínima de S/ 100.00.')).toBeInTheDocument()
    await waitFor(() => expect(customer.validateCoupon).toHaveBeenLastCalledWith('VIP100', 50))
    expect(within(dialog).getByTestId('order-total')).toHaveTextContent('S/ 52.50')

    // vuelve a subir: el cupón se aplica solo otra vez
    await userEvent.click(within(dialog).getByRole('button', { name: 'Agregar uno' }))
    expect(await within(dialog).findByText('Cupón VIP100 aplicado')).toBeInTheDocument()

    await userEvent.click(within(dialog).getByRole('button', { name: 'Quitar el cupón VIP100' }))
    expect(within(dialog).queryByTestId('summary-coupon')).toBeNull()
    expect(within(dialog).getByRole('textbox', { name: 'Cupón de descuento' })).toBeInTheDocument()
  })

  it('cupón solo para registrados sin sesión: pide ingresar', async () => {
    seed(2)
    renderStore('/', fakeCustomer())
    const dialog = await openPanel()
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Cupón de descuento' }), 'VIP100')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Aplicar' }))
    expect(await within(dialog).findByText('Inicia sesión o crea tu cuenta para usar este cupón.')).toBeInTheDocument()
    expect(within(dialog).getByRole('link', { name: 'Ingresar o crear cuenta' })).toHaveAttribute('href', '/cuenta')
  })

  it('el mensaje de WhatsApp en inglés y USD incluye el código y el monto descontado', async () => {
    seed(1)
    localStorage.setItem(COUPON_KEY, JSON.stringify('FIJO20'))
    localStorage.setItem(LANG_KEY, JSON.stringify('en'))
    localStorage.setItem(CURRENCY_KEY, JSON.stringify('USD'))
    renderStore('/', fakeCustomer())
    const dialog = await openPanel()
    expect(await within(dialog).findByText('Coupon FIJO20 applied')).toBeInTheDocument()
    const row = within(dialog).getByTestId('summary-coupon')
    expect(row).toHaveTextContent('-$ 5.33 USD')
    expect(row).toHaveTextContent('≈ -S/ 20.00')
    await userEvent.click(within(dialog).getByRole('radio', { name: /^Yape/ }))
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Full name' }), 'Ana')
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Mobile / WhatsApp' }), '987654321')
    await userEvent.selectOptions(within(dialog).getByRole('combobox', { name: /meeting point/i }), within(dialog).getAllByRole('option')[1].value)
    await userEvent.click(within(dialog).getByRole('checkbox', { name: /policies/i }))
    const link = within(dialog).getByRole('link', { name: /Arrange order on WhatsApp/ })
    const text = decodeURIComponent(link.getAttribute('href').split('text=')[1])
    expect(text).toContain('*Coupon:* FIJO20 — -$ 5.33 USD (-S/ 20.00)')
    expect(text).toContain('*Total:* $ 8.00 USD (S/ 30.00)')
  })

  it('mientras se valida el cupón no se puede enviar', async () => {
    seed(2)
    const customer = fakeCustomer(signedIn())
    let release
    customer.validateCoupon.mockImplementation(() => new Promise((r) => { release = () => r({ valid: false, reason: 'expired' }) }))
    renderStore('/', customer)
    const dialog = await openPanel()
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Cupón de descuento' }), 'VIP100')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Aplicar' }))
    expect(within(dialog).getByText('Validando el cupón…')).toBeInTheDocument()
    expect(within(dialog).getByText(/esperar la validación del cupón/)).toBeInTheDocument()
    await waitFor(() => expect(release).toBeTypeOf('function'))
    release()
    expect(await within(dialog).findByText('Ese cupón ya venció.')).toBeInTheDocument()
  })
})

describe('Consentimiento legal en el registro', () => {
  async function fillSignUp() {
    await userEvent.click(await screen.findByRole('tab', { name: 'Crear cuenta' }))
    await userEvent.type(screen.getByLabelText('Nombre completo'), 'Ana Ruiz')
    await userEvent.type(screen.getByLabelText('Correo'), 'ana@example.com')
    await userEvent.type(screen.getByLabelText('Contraseña'), 'secreta123')
  }

  it('sin aceptar las políticas no se crea la cuenta', async () => {
    const customer = fakeCustomer()
    renderStore('/cuenta', customer)
    await fillSignUp()
    await userEvent.click(screen.getByRole('button', { name: 'Crear mi cuenta' }))
    expect(screen.getByRole('alert')).toHaveTextContent('debes aceptar las Políticas, Términos y Condiciones')
    expect(screen.getByTestId('accept-terms')).toHaveAttribute('aria-invalid', 'true')
    expect(customer.signUp).not.toHaveBeenCalled()
    // solo con publicidad tampoco alcanza: son consentimientos separados
    await userEvent.click(screen.getByTestId('accept-marketing'))
    await userEvent.click(screen.getByRole('button', { name: 'Crear mi cuenta' }))
    expect(customer.signUp).not.toHaveBeenCalled()
    await userEvent.click(screen.getByTestId('accept-terms'))
    await userEvent.click(screen.getByRole('button', { name: 'Crear mi cuenta' }))
    expect(customer.signUp).toHaveBeenCalledWith(expect.objectContaining({ acceptsTerms: true, acceptsMarketing: true }))
  })

  it('leer los términos abre un modal y al volver el formulario conserva lo escrito', async () => {
    renderStore('/cuenta', fakeCustomer())
    await fillSignUp()
    await userEvent.click(screen.getByRole('button', { name: 'Leer términos y políticas' }))
    const dialog = screen.getByRole('dialog', { name: 'TÉRMINOS Y POLÍTICAS' })
    expect(dialog).toHaveTextContent('2026-12-v1')
    expect(dialog).toHaveTextContent('Ley N° 29733')
    expect(dialog).toHaveTextContent('acceso, rectificación, cancelación y oposición')
    expect(within(dialog).getByRole('link', { name: 'Ver la guía completa' })).toHaveAttribute('target', '_blank')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Volver al formulario' }))
    expect(screen.queryByTestId('legal-dialog')).toBeNull()
    expect(screen.getByLabelText('Nombre completo')).toHaveValue('Ana Ruiz')
    expect(screen.getByLabelText('Correo')).toHaveValue('ana@example.com')
    expect(screen.getByRole('link', { name: 'Abrir la guía en otra pestaña' })).toHaveAttribute('href', '/politicas#legal')
  })

  it('"Continuar con Google" se ve siempre, en Iniciar sesión y en Crear cuenta, con el logo de Google', async () => {
    renderStore('/cuenta', fakeCustomer())
    for (const tab of ['Iniciar sesión', 'Crear cuenta']) {
      await userEvent.click(await screen.findByRole('tab', { name: tab }))
      const google = screen.getByRole('button', { name: 'Continuar con Google' })
      expect(google).toBe(screen.getByTestId('google-signin'))
      expect(google.querySelector('svg')).not.toBeNull()
    }
  })

  it('con Google activo en Supabase, el clic inicia el flujo OAuth', async () => {
    const on = { ...fakeCustomer(), googleEnabled: vi.fn(async () => true), signInWithGoogle: vi.fn(async () => null) }
    renderStore('/cuenta', on)
    await userEvent.click(await screen.findByRole('button', { name: 'Continuar con Google' }))
    expect(on.googleEnabled).toHaveBeenCalled()
    expect(on.signInWithGoogle).toHaveBeenCalled()
  })

  it('con Google desactivado en Supabase, muestra un aviso amable (no de error) y no redirige', async () => {
    const off = { ...fakeCustomer(), googleEnabled: async () => false, signInWithGoogle: vi.fn(async () => null) }
    renderStore('/cuenta', off)
    await userEvent.click(await screen.findByRole('button', { name: 'Continuar con Google' }))
    const notice = (await screen.findByTestId('google-soon')).closest('p')
    expect(notice).toHaveAttribute('role', 'status')
    expect(notice).toHaveTextContent('El acceso con Google se habilitará en breve')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(off.signInWithGoogle).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Continuar con Google' })).toBeEnabled()
  })
})

describe('Paso de confirmación legal (primer ingreso con Google)', () => {
  const googleUser = { id: 'g1', email: 'gabo@example.com', user_metadata: { full_name: 'Gabo Google', avatar_url: 'x' } }
  const googleProfile = { user_id: 'g1', email: 'gabo@example.com', full_name: 'Gabo Google', phone: null, accepts_marketing: false, created_at: '2026-12-08T15:00:00Z', accepted_terms_at: null, terms_version: null }

  function Wrapper({ initial }) {
    // estado real: acceptTerms actualiza el perfil y la página deja pasar
    const [profile, setProfile] = useState(initial.profile)
    const customer = {
      ...fakeCustomer(initial),
      profile,
      acceptTerms: vi.fn(async ({ acceptsMarketing, fullName }) => {
        const next = { ...(profile ?? { user_id: 'g1', email: 'gabo@example.com', created_at: '2026-12-08T15:00:00Z', phone: null }), full_name: profile?.full_name ?? fullName, accepts_marketing: acceptsMarketing, accepted_terms_at: '2026-12-08T16:00:00Z', terms_version: '2026-12-v1' }
        Wrapper.calls.push({ acceptsMarketing, fullName })
        setProfile(next)
        return next
      }),
    }
    return (
      <MemoryRouter initialEntries={['/cuenta']}>
        <App catalog={{ products: PRODUCTS, loading: false, error: null }} customer={customer} />
      </MemoryRouter>
    )
  }
  Wrapper.calls = []
  beforeEach(() => { Wrapper.calls = [] })

  it('sin aceptación registrada bloquea /cuenta hasta confirmar; la publicidad es opcional', async () => {
    render(<Wrapper initial={{ status: 'signed-in', user: googleUser, profile: googleProfile }} />)
    const gate = await screen.findByTestId('consent-gate')
    expect(within(gate).getByRole('heading', { name: 'UN ÚLTIMO PASO' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: /CUPONES/i })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Tus datos de comprador' })).toBeNull()
    // ya tiene perfil: no pide el nombre
    expect(within(gate).queryByLabelText('Nombre completo')).toBeNull()
    expect(within(gate).getByTestId('accept-marketing')).not.toBeChecked()
    await userEvent.click(within(gate).getByRole('button', { name: 'Confirmar y continuar' }))
    expect(within(gate).getByRole('alert')).toHaveTextContent('debes aceptar las Políticas')
    expect(Wrapper.calls).toEqual([])
    await userEvent.click(within(gate).getByTestId('accept-terms'))
    await userEvent.click(within(gate).getByRole('button', { name: 'Confirmar y continuar' }))
    expect(Wrapper.calls).toEqual([{ acceptsMarketing: false, fullName: null }])
    expect(await screen.findByRole('heading', { name: 'Tus datos de comprador' })).toBeInTheDocument()
    expect(screen.queryByTestId('consent-gate')).toBeNull()
    expect(screen.getByTestId('consent-record')).toHaveTextContent('versión 2026-12-v1')
  })

  it('sin perfil todavía: pide el nombre (prellenado desde Google) y crea el perfil al aceptar', async () => {
    render(<Wrapper initial={{ status: 'signed-in', user: googleUser, profile: null }} />)
    const gate = await screen.findByTestId('consent-gate')
    const name = within(gate).getByLabelText('Nombre completo')
    expect(name).toHaveValue('Gabo Google')
    await userEvent.clear(name)
    await userEvent.click(within(gate).getByTestId('accept-terms'))
    await userEvent.click(within(gate).getByRole('button', { name: 'Confirmar y continuar' }))
    expect(within(gate).getByRole('alert')).toHaveTextContent('Escribe tu nombre completo.')
    await userEvent.type(name, 'Gabriel G.')
    await userEvent.click(within(gate).getByTestId('accept-marketing'))
    await userEvent.click(within(gate).getByRole('button', { name: 'Confirmar y continuar' }))
    expect(Wrapper.calls).toEqual([{ acceptsMarketing: true, fullName: 'Gabriel G.' }])
    expect(await screen.findByText('¡Hola, Gabriel!')).toBeInTheDocument()
  })

  it('mientras carga el perfil no muestra el paso legal', () => {
    render(<Wrapper initial={{ status: 'signed-in', user: googleUser, profile: null, profileReady: false }} />)
    expect(screen.queryByTestId('consent-gate')).toBeNull()
  })

  it('quien ya aceptó entra directo', async () => {
    renderStore('/cuenta', fakeCustomer(signedIn()))
    expect(await screen.findByRole('heading', { name: 'Tus datos de comprador' })).toBeInTheDocument()
    expect(screen.queryByTestId('consent-gate')).toBeNull()
  })
})
