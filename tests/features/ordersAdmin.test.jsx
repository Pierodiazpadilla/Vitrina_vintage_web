import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { fakeApi, renderAdmin } from './adminHelpers.jsx'
import { filterOrders, paidSummary, searchOrders } from '../../src/features/admin/OrdersAdmin.jsx'

const order = (over = {}) => ({
  id: over.order_code ?? 'o1',
  order_code: 'VV-2026-0001',
  status: 'paid',
  customer_name: 'Ana Torres',
  customer_email: 'ana@example.com',
  customer_phone: '+51987654321',
  delivery_method: 'punto-lima',
  delivery_details: { location: 'lima', pickup_point: 'Real Plaza Centro Cívico' },
  items: [{ product_id: 'p1', code: 'DB1082', title: 'Dragon Ball Z 3 álbum', version: null, qty: 1, unit_price_pen: 250, is_preorder: false }],
  currency: 'PEN',
  exchange_rate: '3.7500',
  subtotal_pen: '250.00',
  shipping_pen: '0.00',
  discount_pen: '0.00',
  total_pen: '250.00',
  total_charged: '250.00',
  coupon_code: null,
  izipay_transaction_id: '912345',
  izipay_raw_status: 'AUTHORISED',
  created_at: '2026-12-15T15:00:00Z',
  paid_at: '2026-12-15T15:02:00Z',
  ...over,
})

const ROWS = [
  order(),
  order({ order_code: 'VV-2026-0002', status: 'pending_payment', paid_at: null, izipay_raw_status: null, izipay_transaction_id: null }),
  order({ order_code: 'VV-2026-0003', status: 'expired', paid_at: null, currency: 'USD', total_charged: '26.67', total_pen: '100.00' }),
  order({ order_code: 'VV-2026-0004', status: 'paid', total_pen: '120.50', customer_name: 'José Pérez', customer_phone: '+51 911 222 333' }),
  order({ order_code: 'VV-2026-0005', status: 'failed', paid_at: null }),
]

