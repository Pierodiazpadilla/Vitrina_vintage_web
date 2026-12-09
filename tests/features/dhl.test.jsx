import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../../src/App.jsx'
import { PRODUCTS } from '../fixtures/products.js'
import { CART_KEY } from '../../src/features/cart/cartStore.js'
import { CURRENCY_KEY, LANG_KEY } from '../../src/lib/locale.jsx'
import { fakeApi, renderAdmin } from './adminHelpers.jsx'

const RATES = [
  { id: 'r1', country_code: 'MX', country_name_es: 'México', country_name_en: 'Mexico', zone: 'Norteamérica', price_pen: '240.00', is_active: true, updated_at: '2026-12-02T00:00:00Z' },
  { id: 'r2', country_code: 'JP', country_name_es: 'Japón', country_name_en: 'Japan', zone: 'Asia', price_pen: '300.00', is_active: false, updated_at: '2026-12-02T00:00:00Z' },
]

beforeEach(() => localStorage.clear())

async function cart(cartName = /Mis colecciones,/, abroad = 'Extranjero', rates = RATES) {
  localStorage.setItem(CART_KEY, JSON.stringify([{ code: 'VR1111', variant: null, qty: 2 }]))
  render(
    <MemoryRouter>
      <App catalog={{ products: PRODUCTS, loading: false, error: null }} dhlRates={rates} settings={{ usd_exchange_rate: 4 }} />
    </MemoryRouter>,
  )
  await userEvent.click(screen.getByRole('button', { name: cartName }))
  const d = await screen.findByRole('dialog', { name: /COLECCIONES|COLLECTIONS/ }, { timeout: 5000 })
  await userEvent.click(within(d).getByRole('radio', { name: abroad }))
  return d
}

describe('DHL en Mi lista', () => {
  it('lista los países activos, suma el envío y lo manda por WhatsApp', async () => {
    const d = await cart()
    const select = within(d).getByRole('combobox', { name: 'País' })
    expect([...select.options].map((o) => o.value)).toEqual(['', 'MX', 'OTRO'])
    await userEvent.selectOptions(select, 'MX')
    expect(within(d).getByTestId('summary-dhl')).toHaveTextContent('S/ 240.00')
    expect(within(d).getByTestId('order-total')).toHaveTextContent('S/ 340.00')
    await userEvent.click(within(d).getByRole('radio', { name: /Western/ }))
    await userEvent.type(within(d).getByRole('textbox', { name: 'Nombre' }), 'Ana')
    await userEvent.type(within(d).getByRole('textbox', { name: 'Ciudad' }), 'Monterrey')
    await userEvent.click(within(d).getByRole('checkbox', { name: /acepto/ }))
    const text = decodeURIComponent(within(d).getByRole('link', { name: /Enviar pedido/ }).getAttribute('href').split('text=')[1])
    expect(text).toContain('*Envío DHL:* México — S/ 240.00')
    expect(text).toContain('*Total:* S/ 340.00')
  })

  it('en inglés y dólares convierte el envío', async () => {
    localStorage.setItem(LANG_KEY, JSON.stringify('en'))
    localStorage.setItem(CURRENCY_KEY, JSON.stringify('USD'))
    const d = await cart(/My collections/, 'Abroad')
    await userEvent.selectOptions(within(d).getByRole('combobox', { name: 'Country' }), 'MX')
    expect(within(d).getByTestId('summary-dhl')).toHaveTextContent('$ 60.00 USD')
    expect(within(d).getByTestId('order-total')).toHaveTextContent('$ 85.00 USD')
  })

  it('"Otro país" queda a cotizar y no suma', async () => {
    const d = await cart()
    await userEvent.selectOptions(within(d).getByRole('combobox', { name: 'País' }), 'OTRO')
    expect(within(d).queryByTestId('summary-dhl')).toBeNull()
    expect(within(d).getByTestId('order-total')).toHaveTextContent('S/ 100.00')
  })

  it('un país guardado que ya no está activo se vuelve a pedir', async () => {
    localStorage.setItem('vv:checkout:v1', JSON.stringify({ location: 'extranjero', country: 'JP', name: 'Ana', city: 'Tokio' }))
    const d = await cart()
    expect(within(d).getByRole('combobox', { name: 'País' })).toHaveValue('')
    expect(within(d).getByText(/Falta: .*país/)).toBeInTheDocument()
  })
})

