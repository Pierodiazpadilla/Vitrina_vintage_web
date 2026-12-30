import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom'
import App from '../../src/App.jsx'
import { courtesyPath, courtesyRef, findCourtesy } from '../../src/shared/courtesies.js'
import { PRODUCTS } from '../fixtures/products.js'
import { fakeApi, renderAdmin } from './adminHelpers.jsx'

// Dos pósters con el mismo título: solo el código los distingue
const LIST = [
  { id: 'aaaa-1', code: 'CT0001', title_es: 'Póster Sakura', conditions_es: 'TAMAÑO: 90*60CM\nÚNICO MODELO', image_url: 'https://x.test/1.webp', sort_order: 0, is_active: true, extra_price_pen: 15, max_free_qty: 1 },
  { id: 'aaaa-2', code: 'CT0002', title_es: 'Póster Sakura', conditions_es: 'TAMAÑO: 70*45CM', image_url: 'https://x.test/2.webp', sort_order: 1, is_active: true, extra_price_pen: 3, max_free_qty: 4 },
  { id: 'aaaa-3', code: 'CT0003', title_es: 'Retirada', conditions_es: '', image_url: null, sort_order: 2, is_active: false },
]
let loc
let nav
function Probe() {
  loc = useLocation()
  nav = useNavigate()
  return null
}
const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
const url = () => loc.pathname + loc.search + loc.hash
const open = (path, courtesies = LIST) => render(
  <MemoryRouter initialEntries={[path]}><App catalog={{ products: PRODUCTS, loading: false, error: null }} courtesies={courtesies} /><Probe /></MemoryRouter>,
)
const cards = () => screen.findAllByTestId('courtesy-card', {}, { timeout: 5000 })
const dialog = () => screen.findByRole('dialog', { name: 'Póster Sakura' }, { timeout: 5000 })
const clipboard = (writeText) => Object.defineProperty(navigator, 'clipboard', { value: writeText && { writeText }, configurable: true })
const onCourtesies = () => expect(screen.getByRole('tab', { name: 'Cortesías' })).toHaveAttribute('aria-selected', 'true')

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
  delete navigator.clipboard
  delete document.execCommand
})

describe('Enlace de una cortesía', () => {
  it('es único aunque se repita el título, y nunca se resuelve por título', () => {
    expect(courtesyPath(LIST[0])).toBe('/politicas?cortesia=ct0001#cortesias')
    expect(courtesyPath(LIST[1])).toBe('/politicas?cortesia=ct0002#cortesias')
    expect(findCourtesy(LIST, 'ct0002')).toBe(LIST[1])
    expect(findCourtesy(LIST, ' CT0002 ')).toBe(LIST[1])
    for (const ref of ['Póster Sakura', '', null, 'ct00']) expect(findCourtesy(LIST, ref)).toBeNull()
  })

  it('sin código todavía usa el id, que sigue abriendo la misma cuando ya lo tenga', () => {
    expect(courtesyRef({ id: 'AAAA-2' })).toBe('aaaa-2')
    expect(findCourtesy(LIST, 'aaaa-2')).toBe(LIST[1])
  })
})

describe('Tarjeta y detalle', () => {
  it('cada tarjeta tiene lupa y 3 rayitas; las rayitas abren su detalle y × vuelve sin salir de Cortesías', async () => {
    open('/politicas#cortesias')
    const card = within((await cards())[1])
    expect(card.getByRole('button', { name: 'Ampliar imagen de Póster Sakura' })).toBeInTheDocument()
    const more = card.getByRole('link', { name: 'Ver detalles de Póster Sakura' })
    expect(more).toHaveAttribute('href', '/politicas?cortesia=ct0002#cortesias')
    await userEvent.click(more)
    const d = await dialog()
    for (const text of ['CT0002', 'TAMAÑO: 70*45CM', 'S/ 3.00', 'GRATIS']) expect(d).toHaveTextContent(text)
    expect(d.querySelector('img')).toHaveAttribute('src', 'https://x.test/2.webp')
    expect(url()).toBe('/politicas?cortesia=ct0002#cortesias')
    await userEvent.click(within(d).getByRole('button', { name: 'Cerrar detalle' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(url()).toBe('/politicas#cortesias')
    onCourtesies()
    expect(more).toHaveFocus()
  })

  it('atrás del navegador lo cierra; abrir y cerrar no mueve la página', async () => {
    open('/politicas#cortesias')
    const more = within((await cards())[0]).getByRole('link')
    await frames() // el encuadre de la llegada
    const scroll = vi.fn()
    const before = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = scroll
    await userEvent.click(more)
    await dialog()
    act(() => nav(-1))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await frames()
    expect(scroll.mock.contexts).not.toContain(screen.getByRole('tablist'))
    Element.prototype.scrollIntoView = before
  })

  it('con la lupa encima, Escape cierra solo el visor; el segundo Escape cierra el detalle', async () => {
    open('/politicas?cortesia=ct0001#cortesias')
    const d = await dialog()
    await userEvent.click(within(d).getByRole('button', { name: 'Ampliar imagen de Póster Sakura' }))
    expect(screen.getByTestId('image-viewer')).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByTestId('image-viewer')).toBeNull()
    expect(screen.getByTestId('courtesy-detail')).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByTestId('courtesy-detail')).toBeNull())
    expect(document.body.style.overflow).toBe('')
  })
})

