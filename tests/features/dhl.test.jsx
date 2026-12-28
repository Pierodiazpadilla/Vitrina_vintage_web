import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../../src/App.jsx'
import { PRODUCTS } from '../fixtures/products.js'
import { finalZoneRates } from '../../src/shared/dhlMargin.js'
import { CART_KEY } from '../../src/features/cart/cartStore.js'
import { CURRENCY_KEY, LANG_KEY } from '../../src/lib/locale.jsx'
import { fakeApi, renderAdmin } from './adminHelpers.jsx'

const RATES = [
  { id: 'r1', country_code: 'MX', country_name_es: 'México', country_name_en: 'Mexico', zone: 1, is_active: true, updated_at: '2026-12-02T00:00:00Z' },
  { id: 'r2', country_code: 'JP', country_name_es: 'Japón', country_name_en: 'Japan', zone: 3, is_active: false, updated_at: '2026-12-02T00:00:00Z' },
  { id: 'r3', country_code: 'AU', country_name_es: 'Australia', country_name_en: 'Australia', zone: 4, is_active: true, updated_at: '2026-12-02T00:00:00Z' },
]
const ZONE_RATES = [
  { weight_kg: '0.5', zone_1_usd: '49.63', zone_2_usd: '58.20', zone_3_usd: '67.01', zone_4_usd: '76.60' },
  { weight_kg: '1.0', zone_1_usd: '49.88', zone_2_usd: '58.20', zone_3_usd: '67.01', zone_4_usd: '77.37' },
  { weight_kg: '25.0', zone_1_usd: '281.02', zone_2_usd: '276.51', zone_3_usd: '286.00', zone_4_usd: '332.54' },
]
const DHL_SETTINGS = { id: 1, fuel_pct: '43.00', igv_pct: '18.00', margin_pct: '0.00' }
// la tienda recibe las tarifas ya finales (RPC get_dhl_zone_rates)
const TARIFF = { rates: RATES, zoneRates: finalZoneRates(ZONE_RATES, DHL_SETTINGS) }

beforeEach(() => localStorage.clear())

// VR1111 (S/ 50, sin peso cargado) × 2 = 0.70 kg → tramo 1.0 kg. Zona 1: 49.88 × 1.43 × 1.18 = $84.17 → × 4 = S/ 336.68
async function cart(cartName = /Mis colecciones,/, abroad = 'Extranjero', { qty = 2, settings = { usd_exchange_rate: 4 }, tariff = TARIFF } = {}) {
  localStorage.setItem(CART_KEY, JSON.stringify([{ code: 'VR1111', variant: null, qty }]))
  render(
    <MemoryRouter>
      <App catalog={{ products: PRODUCTS, loading: false, error: null }} dhlRates={tariff} settings={settings} />
    </MemoryRouter>,
  )
  await userEvent.click(screen.getByRole('button', { name: cartName }))
  const d = await screen.findByRole('dialog', { name: /COLECCIONES|COLLECTIONS/ }, { timeout: 5000 })
  await userEvent.click(within(d).getByRole('radio', { name: abroad }))
  return d
}

