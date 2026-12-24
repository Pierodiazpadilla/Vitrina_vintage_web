import { readFileSync } from 'node:fs'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../../src/App.jsx'
import { PRODUCTS } from '../fixtures/products.js'
import { CART_KEY } from '../../src/features/cart/cartStore.js'
import { COURTESY_PICKS_KEY } from '../../src/features/cart/CourtesyPicker.jsx'
import { POLICY_TABS, POLICY_TABS_EN } from '../../src/features/policies/content.js'
import { fakeApi, renderAdmin } from './adminHelpers.jsx'
import { LANG_KEY } from '../../src/lib/locale.jsx'
import * as izipay from '../../src/features/cart/izipayClient.js'

vi.mock('../../src/features/cart/izipayClient.js', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, createIzipayPayment: vi.fn(async () => { throw Object.assign(new Error('x'), { code: 'server_error' }) }), cancelIzipayPayment: vi.fn(async () => ({ ok: true })) }
})

const SPEECH = 'Si deseas puedes elegir GRATIS 1 póster gigante o 4 armables A4. Aplica por monto total de compra, no por colección adquirida. Son los únicos modelos.'
const POSTER = { id: 'p1', title_es: 'POSTER A1 - POKÉMON', title_en: null, conditions_es: 'POSTER GIGANTE', image_url: null, sort_order: 0, is_active: true, extra_price_pen: '15.00', max_free_qty: 1 }
const PENDING = { id: 'p2', title_es: 'POSTER A1 - DIGIMON', title_en: null, conditions_es: '', image_url: null, sort_order: 1, is_active: true, extra_price_pen: null, max_free_qty: 1 }
const ARM = (id, title) => ({ id, title_es: title, title_en: null, conditions_es: 'TAMAÑO A4', image_url: null, sort_order: 5, is_active: true, extra_price_pen: '3.00', max_free_qty: 4 })
const COURTESIES = [POSTER, PENDING, ARM('a1', 'ARMABLE PIKACHU'), ARM('a2', 'ARMABLE DIORAMA')]
const OLD_PHRASE = 'Desde la segunda, cada unidad tiene costo adicional.'
const CHEAP = { ...PRODUCTS.find((p) => p.code === 'VR1111'), code: 'CH0001', title: 'Álbum barato', price: 30, stock: 5, discount_percent: 0 }
const CATALOG = [...PRODUCTS, CHEAP]

function open(path = '/', { courtesies = COURTESIES, min = 40, rate = 3.75 } = {}) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App catalog={{ products: CATALOG, loading: false, error: null }} courtesies={courtesies} settings={{ usd_exchange_rate: rate, courtesy_min_purchase_pen: min }} />
    </MemoryRouter>,
  )
}
async function openCart(lines, picks) {
  localStorage.setItem(CART_KEY, JSON.stringify(lines))
  if (picks) localStorage.setItem(COURTESY_PICKS_KEY, JSON.stringify(picks))
  open('/')
  await userEvent.click(screen.getByRole('button', { name: /Mis colecciones,/ }))
  return screen.findByRole('dialog', { name: /MIS COLECCIONES/ }, { timeout: 5000 })
}
const total = (dialog) => within(dialog).getByTestId('order-total').textContent

beforeAll(async () => {
  await import('../../src/features/cart/CartPanel.jsx')
})
beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
})