describe('Enlace directo', () => {
  it.each(['/politicas?cortesia=ct0002#cortesias', '/politicas?cortesia=CT0002'])('%s abre esa cortesía exacta; clic fuera limpia la URL', async (path) => {
    open(path)
    expect(await dialog()).toHaveTextContent('CT0002')
    onCourtesies()
    fireEvent.click(screen.getByTestId('courtesy-detail-scrim'))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(url()).toBe('/politicas#cortesias')
    onCourtesies()
  })

  it('conserva los demás parámetros al cerrar', async () => {
    open('/politicas?utm_source=ig&cortesia=ct0001#cortesias')
    await dialog()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(url()).toBe('/politicas?utm_source=ig#cortesias'))
  })

  it.each(['ct0003', 'ct9999'])('%s (inactiva o inexistente): aviso suave y la pestaña abierta', async (ref) => {
    open(`/politicas?cortesia=${ref}#cortesias`)
    expect(await screen.findByTestId('courtesy-missing', {}, { timeout: 5000 })).toHaveTextContent('Esta cortesía ya no está disponible')
    expect(screen.queryByRole('dialog')).toBeNull()
    onCourtesies()
    expect(await cards()).toHaveLength(2)
  })
})

describe('Copiar enlace', () => {
  const link = `${window.location.origin}/politicas?cortesia=ct0001#cortesias`

  it('copia el enlace exacto y lo confirma', async () => {
    open('/politicas?cortesia=ct0001#cortesias')
    const d = await dialog()
    const writeText = vi.fn(async () => {})
    clipboard(writeText)
    fireEvent.click(within(d).getByRole('button', { name: 'Copiar enlace de Póster Sakura' }))
    expect(await within(d).findByText('¡Enlace copiado!')).toBeInTheDocument()
    expect(writeText).toHaveBeenCalledWith(link)
  })

  it('con el portapapeles bloqueado muestra el enlace seleccionado', async () => {
    open('/politicas?cortesia=ct0001#cortesias')
    const d = await dialog()
    clipboard(vi.fn(async () => { throw new Error('NotAllowedError') }))
    fireEvent.click(within(d).getByRole('button', { name: 'Copiar enlace de Póster Sakura' }))
    const input = await within(d).findByLabelText(/Tu navegador no dejó copiar/)
    expect(input).toHaveValue(link)
    expect(input).toHaveFocus()
    expect(within(d).queryByText('¡Enlace copiado!')).toBeNull()
  })

  it('/admin → Cortesías: un botón por ítem', async () => {
    renderAdmin('/admin/promos/cortesias', { api: fakeApi({ listCourtesies: vi.fn(async () => structuredClone(LIST)) }) })
    const row = within(await screen.findByTestId('courtesy-row-1', {}, { timeout: 5000 }))
    const writeText = vi.fn(async () => {})
    clipboard(writeText)
    fireEvent.click(row.getByRole('button', { name: 'Copiar enlace de Póster Sakura' }))
    expect(await row.findByText('¡Enlace copiado!')).toBeInTheDocument()
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/politicas?cortesia=ct0002#cortesias`)
    expect(screen.getAllByRole('button', { name: /^Copiar enlace de/ })).toHaveLength(3)
  })
})
