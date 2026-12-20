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

  describe('datos de entrega', () => {
    const DHL = order({
      order_code: 'VV-2026-0011', delivery_method: 'dhl', customer_name: 'John Smith', customer_phone: '+13055550101', customer_email: 'john@example.com',
      delivery_details: {
        location: 'extranjero', city: 'Miami, FL', country: 'US', address: '100 Biscayne Blvd, Apt 12B', reference: 'Front desk', postal_code: '33132',
        weight_kg: 1.05, dhl: { country: 'US', name_es: 'Estados Unidos', zone: 1, total_weight_kg: 1.05, billed_weight_kg: 1.5, fuel_pct: 43 },
      },
    })
    const rowsOf = (card) => [...within(card).getByTestId('order-delivery-data').children].map((el) => el.textContent)
    const show = async (...rows) => {
      renderAdmin('/admin/pedidos', { api: fakeApi({ listOrders: vi.fn(async () => rows) }) })
      return screen.findByTestId(`order-${rows[0].order_code}`)
    }

    it('DHL: país, ciudad, dirección, referencia, código postal y peso, sin el detalle de la tarifa', async () => {
      const card = await show(DHL)
      expect(card).toHaveTextContent('DHL internacional')
      expect(rowsOf(card)).toEqual([
        'País: Estados Unidos', 'Ciudad / Estado: Miami, FL', 'Dirección: 100 Biscayne Blvd, Apt 12B', 'Referencia: Front desk',
        'Código postal (ZIP): 33132', 'Peso estimado: 1.05 kg',
      ])
    })

    it('Perú: Shalom en agencia, Olva a domicilio y Olva en Lima, con DNI', async () => {
      const shalom = await show(
        order({
          order_code: 'VV-2026-0010', delivery_method: 'shalom',
          delivery_details: { location: 'provincias', city: 'Cusco / Cusco / Wanchaq', agency_mode: 'agencia', agency: 'Shalom Av. Sol', dni: '45678912' },
        }),
        order({
          order_code: 'VV-2026-0012', delivery_method: 'olva',
          delivery_details: { location: 'provincias', city: 'Arequipa / Arequipa / Cayma', agency_mode: 'domicilio', address: 'Calle Mercaderes 200', dni: '45678912' },
        }),
        order({
          order_code: 'VV-2026-0013', delivery_method: 'olva',
          delivery_details: { location: 'lima', city: 'Surco', address: 'Av. Primavera 123', dni: '45678912' },
        }),
        order({
          order_code: 'VV-2026-0014', delivery_method: 'shalom',
          delivery_details: { location: 'lima', city: 'Los Olivos', agency_mode: 'agencia', agency: 'Shalom Los Olivos', dni: '45678912' },
        }),
      )
      expect(within(shalom).getByText('Shalom — Agencia')).toBeInTheDocument()
      expect(rowsOf(shalom)).toEqual(['Dpto. / Prov. / Distrito: Cusco / Cusco / Wanchaq', 'Agencia: Shalom Av. Sol', 'DNI / CE: 45678912'])
      const home = screen.getByTestId('order-VV-2026-0012')
      expect(within(home).getByText('Olva Courier — Domicilio')).toBeInTheDocument()
      expect(rowsOf(home)).toEqual(['Dpto. / Prov. / Distrito: Arequipa / Arequipa / Cayma', 'Dirección: Calle Mercaderes 200', 'DNI / CE: 45678912'])
      const lima = screen.getByTestId('order-VV-2026-0013')
      expect(within(lima).getByText('Olva Courier')).toBeInTheDocument()
      expect(rowsOf(lima)).toEqual(['Distrito: Surco', 'Dirección: Av. Primavera 123', 'DNI / CE: 45678912'])
      const shalomLima = screen.getByTestId('order-VV-2026-0014')
      expect(within(shalomLima).getByText('Shalom — Agencia')).toBeInTheDocument()
      expect(rowsOf(shalomLima)).toEqual(['Distrito: Los Olivos', 'Agencia: Shalom Los Olivos', 'DNI / CE: 45678912'])
    })

    it('Lima y Callao desglosado y los documentos de envíos al extranjero, también en "Copiar envío"', async () => {
      const lima = { location: 'lima', province: 'Callao', city: 'La Punta', address: 'Jr. Bolognesi', address_number: '345', address_unit: 'Dpto. 401', reference: 'Malecón', dni: '45678912' }
      const abroad = (code, doc) => order({ order_code: code, delivery_method: 'dhl', delivery_details: { location: 'extranjero', country: 'US', city: 'Miami', ...doc } })
      const card = await show(
        order({ order_code: 'VV-2026-0030', delivery_method: 'olva', delivery_details: lima }),
        abroad('VV-2026-0031', { document_type: 'identity', document_number: '12345678' }),
        abroad('VV-2026-0032', { document_type: 'passport', document_number: 'AB123456' }),
        abroad('VV-2026-0033', { document_type: 'foreigner_card', document_number: 'CE1234' }),
        abroad('VV-2026-0034', { document_type: 'other', document_type_other: 'Licencia', document_number: 'L9876' }),
        order({ order_code: 'VV-2026-0035', delivery_method: 'olva', delivery_details: { location: 'lima', district: 'Surco', address: 'Av. Primavera 123' } }),
      )
      const rows = [
        'Provincia: Callao', 'Distrito: La Punta', 'Calle / Av. / Jr. / Urb.: Jr. Bolognesi', 'Número / Mz. y Lote: 345',
        'Dpto. / Piso / Interior: Dpto. 401', 'Referencia: Malecón', 'DNI / CE: 45678912',
      ]
      expect(rowsOf(card)).toEqual(rows)
      const doc = (code) => rowsOf(screen.getByTestId(`order-${code}`)).slice(2)
      expect(doc('VV-2026-0031')).toEqual(['Tipo de documento: Documento de identidad', 'Número de documento: 12345678'])
      expect(doc('VV-2026-0032')).toEqual(['Tipo de documento: Pasaporte', 'Número de documento: AB123456'])
      expect(doc('VV-2026-0033')).toEqual(['Tipo de documento: Carné de extranjería', 'Número de documento: CE1234'])
      expect(doc('VV-2026-0034')).toEqual(['Tipo de documento: Licencia', 'Número de documento: L9876'])
      expect(rowsOf(screen.getByTestId('order-VV-2026-0035'))).toEqual(['Distrito: Surco', 'Dirección: Av. Primavera 123'])

      const user = userEvent.setup() // portapapeles simulado
      await user.click(within(card).getByRole('button', { name: 'Copiar envío' }))
      expect(await navigator.clipboard.readText()).toBe(
        ['Destinatario: Ana Torres', 'Celular: +51987654321', 'Correo: ana@example.com', 'Entrega: Olva Courier', ...rows].join('\n'),
      )
    })

    it('pedidos antiguos: solo lo que existe, sin etiquetas vacías ni botón de copiar', async () => {
      const old = await show(
        order({
          order_code: 'VV-2026-0007', delivery_method: 'dhl',
          delivery_details: { location: 'extranjero', city: 'Sao Paulo', country: 'BR', dhl: { country: 'BR', name_es: 'Brasil', total_weight_kg: 1.05 } },
        }),
        order({ order_code: 'VV-2026-0006' }),
        order({ order_code: 'VV-2026-0001', delivery_details: null }),
      )
      expect(rowsOf(old)).toEqual(['País: Brasil', 'Ciudad / Estado: Sao Paulo', 'Peso estimado: 1.05 kg'])
      expect(rowsOf(screen.getByTestId('order-VV-2026-0006'))).toEqual(['Punto de encuentro: Real Plaza Centro Cívico'])
      expect(within(screen.getByTestId('order-VV-2026-0001')).queryByTestId('order-delivery-data')).toBeNull()
      expect(screen.queryByRole('button', { name: 'Copiar envío' })).toBeNull()
    })

    it('un dato que la tarjeta no conoce se muestra igual, no se oculta', async () => {
      const card = await show(order({ delivery_details: { location: 'lima', city: 'Surco', ubigeo: '150140' } }))
      expect(rowsOf(card)).toEqual(['Distrito: Surco', 'ubigeo: 150140'])
    })

    it('"Copiar envío" copia destinatario y dirección completos', async () => {
      const card = await show(DHL)
      const user = userEvent.setup() // portapapeles simulado
      await user.click(within(card).getByRole('button', { name: 'Copiar envío' }))
      expect(await within(card).findByRole('button', { name: '¡Copiado!' })).toBeInTheDocument()
      expect(await navigator.clipboard.readText()).toBe([
        'Destinatario: John Smith', 'Celular: +13055550101', 'Correo: john@example.com', 'Entrega: DHL internacional',
        'País: Estados Unidos', 'Ciudad / Estado: Miami, FL', 'Dirección: 100 Biscayne Blvd, Apt 12B', 'Referencia: Front desk',
        'Código postal (ZIP): 33132', 'Peso estimado: 1.05 kg',
      ].join('\n'))
    })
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

  it('el pie muestra la comisión de Izipay y cuadra con lo cobrado; sin comisión no aparece', async () => {
    const withFee = order({
      order_code: 'VV-2026-0020', subtotal_pen: '290.00', shipping_pen: '317.29', total_pen: '637.65', total_charged: '637.65',
      delivery_details: { location: 'lima', pickup_point: 'Real Plaza Centro Cívico', payment_fee: 30.36, payment_fee_pct: 5 },
    })
    const coupon = order({ order_code: 'VV-2026-0021', discount_pen: '8.00', coupon_code: 'C10' })
    renderAdmin('/admin/pedidos', { api: fakeApi({ listOrders: vi.fn(async () => [withFee, coupon, order()]) }) })
    const card = await screen.findByTestId('order-VV-2026-0020')
    const foot = (code) => within(screen.getByTestId(`order-${code}`)).getByTestId('order-breakdown').textContent
    expect(foot('VV-2026-0020')).toBe('Subtotal S/ 290.00 · Envío S/ 317.29 · Comisión Izipay (5 %) S/ 30.36 · S/ 637.65')
    expect(foot('VV-2026-0021')).toBe('Subtotal S/ 250.00 · Envío S/ 0.00 · Descuento S/ 8.00 · C10')
    expect(foot('VV-2026-0001')).toBe('Subtotal S/ 250.00 · Envío S/ 0.00')
    // no se cuela entre los datos de entrega ni en "Copiar envío"
    expect(within(card).getByTestId('order-delivery-data')).not.toHaveTextContent('payment_fee')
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