describe('/admin/envios', () => {
  const api = (over = {}) => fakeApi({
    listDhlRates: vi.fn(async () => RATES),
    createDhlRate: vi.fn(async (f) => ({ ...RATES[0], ...f, id: 'new' })),
    updateDhlRate: vi.fn(async (id, patch) => ({ ...RATES.find((r) => r.id === id), ...patch })),
    deleteDhlRate: vi.fn(async () => undefined),
    ...over,
  })

  it('lista con equivalente en USD y busca', async () => {
    renderAdmin('/admin/envios', { api: api() })
    const row = await screen.findByTestId('dhl-MX', {}, { timeout: 5000 })
    expect(screen.getByRole('link', { name: 'Envíos DHL' })).toHaveAttribute('href', '/admin/envios')
    expect(row).toHaveTextContent('$ 64.00 USD')
    await userEvent.type(screen.getByLabelText('Buscar destino'), 'japon')
    expect(screen.queryByTestId('dhl-MX')).toBeNull()
    expect(screen.getByTestId('dhl-JP')).toBeInTheDocument()
  })

  it('edita el precio con vista previa en USD, activa y elimina', async () => {
    const a = api()
    vi.spyOn(globalThis, 'confirm').mockReturnValue(true)
    renderAdmin('/admin/envios', { api: a })
    const row = await screen.findByTestId('dhl-MX', {}, { timeout: 5000 })
    const input = within(row).getByLabelText('Precio de México en soles')
    await userEvent.clear(input)
    await userEvent.type(input, '375{Enter}')
    expect(row).toHaveTextContent('$ 100.00 USD')
    await waitFor(() => expect(a.updateDhlRate).toHaveBeenCalledWith('r1', { price_pen: 375 }))
    await userEvent.click(within(row).getByRole('button', { name: 'Desactivar México' }))
    expect(a.updateDhlRate).toHaveBeenLastCalledWith('r1', { is_active: false })
    await userEvent.click(within(row).getByRole('button', { name: 'Eliminar México' }))
    await waitFor(() => expect(screen.queryByTestId('dhl-MX')).toBeNull())
    expect(a.deleteDhlRate).toHaveBeenCalledWith('r1')
  })

  it('un precio inválido no se guarda', async () => {
    const a = api()
    renderAdmin('/admin/envios', { api: a })
    const row = await screen.findByTestId('dhl-MX', {}, { timeout: 5000 })
    const input = within(row).getByLabelText('Precio de México en soles')
    await userEvent.clear(input)
    await userEvent.type(input, '-5{Enter}')
    expect(a.updateDhlRate).not.toHaveBeenCalled()
    expect(within(row).getByRole('alert')).toBeInTheDocument()
  })

  it('agrega un destino', async () => {
    const a = api()
    renderAdmin('/admin/envios', { api: a })
    const form = await screen.findByRole('form', { name: 'Nuevo destino' }, { timeout: 5000 })
    await userEvent.type(within(form).getByLabelText(/Código/), 'pt')
    await userEvent.type(within(form).getByLabelText('País (español)'), 'Portugal')
    await userEvent.type(within(form).getByLabelText('País (inglés)'), 'Portugal')
    await userEvent.type(within(form).getByLabelText('Precio (S/)'), '280')
    await userEvent.click(within(form).getByRole('button', { name: 'Agregar destino' }))
    await waitFor(() => expect(a.createDhlRate).toHaveBeenCalled())
    expect(a.createDhlRate.mock.calls[0][0]).toMatchObject({ country_code: 'PT', price_pen: 280 })
    expect(await screen.findByTestId('dhl-PT')).toBeInTheDocument()
  })
})