describe('DHL en Mi lista', () => {
  it('muestra solo el peso estimado y el costo, sin desglose técnico; lo suma y lo manda por WhatsApp', async () => {
    const d = await cart()
    const select = within(d).getByRole('combobox', { name: 'País' })
    expect([...select.options].map((o) => o.value)).toEqual(['', 'AU', 'MX', 'OTRO'])
    expect(within(select).getByRole('option', { name: 'México' })).toBeInTheDocument()
    await userEvent.selectOptions(select, 'MX')
    expect(within(d).getByTestId('dhl-help')).toHaveTextContent(/^Peso estimado: 0\.70 kg$/)
    expect(within(d).getByTestId('summary-dhl')).toHaveTextContent('S/ 336.68')
    expect(within(d).getByTestId('summary-dhl-detail')).toHaveTextContent(/^Peso estimado: 0\.70 kg$/)
    expect(d).not.toHaveTextContent(/tramo|Zona \d|Fuel|IGV/)
    expect(within(d).getByTestId('order-total')).toHaveTextContent('S/ 458.51') // (100 + 336.68) + 5 % de tarjeta
    await userEvent.click(within(d).getByRole('radio', { name: /Western/ }))
    await userEvent.type(within(d).getByRole('textbox', { name: 'Nombre completo' }), 'Ana')
    await userEvent.type(within(d).getByRole('textbox', { name: 'Celular / WhatsApp' }), '+52 81 1234 5678')
    await userEvent.type(within(d).getByRole('textbox', { name: 'Ciudad / Estado' }), 'Monterrey, NL')
    await userEvent.type(within(d).getByRole('textbox', { name: /^Dirección física completa/ }), 'Av. Constitución 100, int. 5')
    await userEvent.type(within(d).getByRole('textbox', { name: /^Código postal/ }), '64000')
    await userEvent.selectOptions(within(d).getByRole('combobox', { name: 'Tipo de documento' }), 'passport')
    await userEvent.type(within(d).getByRole('textbox', { name: 'Número de documento' }), 'G1234567')
    await userEvent.click(within(d).getByRole('checkbox', { name: /acepto/ }))
    const text = decodeURIComponent(within(d).getByRole('link', { name: /Coordinar pedido/ }).getAttribute('href').split('text=')[1])
    expect(text).toContain('*Envío DHL:* México — S/ 336.68 (0.70 kg → tramo 1.0 kg)')
    expect(text).toContain('*Total:* S/ 436.68')
    expect(text).toContain('*Dirección:* Av. Constitución 100, int. 5\n*Código postal:* 64000')
  }, 15000)

  it('la zona del país cambia la tarifa', async () => {
    const d = await cart()
    await userEvent.selectOptions(within(d).getByRole('combobox', { name: 'País' }), 'AU')
    // 77.37 × 1.43 × 1.18 = 130.55 USD × 4 = S/ 522.20
    expect(within(d).getByTestId('summary-dhl')).toHaveTextContent('S/ 522.20')
  })

  it('en inglés y dólares muestra el envío en USD', async () => {
    localStorage.setItem(LANG_KEY, JSON.stringify('en'))
    localStorage.setItem(CURRENCY_KEY, JSON.stringify('USD'))
    const d = await cart(/My collections/, 'Abroad')
    await userEvent.selectOptions(within(d).getByRole('combobox', { name: 'Country' }), 'MX')
    expect(within(d).getByTestId('dhl-help')).toHaveTextContent(/^Estimated weight: 0\.70 kg$/)
    expect(within(d).getByTestId('summary-dhl')).toHaveTextContent('$ 84.17 USD')
    expect(within(d).getByTestId('order-total')).toHaveTextContent('$ 114.63 USD')
  })

  it('usa el peso por defecto de la configuración de la tienda', async () => {
    const d = await cart(undefined, undefined, { qty: 1, settings: { usd_exchange_rate: 4, dhl_default_item_weight_kg: 0.8 } })
    await userEvent.selectOptions(within(d).getByRole('combobox', { name: 'País' }), 'MX')
    // 0.80 kg → tramo 1.0 kg: 84.17 USD × 4
    expect(within(d).getByTestId('summary-dhl')).toHaveTextContent('S/ 336.68')
    expect(within(d).getByTestId('dhl-help')).toHaveTextContent(/^Peso estimado: 0\.80 kg$/)
  })

  it('más de 25 kg: avisa carga pesada, no suma envío y bloquea Izipay', async () => {
    // 2 álbumes sin peso con un peso por defecto de 14 kg = 28 kg
    const d = await cart(undefined, undefined, { settings: { usd_exchange_rate: 4, dhl_default_item_weight_kg: 14 } })
    await userEvent.selectOptions(within(d).getByRole('combobox', { name: 'País' }), 'MX')
    expect(within(d).getByTestId('dhl-help')).toHaveTextContent('Tu pedido pesa unos 28.00 kg: pasa los 25 kg de DHL Emprende')
    expect(within(d).queryByTestId('summary-dhl')).toBeNull()
    expect(within(d).getByTestId('summary-dhl-heavy')).toBeInTheDocument()
    await userEvent.click(within(d).getByRole('radio', { name: /Izipay/ }))
    expect(within(d).getByTestId('izipay-heavy-note')).toBeInTheDocument()
    expect(within(d).getByText(/Falta: .*coordinar por WhatsApp el envío de más de 25 kg/)).toBeInTheDocument()
  })

  it('con margen, el comprador solo ve el total final: ni porcentaje, ni monto, ni recargos', async () => {
    const d = await cart(undefined, undefined, { tariff: { rates: RATES, zoneRates: finalZoneRates(ZONE_RATES, { ...DHL_SETTINGS, margin_pct: 12.5 }) } })
    await userEvent.selectOptions(within(d).getByRole('combobox', { name: 'País' }), 'MX')
    // 49.88 × 1.43 × 1.18 × 1.125 = 94.69 USD × 4
    expect(within(d).getByTestId('summary-dhl')).toHaveTextContent('S/ 378.76')
    expect(document.body.textContent).not.toMatch(/margen|margin|12\.5|Fuel|IGV|336\.68|42\.08/i)
    expect(JSON.stringify({ ...localStorage })).not.toMatch(/margin|fuel|igv|49\.88/)
  })

  it('"Otro país" queda a cotizar y no suma', async () => {
    const d = await cart()
    await userEvent.selectOptions(within(d).getByRole('combobox', { name: 'País' }), 'OTRO')
    expect(within(d).queryByTestId('summary-dhl')).toBeNull()
    expect(within(d).getByTestId('order-total')).toHaveTextContent('S/ 105.00')
  })

  it('un país guardado que ya no está activo se vuelve a pedir', async () => {
    localStorage.setItem('vv:checkout:v1', JSON.stringify({ location: 'extranjero', country: 'JP', name: 'Ana', city: 'Tokio' }))
    const d = await cart()
    expect(within(d).getByRole('combobox', { name: 'País' })).toHaveValue('')
    expect(within(d).getByText(/Falta: .*país/)).toBeInTheDocument()
  })
})