describe('Cortesía en el carrito', () => {
  it('< S/ 40: aviso compacto con cuánto falta y sin selector', async () => {
    const dialog = await openCart([{ code: 'CH0001', variant: null, qty: 1 }])
    expect(within(dialog).getByTestId('courtesy-missing')).toHaveTextContent('Te faltan S/ 10.00 para elegir tu cortesía GRATIS')
    expect(within(dialog).queryByTestId('courtesy-picker')).toBeNull()
  })

  it('al bajar del mínimo se retira sola la cortesía gratis y se avisa', async () => {
    const dialog = await openCart([{ code: 'CH0001', variant: null, qty: 2 }], [{ id: 'p1', qty: 1 }])
    expect(within(dialog).getByTestId('courtesy-option-p1')).toHaveTextContent('1 × GRATIS')
    await userEvent.click(within(within(dialog).getByTestId('line-CH0001')).getByRole('button', { name: 'Quitar uno' }))
    expect(await within(dialog).findByTestId('courtesy-removed')).toHaveTextContent('Tu compra bajó del mínimo: retiramos la cortesía GRATIS que habías elegido.')
    expect(within(dialog).getByTestId('courtesy-missing')).toHaveTextContent('Te faltan S/ 10.00')
    await waitFor(() => expect(JSON.parse(localStorage.getItem(COURTESY_PICKS_KEY))).toEqual([]))
    expect(within(dialog).queryByTestId('summary-courtesy')).toBeNull()
  })

  it('>= S/ 40 con 1 cortesía: GRATIS y el total no cambia', async () => {
    const dialog = await openCart([{ code: 'VR1111', variant: null, qty: 1 }])
    const before = total(dialog)
    expect(before).toBe('S/ 52.50') // 50 + 5 % de Izipay
    await userEvent.click(within(dialog).getByRole('button', { name: 'Agregar POSTER A1 - POKÉMON' }))
    expect(within(dialog).getByTestId('courtesy-option-p1')).toHaveTextContent('1 × GRATIS')
    expect(within(dialog).getByTestId('summary-courtesy')).toHaveTextContent('CortesíaGRATIS')
    expect(total(dialog)).toBe(before)
  })

  it('2 unidades con precio: 1 GRATIS + 1 adicional antes del 5 % de Izipay; con Yape, sin comisión', async () => {
    const dialog = await openCart([{ code: 'VR1111', variant: null, qty: 1 }])
    const add = within(dialog).getByRole('button', { name: 'Agregar POSTER A1 - POKÉMON' })
    await userEvent.click(add)
    await userEvent.click(add)
    expect(within(dialog).getByTestId('courtesy-option-p1')).toHaveTextContent('1 × GRATIS + 1 × adicional S/ 15.00')
    expect(within(dialog).getByTestId('summary-courtesy')).toHaveTextContent('Cortesías adicionalesS/ 15.00')
    expect(within(dialog).getByTestId('summary-fee')).toHaveTextContent('S/ 3.25')
    expect(total(dialog)).toBe('S/ 68.25')
    await userEvent.click(within(dialog).getByRole('radio', { name: /^Yape/ }))
    expect(within(dialog).queryByTestId('summary-fee')).toBeNull()
    expect(total(dialog)).toBe('S/ 65.00')
  })

  it('instrucción limpia: sin la frase contradictoria y con la tarifa junto a cada ítem', async () => {
    const dialog = await openCart([{ code: 'VR1111', variant: null, qty: 1 }])
    const picker = within(dialog).getByTestId('courtesy-picker')
    expect(picker).toHaveTextContent('Elige gratis 1 póster gigante o 4 armables A4.')
    expect(picker).not.toHaveTextContent(OLD_PHRASE)
    expect(within(within(dialog).getByTestId('courtesy-option-p1')).getByTestId('courtesy-rate')).toHaveTextContent('Adicional: S/ 15.00 c/u')
    expect(within(within(dialog).getByTestId('courtesy-option-a1')).getByTestId('courtesy-rate')).toHaveTextContent('Adicional: S/ 3.00 c/u')
    expect(within(within(dialog).getByTestId('courtesy-option-p2')).queryByTestId('courtesy-rate')).toBeNull()
  })

  it('el + no se bloquea con precio: 3 pósters = GRATIS + 2 × S/ 15.00, sumados antes del 5 % de Izipay', async () => {
    const dialog = await openCart([{ code: 'VR1111', variant: null, qty: 1 }])
    const add = within(dialog).getByRole('button', { name: 'Agregar POSTER A1 - POKÉMON' })
    for (let i = 0; i < 3; i++) await userEvent.click(add)
    expect(add).toBeEnabled()
    expect(within(within(dialog).getByTestId('courtesy-option-p1')).getByTestId('courtesy-line')).toHaveTextContent('1 × GRATIS + 2 × adicional S/ 15.00')
    expect(within(dialog).getByTestId('summary-courtesy')).toHaveTextContent('Cortesías adicionalesS/ 30.00')
    expect(within(dialog).getByTestId('summary-fee')).toHaveTextContent('S/ 4.00') // 5 % de (50 + 30)
    expect(total(dialog)).toBe('S/ 84.00')
    await userEvent.click(within(dialog).getByRole('radio', { name: /^Transferencia/ }))
    expect(within(dialog).queryByTestId('summary-fee')).toBeNull()
    expect(total(dialog)).toBe('S/ 80.00')
  })

  it('armables A4: 4 GRATIS combinando modelos y el 5.º a S/ 3.00', async () => {
    const dialog = await openCart([{ code: 'VR1111', variant: null, qty: 1 }])
    const pika = within(dialog).getByRole('button', { name: 'Agregar ARMABLE PIKACHU' })
    const dio = within(dialog).getByRole('button', { name: 'Agregar ARMABLE DIORAMA' })
    for (let i = 0; i < 3; i++) await userEvent.click(pika)
    await userEvent.click(dio)
    expect(within(dialog).getByTestId('summary-courtesy')).toHaveTextContent('CortesíaGRATIS')
    expect(total(dialog)).toBe('S/ 52.50')
    await userEvent.click(dio)
    expect(dio).toBeEnabled()
    expect(within(within(dialog).getByTestId('courtesy-option-a2')).getByTestId('courtesy-line')).toHaveTextContent('1 × GRATIS + 1 × adicional S/ 3.00')
    expect(total(dialog)).toBe('S/ 55.65') // (50 + 3) × 1.05
    await userEvent.click(within(dialog).getByRole('radio', { name: /^Yape/ }))
    expect(total(dialog)).toBe('S/ 53.00')
  })

  it('sin precio adicional (null): bloquea el + al llegar al cupo gratis, sin hablar de costo adicional', async () => {
    const dialog = await openCart([{ code: 'VR1111', variant: null, qty: 1 }])
    const add = within(dialog).getByRole('button', { name: 'Agregar POSTER A1 - DIGIMON' })
    await userEvent.click(add)
    const option = within(dialog).getByTestId('courtesy-option-p2')
    expect(option).toHaveTextContent('1 × GRATIS')
    expect(add).toBeDisabled()
    expect(add).not.toHaveAttribute('title')
    expect(option).not.toHaveTextContent(/adicional|confirmar/i)
    // la otra (con precio) sí admite un adicional pagado
    expect(within(dialog).getByRole('button', { name: 'Agregar POSTER A1 - POKÉMON' })).toBeEnabled()
    expect(total(dialog)).toBe('S/ 52.50')
  })

  it('Izipay recibe solo ids y cantidades; WhatsApp lleva GRATIS y adicional pagado', async () => {
    const dialog = await openCart([{ code: 'VR1111', variant: null, qty: 1 }])
    const add = within(dialog).getByRole('button', { name: 'Agregar POSTER A1 - POKÉMON' })
    await userEvent.click(add)
    await userEvent.click(add)
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Nombre completo' }), 'Ana')
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Correo electrónico' }), 'ana@example.com')
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Celular / WhatsApp' }), '987654321')
    await userEvent.selectOptions(within(dialog).getByRole('combobox', { name: 'Punto de encuentro' }), 'Real Plaza Centro Cívico')
    await userEvent.click(within(dialog).getByRole('checkbox', { name: /acepto las Políticas/ }))
    await userEvent.click(within(dialog).getByTestId('izipay-pay'))
    expect(izipay.createIzipayPayment.mock.calls[0][0].courtesies).toEqual([{ id: 'p1', qty: 2 }])

    await userEvent.click(within(dialog).getByRole('radio', { name: /^Yape/ }))
    const link = within(dialog).getByRole('link', { name: /Coordinar pedido/ })
    expect(link.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/51941392619\?text=/)
    const text = decodeURIComponent(link.getAttribute('href').split('text=')[1])
    expect(text).toContain('- POSTER A1 - POKÉMON (x1) — GRATIS')
    expect(text).toContain('- POSTER A1 - POKÉMON (x1) — Adicional pagado S/ 15.00 c/u = S/ 15.00')
    expect(text).toContain('*Total:* S/ 65.00')
  }, 20000)
})