describe('Pedidos en /admin', () => {
  it('filtros y resumen de pagados', () => {
    expect(filterOrders(ROWS, 'all')).toHaveLength(5)
    expect(filterOrders(ROWS, 'paid').map((o) => o.order_code)).toEqual(['VV-2026-0001', 'VV-2026-0004'])
    expect(filterOrders(ROWS, 'pending_payment').map((o) => o.order_code)).toEqual(['VV-2026-0002'])
    expect(filterOrders(ROWS, 'closed').map((o) => o.order_code)).toEqual(['VV-2026-0003', 'VV-2026-0005'])
    expect(paidSummary(ROWS)).toEqual({ count: 2, totalPen: 370.5 })
  })

  it('busca por código, cliente sin tildes o teléfono', () => {
    expect(searchOrders(ROWS, 'vv-2026-0004').map((o) => o.order_code)).toEqual(['VV-2026-0004'])
    expect(searchOrders(ROWS, 'jose perez').map((o) => o.order_code)).toEqual(['VV-2026-0004'])
    expect(searchOrders(ROWS, '911222').map((o) => o.order_code)).toEqual(['VV-2026-0004'])
    expect(searchOrders(ROWS, '')).toHaveLength(5)
  })

  it('lista código, cliente, productos, entrega, monto y estado de Izipay', async () => {
    const api = fakeApi({ listOrders: vi.fn(async () => ROWS) })
    renderAdmin('/admin/pedidos', { api })
    expect(await screen.findByRole('heading', { name: 'PEDIDOS' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Pedidos' })).toHaveAttribute('href', '/admin/pedidos')
    expect(screen.getByTestId('orders-summary')).toHaveTextContent('2 pedidos pagados · S/ 370.50')
    const card = screen.getByTestId('order-VV-2026-0001')
    expect(card).toHaveTextContent('Pagado')
    expect(card).toHaveTextContent('Ana Torres')
    expect(card).toHaveTextContent('ana@example.com')
    expect(card).toHaveTextContent('1 × DB1082 — Dragon Ball Z 3 álbum · S/ 250.00')
    expect(card).toHaveTextContent('Real Plaza Centro Cívico')
    expect(card).toHaveTextContent('S/ 250.00')
    expect(card).toHaveTextContent('Izipay: AUTHORISED · Transacción 912345')
    expect(screen.getByTestId('order-VV-2026-0003')).toHaveTextContent('$ 26.67 USD')

    await userEvent.click(screen.getByRole('radio', { name: /Pendientes/ }))
    expect(screen.queryByTestId('order-VV-2026-0001')).toBeNull()
    expect(within(screen.getByTestId('order-VV-2026-0002')).getByText('Pendiente de pago')).toBeInTheDocument()
  })

  it('en grilla, con buscador; eliminar solo en no pagados y limpiar cerrados', async () => {
    const api = fakeApi({
      listOrders: vi.fn(async () => ROWS),
      deleteOrder: vi.fn(async (id) => id),
      deleteClosedOrders: vi.fn(async () => ['VV-2026-0003', 'VV-2026-0005']),
    })
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderAdmin('/admin/pedidos', { api })
    const list = await screen.findByRole('list', { name: 'PEDIDOS' })
    expect(list).toHaveClass('grid', 'grid-cols-1', 'md:grid-cols-2', 'xl:grid-cols-3', 'gap-3.5')
    expect(within(screen.getByTestId('order-VV-2026-0001')).queryByRole('button', { name: /Eliminar/ })).toBeNull()
    expect(within(screen.getByTestId('order-VV-2026-0002')).queryByRole('button', { name: /Eliminar/ })).toBeNull()

    await userEvent.type(screen.getByRole('searchbox', { name: 'Buscar pedidos' }), 'José')
    expect(screen.getAllByTestId(/^order-VV-/).map((el) => el.dataset.testid)).toEqual(['order-VV-2026-0004'])
    await userEvent.clear(screen.getByRole('searchbox', { name: 'Buscar pedidos' }))

    await userEvent.click(screen.getByRole('button', { name: 'Eliminar el pedido VV-2026-0005' }))
    expect(confirm).toHaveBeenCalledWith('¿Eliminar el pedido VV-2026-0005? No se puede deshacer.')
    expect(api.deleteOrder).toHaveBeenCalledWith('VV-2026-0005')
    expect(await screen.findByText('Pedido VV-2026-0005 eliminado.')).toBeInTheDocument()
    expect(screen.queryByTestId('order-VV-2026-0005')).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: 'Limpiar rechazados/vencidos (1)' }))
    expect(api.deleteClosedOrders).toHaveBeenCalled()
    expect(screen.queryByTestId('order-VV-2026-0003')).toBeNull()
    expect(screen.queryByRole('button', { name: /Limpiar rechazados/ })).toBeNull()
    expect(screen.getByTestId('order-VV-2026-0001')).toBeInTheDocument()
    confirm.mockRestore()
  })

  it('cancelar la confirmación no borra nada', async () => {
    const api = fakeApi({ listOrders: vi.fn(async () => ROWS), deleteOrder: vi.fn(), deleteClosedOrders: vi.fn() })
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    renderAdmin('/admin/pedidos', { api })
    await userEvent.click(await screen.findByRole('button', { name: 'Limpiar rechazados/vencidos (2)' }))
    await userEvent.click(screen.getByRole('button', { name: 'Eliminar el pedido VV-2026-0003' }))
    expect(api.deleteOrder).not.toHaveBeenCalled()
    expect(api.deleteClosedOrders).not.toHaveBeenCalled()
    confirm.mockRestore()
  })

  it('muestra el error de carga', async () => {
    renderAdmin('/admin/pedidos', { api: fakeApi({ listOrders: vi.fn(async () => { throw new Error('permiso denegado') }) }) })
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron cargar los pedidos: permiso denegado')
  })
})
