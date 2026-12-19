import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { fakeApi, renderAdmin } from './adminHelpers.jsx'

const COUPON = {
  id: 'c1', code: 'VIP10', description_es: '10 % VIP', description_en: null, discount_type: 'percentage', discount_value: '10.00',
  min_purchase_pen: '100.00', max_uses: 5, used_count: 2, requires_login: true, show_to_members: true, is_active: true,
  expires_at: null, created_at: '2026-11-28T12:00:00Z',
}

const CUSTOMERS = [
  { user_id: 'u1', full_name: 'Ana Ruiz', email: 'ana@example.com', phone: '999', accepts_marketing: true, created_at: '2026-11-28T12:00:00Z' },
  { user_id: 'u2', full_name: 'Luis Soto', email: 'luis@example.com', phone: null, accepts_marketing: false, created_at: '2026-11-27T12:00:00Z' },
]

function api(over = {}) {
  return fakeApi({
    listCoupons: vi.fn(async () => [COUPON]),
    createCoupon: vi.fn(async (form) => ({ ...COUPON, id: 'c2', code: form.code, description_es: form.description_es, used_count: 0 })),
    updateCoupon: vi.fn(async (id, patch) => ({ ...COUPON, ...patch })),
    deleteCoupon: vi.fn(async () => undefined),
    listCustomers: vi.fn(async () => CUSTOMERS),
    ...over,
  })
}

// La pantalla se carga con lazy(): se precarga para que la primera prueba no dependa de la carga de la máquina.
beforeAll(async () => {
  await import('../../src/features/admin/CouponsAdmin.jsx')
})

describe('/admin/promos/cupones', () => {
  it('aparece en el menú del panel', async () => {
    renderAdmin('/admin/promos/cupones', { api: api() })
    expect(await screen.findByRole('link', { name: 'Cupones' }, { timeout: 5000 })).toHaveAttribute('href', '/admin/promos/cupones')
    expect(await screen.findByRole('heading', { name: 'CUPONES' }, { timeout: 5000 })).toBeInTheDocument()
  })

  it('crea un cupón con las opciones de registro y visibilidad', async () => {
    const a = api()
    renderAdmin('/admin/promos/cupones', { api: a })
    const form = await screen.findByRole('form', { name: 'Nuevo cupón' })
    await userEvent.type(within(form).getByLabelText(/Código/), 'navidad 15')
    await userEvent.click(within(form).getByRole('radio', { name: 'S/ Monto fijo' }))
    await userEvent.type(within(form).getByLabelText('Descuento (S/)'), '15')
    await userEvent.type(within(form).getByLabelText(/Compra mínima/), '80')
    await userEvent.type(within(form).getByLabelText('Descripción (español)'), 'S/ 15 en Navidad')
    await userEvent.click(within(form).getByRole('checkbox', { name: 'Solo para clientes registrados' }))
    await userEvent.click(within(form).getByRole('button', { name: 'Crear cupón' }))
    await waitFor(() => expect(a.createCoupon).toHaveBeenCalled())
    expect(a.createCoupon.mock.calls[0][0]).toMatchObject({
      code: 'NAVIDAD15', discount_type: 'fixed_pen', discount_value: '15', min_purchase_pen: '80', requires_login: false, show_to_members: true,
    })
    expect(await screen.findByTestId('coupon-NAVIDAD15')).toBeInTheDocument()
  })

  it('muestra los errores del formulario sin llamar a la base', async () => {
    const a = api()
    renderAdmin('/admin/promos/cupones', { api: a })
    const form = await screen.findByRole('form', { name: 'Nuevo cupón' })
    await userEvent.click(within(form).getByRole('button', { name: 'Crear cupón' }))
    expect(within(form).getByRole('alert')).toHaveTextContent('Escribe la descripción en español.')
    expect(a.createCoupon).not.toHaveBeenCalled()
  })

  it('activa/desactiva, suma usos y elimina', async () => {
    const a = api()
    vi.spyOn(globalThis, 'confirm').mockReturnValue(true)
    renderAdmin('/admin/promos/cupones', { api: a })
    const row = await screen.findByTestId('coupon-VIP10')
    expect(row).toHaveTextContent('Usos 2/5')
    await userEvent.click(within(row).getByRole('button', { name: 'Desactivar' }))
    expect(a.updateCoupon).toHaveBeenCalledWith('c1', { is_active: false })
    expect(await within(row).findByRole('button', { name: 'Activar' })).toBeInTheDocument()
    await userEvent.click(within(row).getByRole('button', { name: '+1 uso' }))
    expect(a.updateCoupon).toHaveBeenLastCalledWith('c1', { used_count: 3 })
    await userEvent.click(within(row).getByRole('button', { name: 'Eliminar' }))
    await waitFor(() => expect(screen.queryByTestId('coupon-VIP10')).toBeNull())
    expect(a.deleteCoupon).toHaveBeenCalledWith('c1')
  })

  it('clientes: tabla, buscador, copiar correos (solo suscritos) y exportar CSV', async () => {
    const writeText = vi.fn(async () => {})
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    URL.createObjectURL = vi.fn(() => 'blob:x')
    URL.revokeObjectURL = vi.fn()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    renderAdmin('/admin/promos/cupones', { api: api() })
    await userEvent.click(await screen.findByRole('link', { name: 'Clientes registrados' }))
    expect(await screen.findByTestId('customer-ana@example.com')).toHaveTextContent('Suscrito')
    expect(screen.getByTestId('customer-luis@example.com')).toHaveTextContent('No')

    await userEvent.click(screen.getByRole('button', { name: 'Copiar correos (1)' }))
    expect(writeText).toHaveBeenCalledWith('ana@example.com')
    expect(await screen.findByText(/1 correos copiados/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Exportar CSV' }))
    expect(click).toHaveBeenCalled()
    const blob = URL.createObjectURL.mock.calls[0][0]
    const csv = await new Promise((done) => {
      const reader = new FileReader()
      reader.onload = () => done(reader.result)
      reader.readAsText(blob)
    })
    expect(csv).toContain('Ana Ruiz,ana@example.com,999,Sí')
    expect(csv).toContain('Luis Soto,luis@example.com,,No')

    await userEvent.type(screen.getByLabelText('Buscar cliente'), 'luis')
    expect(screen.queryByTestId('customer-ana@example.com')).toBeNull()
    expect(screen.getByRole('button', { name: 'Copiar correos (0)' })).toBeDisabled()
    click.mockRestore()
  })
})
