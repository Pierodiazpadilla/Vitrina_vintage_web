import { PROMO_DEFAULTS } from '../../src/shared/promo.js'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../../src/App.jsx'
import { CART_KEY } from '../../src/features/cart/cartStore.js'
import { CURRENCY_KEY, LANG_KEY } from '../../src/lib/locale.jsx'
import { fetchStoreSettings, normalizeSettings } from '../../src/lib/storeSettings.js'
import { DEFAULT_USD_RATE } from '../../src/shared/currency.js'
import { PRODUCTS } from '../fixtures/products.js'
import { LocationProbe } from './helpers.jsx'

const WITH_EN = PRODUCTS.map((p) => (p.code === 'DB1082'
  ? { ...p, title_en: 'Dragon Ball Z 3 albums', condition_en: 'Sealed' }
  : p))

function renderStore(path = '/', { settings = { usd_exchange_rate: 4 }, products = WITH_EN } = {}) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App catalog={{ products, loading: false, error: null }} settings={settings} />
      <LocationProbe />
    </MemoryRouter>,
  )
}

const prefs = (lang, currency) => {
  if (lang) localStorage.setItem(LANG_KEY, JSON.stringify(lang))
  if (currency) localStorage.setItem(CURRENCY_KEY, JSON.stringify(currency))
}

beforeEach(() => localStorage.clear())
afterEach(() => { document.documentElement.lang = '' })

describe('Selectores del header', () => {
  it('por defecto español y soles', () => {
    renderStore()
    expect(screen.getByTestId('lang-switch')).toHaveAttribute('data-value', 'es')
    expect(screen.getByTestId('currency-switch')).toHaveAttribute('data-value', 'PEN')
    expect(within(screen.getByTestId('card-DB1082')).getByText('S/ 250.00')).toBeInTheDocument()
  })

  it('cambiar a EN traduce la interfaz, lo recuerda y marca <html lang>', async () => {
    renderStore()
    await userEvent.click(screen.getByRole('button', { name: /Idioma: Español/ }))
    expect(screen.getByRole('region', { name: 'CATALOG' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /My collections, 0 items/ })).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Main menu' })
    expect(within(nav).getByRole('link', { name: 'Pre-orders' })).toBeInTheDocument()
    expect(within(nav).getByRole('button', { name: 'Collections' })).toBeInTheDocument()
    expect(screen.getAllByRole('searchbox', { name: 'Search the catalog' })[0]).toHaveAttribute('placeholder', 'What collection are you looking for?')
    expect(within(screen.getByTestId('card-VR1111')).getByRole('button', { name: 'COLLECT' })).toBeInTheDocument()
    expect(screen.getAllByRole('searchbox', { name: 'Search the catalog' }).length).toBeGreaterThan(0)
    expect(screen.getByRole('region', { name: 'MINIGAMES' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'EXPLORE YOUR SHOWCASE' })).toBeInTheDocument()
    expect(within(screen.getByRole('contentinfo')).getByText(/COLLECTORS LIKE YOU/)).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem(LANG_KEY))).toBe('en')
    await waitFor(() => expect(document.documentElement.lang).toBe('en'))
    // y vuelve
    await userEvent.click(screen.getByRole('button', { name: /Language: English/ }))
    expect(screen.getByRole('region', { name: 'CATÁLOGO' })).toBeInTheDocument()
  })

  it('cambiar a USD convierte los precios con el tipo de cambio de store_settings', async () => {
    renderStore('/', { settings: { usd_exchange_rate: '4.0000' } })
    await userEvent.click(screen.getByRole('button', { name: /Moneda: Soles/ }))
    const card = screen.getByTestId('card-DB1082')
    expect(within(card).getByText('$ 62.50 USD')).toBeInTheDocument() // 250 / 4
    expect(within(card).queryByText(/S\//)).toBeNull()
    // descuento: VR1149 S/ 250 −35 % = S/ 162.50 → $ 40.63; antes S/ 250 → $ 62.50
    const offer = screen.getByTestId('card-VR1149')
    expect(within(offer).getByText('$ 40.63 USD')).toBeInTheDocument()
    expect(within(offer).getByLabelText('Antes $ 62.50 USD')).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem(CURRENCY_KEY))).toBe('USD')
  })

  it('preferencias guardadas se respetan al volver; un valor corrupto cae al default', () => {
    prefs('en', 'USD')
    const { unmount } = renderStore()
    expect(screen.getByTestId('lang-switch')).toHaveAttribute('data-value', 'en')
    expect(within(screen.getByTestId('card-DB1082')).getByText('$ 62.50 USD')).toBeInTheDocument()
    unmount()
    prefs('fr', 'EUR')
    renderStore()
    expect(screen.getByTestId('lang-switch')).toHaveAttribute('data-value', 'es')
    expect(screen.getByTestId('currency-switch')).toHaveAttribute('data-value', 'PEN')
  })
})