describe('Cortesía en la vista pública', () => {
  it('franja de portada: GRATIS con el mínimo dinámico; sin cortesías activas se oculta', () => {
    const { unmount } = open('/', { min: 55 })
    expect(screen.getByTestId('courtesy-strip-text').textContent).toBe('¡Elige tu cortesía GRATIS, por compras mayores de 55 soles!')
    unmount()
    open('/', { courtesies: [{ ...POSTER, is_active: false }] })
    expect(screen.queryByTestId('courtesy-strip')).toBeNull()
  })

  it.each([
    [40, 3.75, 11], [40, 3.5, 12], [40, 4, 10], [55, 3.75, 15],
    // tasa ausente o inválida: el tipo de cambio por defecto (3.75)
    [40, null, 11], [40, 0, 11], [40, -1, 11], [40, 'abc', 11],
  ])('franja en inglés: S/ %s con tasa %s → $%s USD', (min, rate, usd) => {
    localStorage.setItem(LANG_KEY, JSON.stringify('en'))
    open('/', { min, rate })
    expect(screen.getByTestId('courtesy-strip-text').textContent).toBe(`Choose your FREE gift, on orders over $${usd} USD!`)
  })

  it('franja en español: siempre en soles, sea cual sea la tasa', () => {
    open('/', { rate: 3.5 })
    expect(screen.getByTestId('courtesy-strip-text').textContent).toBe('¡Elige tu cortesía GRATIS, por compras mayores de 40 soles!')
  })

  it('/politicas#cortesias: insignia GRATIS, umbral, speech oficial y adicional solo con precio; nunca un precio base', async () => {
    open('/politicas#cortesias')
    const rule = await screen.findByTestId('courtesy-rule', {}, { timeout: 5000 })
    expect(rule).toHaveTextContent('GRATIS')
    expect(rule).toHaveTextContent('Desde S/ 40.00')
    expect(rule).toHaveTextContent('Por compras a partir de S/ 40.00')
    expect(screen.getByTestId('courtesy-speech')).toHaveTextContent(SPEECH)
    const cards = screen.getAllByTestId('courtesy-card')
    expect(within(cards[0]).getByTestId('courtesy-extra')).toHaveTextContent('Adicional: S/ 15.00 c/u')
    expect(within(cards[1]).queryByTestId('courtesy-extra')).toBeNull()
    for (const card of cards) expect(card).toHaveTextContent('GRATIS')
  })
})