describe('/admin/ajustes/envios', () => {
  const SETTINGS = { id: 1, usd_exchange_rate: '3.7500', dhl_default_item_weight_kg: '0.350' }
  const api = (over = {}) => fakeApi({
    listDhlRates: vi.fn(async () => RATES),
    listZoneRates: vi.fn(async () => ZONE_RATES),
    getSettings: vi.fn(async () => SETTINGS),
    getDhlSettings: vi.fn(async () => DHL_SETTINGS),
    updateDhlParams: vi.fn(async (f) => ({
      dhl: { ...DHL_SETTINGS, margin_pct: Number(f.margin_pct) },
      settings: { ...SETTINGS, dhl_default_item_weight_kg: Number(f.dhl_default_item_weight_kg) },
    })),
    updateZoneRate: vi.fn(async (kg, zone, v) => ({ ...ZONE_RATES.find((r) => Number(r.weight_kg) === Number(kg)), [`zone_${zone}_usd`]: Number(String(v).replace(',', '.')) })),
    createDhlRate: vi.fn(async (f) => ({ ...f, id: 'new', is_active: true })),
    updateDhlRate: vi.fn(async (id, patch) => ({ ...RATES.find((r) => r.id === id), ...patch })),
    deleteDhlRate: vi.fn(async () => undefined),
    ...over,
  })
  const open = async (a) => {
    renderAdmin('/admin/ajustes/envios', { api: a })
    return screen.findByRole('tab', { name: 'Parámetros y calculadora' }, { timeout: 5000 })
  }

  const type = async (input, value) => {
    await userEvent.clear(input)
    await userEvent.type(input, value)
  }

  it('calculadora: subtotal, margen y total; sin Fuel, IGV ni tarifa base', async () => {
    await open(api())
    expect(screen.getByRole('link', { name: 'Envíos DHL' })).toHaveAttribute('href', '/admin/ajustes/envios')
    const calc = screen.getByTestId('dhl-calculator')
    await userEvent.selectOptions(within(calc).getByLabelText('País de destino'), 'MX')
    const weight = within(calc).getByLabelText('Peso del paquete (kg)')
    await type(weight, '0.7')
    expect(within(calc).getByTestId('dhl-calc-result')).toHaveTextContent('Zona 1 · 1.0 kg')
    expect(within(calc).getByTestId('dhl-calc-subtotal')).toHaveTextContent('$ 84.17 USDS/ 315.64')
    expect(within(calc).getByTestId('dhl-calc-margin')).toHaveTextContent('Margen adicional (+0 %)Solo admin+$ 0.00 USD+S/ 0.00')
    expect(within(calc).getByTestId('dhl-calc-total')).toHaveTextContent('$ 84.17 USDS/ 315.64')
    // el margen escrito se ve antes de guardar: 49.88 × 1.43 × 1.18 × 1.125
    await type(screen.getByLabelText('Margen adicional (%)'), '12,5')
    expect(within(calc).getByTestId('dhl-calc-subtotal')).toHaveTextContent('$ 84.17 USD')
    expect(within(calc).getByTestId('dhl-calc-margin')).toHaveTextContent('(+12.5 %)Solo admin+$ 10.52 USD')
    expect(within(calc).getByTestId('dhl-calc-total')).toHaveTextContent('$ 94.69 USD')
    expect(screen.getByRole('main')).not.toHaveTextContent(/fuel|igv|49\.88/i)
    expect(screen.queryByLabelText(/fuel|igv/i)).toBeNull()
    await type(weight, '26')
    expect(within(calc).queryByTestId('dhl-calc-result')).toBeNull()
  })

  it.each([['20', '+$ 60.00 USD', '$ 360.00 USD'], ['25', '+$ 75.00 USD', '$ 375.00 USD']])('subtotal $ 300 con margen %s %%', async (pct, margin, total) => {
    const flat = { weight_kg: '0.5', zone_1_usd: '300.00', zone_2_usd: '1', zone_3_usd: '1', zone_4_usd: '1' }
    await open(api({ listZoneRates: vi.fn(async () => [flat]), getDhlSettings: vi.fn(async () => ({ ...DHL_SETTINGS, fuel_pct: '0', igv_pct: '0' })) }))
    const calc = screen.getByTestId('dhl-calculator')
    await userEvent.selectOptions(within(calc).getByLabelText('País de destino'), 'MX')
    await type(within(calc).getByLabelText('Peso del paquete (kg)'), '0.5')
    await type(screen.getByLabelText('Margen adicional (%)'), pct)
    expect(within(calc).getByTestId('dhl-calc-subtotal')).toHaveTextContent('$ 300.00 USD')
    expect(within(calc).getByTestId('dhl-calc-margin')).toHaveTextContent(margin)
    expect(within(calc).getByTestId('dhl-calc-total')).toHaveTextContent(total)
  })

  it('guarda margen y peso por defecto, y rechaza valores inválidos', async () => {
    const a = api()
    await open(a)
    expect(screen.getByText(/^El porcentaje se aplica sobre el envío completo en todas las zonas y pesos\. Solo visible en \/admin;/)).toBeInTheDocument()
    const margin = screen.getByLabelText('Margen adicional (%)')
    expect(margin).toHaveValue('0')
    await type(margin, '201')
    await userEvent.click(screen.getByRole('button', { name: 'Guardar parámetros' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Margen adicional')
    expect(a.updateDhlParams).not.toHaveBeenCalled()
    await type(margin, '12.5')
    await userEvent.click(screen.getByRole('button', { name: 'Guardar parámetros' }))
    await waitFor(() => expect(a.updateDhlParams).toHaveBeenCalledWith({ margin_pct: '12.5', dhl_default_item_weight_kg: '0.35' }))
    expect(await screen.findByText('Parámetros guardados.')).toHaveAttribute('role', 'status')
  })

  it('tabla de tarifas: edita una celda en USD', async () => {
    const a = api()
    await open(a)
    await userEvent.click(screen.getByRole('tab', { name: 'Tarifas por zona (USD)' }))
    expect(screen.getByText(/^Tarifas base de DHL en USD, antes de los recargos de DHL y del margen adicional/)).toBeInTheDocument()
    const table = screen.getByTestId('dhl-zone-table')
    expect(within(table).getAllByRole('row')).toHaveLength(ZONE_RATES.length + 1)
    const cell = within(table).getByLabelText('Zona 2, 1.0 kg (USD)')
    expect(cell).toHaveValue('58.20')
    await userEvent.clear(cell)
    await userEvent.type(cell, '60,5{Enter}')
    await waitFor(() => expect(a.updateZoneRate).toHaveBeenCalledWith(1, 2, '60,5'))
    expect(cell).toHaveValue('60.50')
    // un monto inválido no se guarda
    const bad = within(table).getByLabelText('Zona 1, 0.5 kg (USD)')
    await userEvent.clear(bad)
    await userEvent.type(bad, '-3{Enter}')
    expect(a.updateZoneRate).toHaveBeenCalledTimes(1)
    expect(bad).toHaveAttribute('aria-invalid', 'true')
  })

  it('países: busca, filtra por zona, cambia zona, activa y elimina', async () => {
    const a = api()
    vi.spyOn(globalThis, 'confirm').mockReturnValue(true)
    await open(a)
    await userEvent.click(screen.getByRole('tab', { name: 'Países y zonas' }))
    expect(screen.getByTestId('dhl-MX')).toBeInTheDocument()
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Filtrar por zona' }), '4')
    expect(screen.queryByTestId('dhl-MX')).toBeNull()
    expect(screen.getByTestId('dhl-AU')).toBeInTheDocument()
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Filtrar por zona' }), 'all')
    await userEvent.type(screen.getByLabelText('Buscar destino'), 'japon')
    expect(screen.queryByTestId('dhl-MX')).toBeNull()
    const jp = screen.getByTestId('dhl-JP')
    await userEvent.selectOptions(within(jp).getByRole('combobox', { name: 'Zona de Japón' }), '2')
    await waitFor(() => expect(a.updateDhlRate).toHaveBeenCalledWith('r2', { zone: 2 }))
    await userEvent.click(within(jp).getByRole('button', { name: 'Activar Japón' }))
    await waitFor(() => expect(a.updateDhlRate).toHaveBeenLastCalledWith('r2', { is_active: true }))
    await userEvent.click(within(screen.getByTestId('dhl-JP')).getByRole('button', { name: 'Eliminar Japón' }))
    await waitFor(() => expect(screen.queryByTestId('dhl-JP')).toBeNull())
    expect(a.deleteDhlRate).toHaveBeenCalledWith('r2')
  })

  it('agrega un destino con su zona', async () => {
    const a = api()
    await open(a)
    await userEvent.click(screen.getByRole('tab', { name: 'Países y zonas' }))
    const form = screen.getByRole('form', { name: 'Nuevo destino' })
    await userEvent.type(within(form).getByLabelText(/Código/), 'pt')
    await userEvent.type(within(form).getByLabelText('País (español)'), 'Portugal')
    await userEvent.type(within(form).getByLabelText('País (inglés)'), 'Portugal')
    await userEvent.selectOptions(within(form).getByRole('combobox', { name: 'Zona' }), '2')
    await userEvent.click(within(form).getByRole('button', { name: 'Agregar destino' }))
    await waitFor(() => expect(a.createDhlRate).toHaveBeenCalled())
    expect(a.createDhlRate.mock.calls[0][0]).toEqual({ country_code: 'PT', country_name_es: 'Portugal', country_name_en: 'Portugal', zone: 2 })
    expect(await screen.findByTestId('dhl-PT')).toBeInTheDocument()
  })
})