describe('Productos en inglés', () => {
  it('tarjeta: title_en cuando existe; si no, el título en español', () => {
    prefs('en')
    renderStore()
    expect(within(screen.getByTestId('card-DB1082')).getByRole('link', { name: 'Dragon Ball Z 3 albums' })).toBeInTheDocument()
    expect(within(screen.getByTestId('card-VR1111')).getByRole('link', { name: 'Álbum STRANGER THINGS' })).toBeInTheDocument()
    expect(within(screen.getByTestId('card-DB1082')).getByRole('link', { name: 'See details of Dragon Ball Z 3 albums' })).toBeInTheDocument()
  })

  it('detalle: título, estado, datos y botones traducidos', async () => {
    prefs('en', 'USD')
    renderStore('/p/db1082')
    expect(await screen.findByRole('heading', { level: 1, name: 'Dragon Ball Z 3 albums' })).toBeInTheDocument()
    expect(screen.getByTestId('product-code').parentElement).toHaveTextContent('Code DB1082')
    expect(screen.getByText('$ 62.50 USD')).toBeInTheDocument()
    const facts = screen.getByText('Condition').closest('dl')
    expect(within(facts).getByText('Sealed')).toBeInTheDocument()
    expect(within(facts).getByText('Category')).toBeInTheDocument()
    expect(within(screen.getByTestId('buy-bar')).getByRole('button', { name: 'COLLECT' })).toBeInTheDocument()
  })

  it('preventa sin precio: "Price on request" sin convertir', () => {
    prefs('en', 'USD')
    renderStore('/p/pv0001')
    expect(screen.getAllByText('Price on request').length).toBeGreaterThan(0)
    expect(within(screen.getByTestId('buy-bar')).getByRole('button', { name: 'Price to be confirmed' })).toBeDisabled()
  })
})

describe('Mi lista en USD', () => {
  it('líneas y total convertidos con Izipay por defecto; faltantes en inglés', async () => {
    prefs('en', 'USD')
    localStorage.setItem(CART_KEY, JSON.stringify([{ code: 'DB1082', variant: null, qty: 1 }]))
    renderStore()
    await userEvent.click(screen.getByRole('button', { name: /My collections/ }))
    const dialog = await screen.findByRole('dialog', { name: /MY COLLECTIONS/ }, { timeout: 5000 })
    expect(within(within(dialog).getByTestId('line-DB1082')).getByText('$ 62.50 USD')).toBeInTheDocument()
    expect(within(dialog).getByRole('radio', { name: /Pay online by card \(Izipay\)/ })).toBeChecked()
    expect(within(dialog).queryByRole('radio', { name: /Mercado Pago/ })).toBeNull()
    const summary = within(dialog).getByTestId('order-summary')
    // S/ 250 + 5 % = S/ 262.50 → $ 65.63; la comisión cuadra con el subtotal y el total convertidos
    expect(within(summary).getByTestId('summary-fee')).toHaveTextContent('Card fee (5%)$ 3.13 USD')
    expect(dialog).toHaveTextContent('5% fee applies for card payments.')
    expect(within(summary).getByTestId('order-total')).toHaveTextContent('$ 65.63 USD')
    expect(within(dialog).getByText(/Missing: meeting point, name, a valid mobile number, a valid email, accept the policies\./)).toBeInTheDocument()
  })

  it('PayPal: la comisión fija se suma al total en dólares', async () => {
    prefs('en', 'USD')
    localStorage.setItem(CART_KEY, JSON.stringify([{ code: 'DB1082', variant: null, qty: 1 }]))
    renderStore()
    await userEvent.click(screen.getByRole('button', { name: /My collections/ }))
    const dialog = await screen.findByRole('dialog', { name: /MY COLLECTIONS/ }, { timeout: 5000 })
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Abroad' }))
    await userEvent.selectOptions(within(dialog).getByRole('combobox', { name: 'Country' }), 'US')
    await userEvent.click(within(dialog).getByRole('radio', { name: /PayPal/ }))
    // S/ 250 + 8 % = S/ 270 → $ 67.50 + $ 10 fijos = $ 77.50
    expect(within(dialog).getByTestId('order-total')).toHaveTextContent('$ 77.50 USD')
    expect(within(dialog).getByTestId('order-summary')).toHaveTextContent('PayPal fixed fee')
  })
})

describe('Filtros de precio en USD', () => {
  it('se escriben en dólares y se guardan en soles en la URL', async () => {
    prefs('es', 'USD')
    renderStore('/', { settings: { usd_exchange_rate: 4 } })
    const aside = screen.getByRole('complementary', { name: 'Filtros' })
    expect(within(aside).getByText('Precio (USD)')).toBeInTheDocument()
    const min = within(aside).getByLabelText('Mínimo')
    await userEvent.type(min, '20{Enter}')
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('min=80'))
    expect(screen.getByRole('button', { name: 'Quitar filtro Desde $ 20 USD' })).toBeInTheDocument()
  })
})