describe('Políticas de Cortesías: paridad content.js ↔ documento', () => {
  const doc = readFileSync('docs/politicas_y_condiciones_de_vitrina_vintage.md', 'utf8')
  const section = doc.slice(doc.indexOf('## 12. Cortesías'))
  const es = JSON.stringify(POLICY_TABS[5])

  it('speech exacto, umbral S/ 40.00, máximo 1 gratis y adicionales con costo (ES, EN y .md)', () => {
    expect(es).toContain(SPEECH)
    expect(section).toContain(SPEECH)
    for (const text of [es, section]) {
      expect(text).toContain('S/ 40.00')
      expect(text).toMatch(/por monto total de compra, no por colección adquirida/i)
      expect(text).toMatch(/Máximo 1 artículo gratis por pedido/)
      expect(text).toMatch(/4 armables A4/)
      expect(text).toMatch(/costo extra según la tarifa vigente/)
    }
    const en = JSON.stringify(POLICY_TABS_EN[5])
    expect(en).toContain('These are the only models.')
    expect(en).toContain('S/ 40.00')
    expect(en).toMatch(/Maximum 1 free item per order/)
    // el resto de condiciones no cambia: plazo de reclamos y números separados
    expect(JSON.stringify(POLICY_TABS[0])).toContain('Yape y Plin: se paga al 981 753 926 (solo pagos); la constancia se envía al WhatsApp 941 392 619.')
    expect(doc).toContain('05 días calendario')
  })
})

