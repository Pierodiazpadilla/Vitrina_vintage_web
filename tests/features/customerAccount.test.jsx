import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../../src/App.jsx'
import { staticCustomer } from '../../src/lib/customer.jsx'
import { CART_KEY } from '../../src/features/cart/cartStore.js'
import { COUPON_KEY } from '../../src/features/cart/CouponBox.jsx'
import { evaluateCoupon } from '../../src/shared/coupons.js'
import { LANG_KEY, CURRENCY_KEY } from '../../src/lib/locale.jsx'
import { PRODUCTS } from '../fixtures/products.js'
import { LocationProbe } from './helpers.jsx'

const COUPONS = [
  { id: 'c1', code: 'VIP100', description_es: '10 % desde S/ 100', description_en: '10% from S/ 100', discount_type: 'percentage', discount_value: 10, min_purchase_pen: 100, max_uses: null, used_count: 0, requires_login: true, show_to_members: true, is_active: true, expires_at: null },
  { id: 'c2', code: 'FIJO20', description_es: 'S/ 20 menos', description_en: null, discount_type: 'fixed_pen', discount_value: 20, min_purchase_pen: 0, max_uses: null, used_count: 0, requires_login: false, show_to_members: false, is_active: true, expires_at: null },
]

const signedIn = (over = {}) => ({
  status: 'signed-in',
  user: { id: 'u1', email: 'ana@example.com' },
  profile: { user_id: 'u1', email: 'ana@example.com', full_name: 'Ana Ruiz', phone: '999 111 222', accepts_marketing: true, created_at: '2026-11-20T15:00:00Z' },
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
  await userEvent.click(screen.getByRole('button', { name: /Mi lista de pedido|My order list/ }))
  return screen.findByRole('dialog', { name: /MI LISTA|MY LIST/ }, { timeout: 5000 })
}

beforeEach(() => localStorage.clear())

describe('Header: Ingresar / Mi cuenta', () => {
  it('sin sesión el ícono de cuenta se llama "Ingresar" (también en la fila del buscador en móvil)', () => {
    renderStore('/', fakeCustomer())
    expect(screen.getByTestId('account-link')).toHaveAccessibleName('Ingresar')
    expect(screen.getByTestId('account-link-mobile')).toHaveAccessibleName('Ingresar')
    expect(screen.getByTestId('account-link-mobile')).toHaveAttribute('href', '/cuenta')
  })

  it('con sesión muestra "Mi cuenta" y en inglés "My account"', () => {
    localStorage.setItem(LANG_KEY, JSON.stringify('en'))
    renderStore('/', fakeCustomer(signedIn()))
    expect(screen.getByTestId('account-link')).toHaveAccessibleName('My account')
  })
})

describe('/cuenta', () => {
  it('pestañas de iniciar sesión y crear cuenta; el registro manda los datos con novedades marcado por defecto', async () => {
    const customer = fakeCustomer()
    renderStore('/cuenta', customer)
    expect(await screen.findByRole('tab', { name: 'Iniciar sesión', selected: true })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: 'Crear cuenta' }))
    const marketing = screen.getByRole('checkbox', { name: /cupones y novedades/ })
    expect(marketing).toBeChecked()
    await userEvent.type(screen.getByLabelText('Nombre completo'), 'Ana Ruiz')
    await userEvent.type(screen.getByLabelText('Correo'), 'ana@example.com')
    await userEvent.type(screen.getByLabelText('Contraseña'), 'secreta123')
    await userEvent.type(screen.getByLabelText('Teléfono (opcional)'), '999111222')
    await userEvent.click(screen.getByRole('button', { name: 'Crear mi cuenta' }))
    expect(customer.signUp).toHaveBeenCalledWith({ fullName: 'Ana Ruiz', email: 'ana@example.com', password: 'secreta123', phone: '999111222', acceptsMarketing: true })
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
    const ticket = await screen.findByTestId('member-coupon-VIP100')
    expect(within(ticket).getByText('10 % de descuento')).toBeInTheDocument()
    expect(within(ticket).getByText('Compra mínima S/ 100.00')).toBeInTheDocument()
    expect(screen.queryByTestId('member-coupon-FIJO20')).toBeNull()
    await userEvent.click(within(ticket).getByRole('button', { name: 'Copiar el código VIP100' }))
    expect(writeText).toHaveBeenCalledWith('VIP100')
    expect(await within(ticket).findByText('¡Copiado!')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }))
    expect(customer.signOut).toHaveBeenCalled()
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
    expect(within(dialog).getByTestId('order-total')).toHaveTextContent('S/ 90.00')

    await userEvent.click(within(dialog).getByRole('button', { name: 'Quitar uno' }))
    // al instante deja de descontar y el servidor confirma el motivo
    expect(within(dialog).queryByTestId('summary-coupon')).toBeNull()
    expect(await within(dialog).findByText('Este cupón requiere una compra mínima de S/ 100.00.')).toBeInTheDocument()
    await waitFor(() => expect(customer.validateCoupon).toHaveBeenLastCalledWith('VIP100', 50))
    expect(within(dialog).getByTestId('order-total')).toHaveTextContent('S/ 50.00')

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
    await userEvent.click(within(dialog).getByRole('radio', { name: /Yape/ }))
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Ana')
    await userEvent.selectOptions(within(dialog).getByRole('combobox', { name: /meeting point/i }), within(dialog).getAllByRole('option')[1].value)
    await userEvent.click(within(dialog).getByRole('checkbox', { name: /policies/i }))
    const link = within(dialog).getByRole('link', { name: /Send order on WhatsApp/ })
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