describe('store_settings en la tienda', () => {
  const DEFAULTS = { mascot_variant: 'christmas', background_image_url: null, dhl_fuel_surcharge_pct: 43, dhl_igv_pct: 18, dhl_default_item_weight_kg: 0.35, ...PROMO_DEFAULTS, courtesy_min_purchase_pen: 40 }

  it('normaliza el valor de Supabase y nunca deja un tipo de cambio inválido', () => {
    expect(normalizeSettings({ usd_exchange_rate: '3.8000' })).toEqual({ usd_exchange_rate: 3.8, ...DEFAULTS })
    expect(normalizeSettings({ usd_exchange_rate: 0 })).toEqual({ usd_exchange_rate: DEFAULT_USD_RATE, ...DEFAULTS })
    expect(normalizeSettings(null)).toEqual({ usd_exchange_rate: DEFAULT_USD_RATE, ...DEFAULTS })
  })

  it('normaliza los parámetros DHL (texto de numeric) y un valor inválido vuelve al default', () => {
    expect(normalizeSettings({ dhl_fuel_surcharge_pct: '40.50', dhl_igv_pct: '0', dhl_default_item_weight_kg: '0.500' }))
      .toMatchObject({ dhl_fuel_surcharge_pct: 40.5, dhl_igv_pct: 0, dhl_default_item_weight_kg: 0.5 })
    expect(normalizeSettings({ dhl_fuel_surcharge_pct: -1, dhl_igv_pct: 'x', dhl_default_item_weight_kg: 0 }))
      .toMatchObject({ dhl_fuel_surcharge_pct: 43, dhl_igv_pct: 18, dhl_default_item_weight_kg: 0.35 })
  })

  it('normaliza la apariencia: mascota válida y fondo solo con URL http(s) o ruta', () => {
    expect(normalizeSettings({ mascot_variant: 'normal', background_image_url: 'https://x.test/bg.webp' }))
      .toMatchObject({ mascot_variant: 'normal', background_image_url: 'https://x.test/bg.webp' })
    expect(normalizeSettings({ mascot_variant: 'pirata', background_image_url: 'javascript:alert(1)' }))
      .toMatchObject(DEFAULTS)
  })

  /** Cliente falso: cada tabla responde lo suyo y se anotan las llamadas. */
  function settingsClient(responses) {
    const calls = []
    const client = {
      from: (table) => {
        const q = {
          select: (c) => { calls.push([table, 'select', c]); return q },
          eq: (k, v) => { calls.push([table, 'eq', k, v]); return q },
          limit: (n) => { calls.push([table, 'limit', n]); return q },
          maybeSingle: async () => responses[table],
        }
        return q
      },
    }
    return { client, calls }
  }

  it('fetchStoreSettings lee la fila 1 y el fondo activo; sin cliente devuelve el default', async () => {
    const { client, calls } = settingsClient({
      store_settings: { data: { usd_exchange_rate: '3.9000', mascot_variant: 'normal' }, error: null },
      site_backgrounds: { data: { image_url: '/images/FONDO%20NIEVE.webp' }, error: null },
    })
    expect(await fetchStoreSettings(client))
      .toEqual({ ...DEFAULTS, usd_exchange_rate: 3.9, mascot_variant: 'normal', background_image_url: '/images/FONDO%20NIEVE.webp' })
    expect(calls).toEqual([
      ['store_settings', 'select', 'usd_exchange_rate, mascot_variant, dhl_fuel_surcharge_pct, dhl_igv_pct, dhl_default_item_weight_kg, promo_section_enabled, promo_section_title_es, promo_section_title_en, promo_include_discounted, courtesy_min_purchase_pen'], ['store_settings', 'eq', 'id', 1],
      ['site_backgrounds', 'select', 'image_url'], ['site_backgrounds', 'eq', 'is_active', true], ['site_backgrounds', 'limit', 1],
    ])
    expect(await fetchStoreSettings(null)).toEqual({ usd_exchange_rate: DEFAULT_USD_RATE, ...DEFAULTS })
  })

  it('fetchStoreSettings: sin fondo activo, o si site_backgrounds falla, usa el fondo base', async () => {
    const ok = { data: { usd_exchange_rate: '3.9000', mascot_variant: 'normal' }, error: null }
    const none = settingsClient({ store_settings: ok, site_backgrounds: { data: null, error: null } })
    expect((await fetchStoreSettings(none.client)).background_image_url).toBeNull()
    const broken = settingsClient({ store_settings: ok, site_backgrounds: { data: null, error: { message: 'relation does not exist' } } })
    expect(await fetchStoreSettings(broken.client)).toMatchObject({ usd_exchange_rate: 3.9, background_image_url: null })
  })
})