describe('/admin → Cortesías: compra mínima, precio adicional y máximo gratis', () => {
  it('guarda la compra mínima y crea con precio adicional y máximo gratis', async () => {
    const api = fakeApi({
      listCourtesies: vi.fn(async () => [{ ...POSTER, product: null }, { ...PENDING, product: null }]),
      getSettings: vi.fn(async () => ({ id: 1, usd_exchange_rate: '3.75', courtesy_min_purchase_pen: '40.00' })),
    })
    renderAdmin('/admin/promos/cortesias', { api })
    await screen.findByTestId('courtesy-row-0', {}, { timeout: 5000 })
    expect(screen.getByTestId('courtesy-rule-0')).toHaveTextContent('Adicional S/ 15.00 c/u · Máx. gratis 1')
    expect(screen.getByTestId('courtesy-rule-1')).toHaveTextContent('Adicional por confirmar · Máx. gratis 1')

    const minForm = within(screen.getByRole('form', { name: 'Compra mínima para cortesía (S/)' }))
    const min = minForm.getByRole('textbox', { name: 'Compra mínima para cortesía (S/)' })
    await waitFor(() => expect(min).toHaveValue('40.00'))
    await userEvent.clear(min)
    await userEvent.type(min, '45.5')
    await userEvent.click(minForm.getByRole('button', { name: 'Guardar mínimo' }))
    await waitFor(() => expect(api.updateCourtesyMin).toHaveBeenCalledWith('45.5'))
    expect(await minForm.findByRole('status')).toHaveTextContent('Compra mínima guardada')
    expect(min).toHaveValue('45.50')

    const form = within(screen.getByRole('form', { name: 'Nueva cortesía' }))
    await userEvent.type(form.getByLabelText('Título'), 'ARMABLE PIKACHU')
    await userEvent.type(form.getByLabelText('Precio por unidad adicional (S/)'), '3')
    const max = form.getByLabelText('Máximo gratis')
    await userEvent.clear(max)
    await userEvent.type(max, '4')
    await userEvent.click(form.getByRole('button', { name: 'Crear cortesía' }))
    await waitFor(() => expect(api.createCourtesy).toHaveBeenCalledWith(expect.objectContaining({ title_es: 'ARMABLE PIKACHU', extra_price_pen: '3', max_free_qty: '4' }), null))
  })
})

describe('/admin/pedidos: cortesías en la tarjeta y en "Copiar envío"', () => {
  it('muestra GRATIS y adicional pagado, y los copia con la dirección', async () => {
    const order = {
      id: 'o1', order_code: 'VV-2026-0200', status: 'paid', customer_name: 'Ana Torres', customer_email: 'ana@example.com', customer_phone: '+51987654321',
      delivery_method: 'olva',
      delivery_details: {
        location: 'lima', province: 'Lima', city: 'Santiago de Surco', address: 'Av. Primavera', address_number: '123', dni: '45678912',
        courtesies: [{ id: 'p1', title: 'POSTER A1 - POKÉMON', qty: 2, free_qty: 1, paid_qty: 1, unit_extra_pen: 15, extra_pen: 15 }],
        courtesies_extra_pen: 15, payment_fee: 5.75, payment_fee_pct: 5,
      },
      items: [{ product_id: 'x', code: 'VR1111', title: 'Álbum', version: null, qty: 1, unit_price_pen: 100, is_preorder: false }],
      currency: 'PEN', exchange_rate: '3.75', subtotal_pen: '100.00', shipping_pen: '0.00', discount_pen: '0.00', total_pen: '120.75', total_charged: '120.75',
      coupon_code: null, created_at: '2026-12-22T15:00:00Z', paid_at: '2026-12-22T15:02:00Z',
    }
    renderAdmin('/admin/pedidos', { api: fakeApi({ listOrders: vi.fn(async () => [order]) }) })
    const card = await screen.findByTestId('order-VV-2026-0200', {}, { timeout: 5000 })
    expect(within(card).getByTestId('order-delivery-data')).toHaveTextContent('Cortesías: POSTER A1 - POKÉMON: 1 × GRATIS + 1 × adicional S/ 15.00')
    expect(card).toHaveTextContent('Cortesías adicionales S/ 15.00')
    const user = userEvent.setup()
    await user.click(within(card).getByRole('button', { name: 'Copiar envío' }))
    expect(await navigator.clipboard.readText()).toContain('Cortesías: POSTER A1 - POKÉMON: 1 × GRATIS + 1 × adicional S/ 15.00')
  })
})
