import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from './helpers.jsx'
import { byCode } from '../fixtures/products.js'
import { CART_KEY } from '../../src/features/cart/cartStore.js'

const location = () => screen.getByTestId('location').textContent
const card = (code) => screen.getByTestId(`card-${code}`)
const openCard = async (code) => {
  await userEvent.click(within(within(card(code)).getByRole('heading')).getByRole('link'))
  return screen.findByRole('dialog')
}

beforeEach(() => localStorage.clear())

describe('Vista rápida', () => {
  it('abre la ficha completa sobre el catálogo sin cambiar la URL', async () => {
    renderApp('/?cat=futbol')
    const d = await openCard('VR1149')
    expect(location()).toBe('/?cat=futbol')
    expect(card('VR1149')).toBeInTheDocument()
    expect(within(d).getByRole('heading', { name: 'Álbum Tapa dura, COPA MUNDIAL 2026' })).toBeInTheDocument()
    expect(within(d).getByText('S/ 162.50')).toBeInTheDocument()
    expect(within(d).getByTestId('zoom-layer')).toBeInTheDocument()
    expect(within(d).getByRole('button', { name: 'Agregar al carrito' })).toBeInTheDocument()
    expect(d.querySelector('a[href*="wa.me"]')).toBeNull()
    expect(document.body.style.overflow).toBe('hidden')
  })

  it.each([
    ['X', (d) => userEvent.click(within(d).getByRole('button', { name: 'Cerrar ficha' }))],
    ['clic fuera', () => userEvent.click(screen.getByTestId('quickview-scrim'))],
    ['Escape', () => userEvent.keyboard('{Escape}')],
  ])('cierra con %s sin mover el scroll y devuelve el foco', async (_, close) => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    const into = vi.fn()
    Element.prototype.scrollIntoView = into
    renderApp('/?cat=futbol')
    const d = await openCard('VR1149')
    await close(d)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(location()).toBe('/?cat=futbol')
    expect(scrollTo).not.toHaveBeenCalled()
    expect(into).not.toHaveBeenCalled()
    expect(document.body.style.overflow).toBe('')
    expect(card('VR1149')).toContainElement(document.activeElement)
    scrollTo.mockRestore()
    delete Element.prototype.scrollIntoView
  })

  it('las versiones se eligen dentro del modal', async () => {
    renderApp('/')
    await userEvent.click(within(card('TMP-3f9a1c2b')).getByRole('link', { name: 'Elegir versión' }))
    const d = await screen.findByRole('dialog')
    await userEvent.click(within(d).getByRole('radio', { name: /Tapa dura/ }))
    await userEvent.click(within(d).getByRole('button', { name: 'Agregar al carrito' }))
    expect(JSON.parse(localStorage.getItem(CART_KEY))).toEqual([{ code: 'TMP-3f9a1c2b', variant: 'Tapa dura', qty: 1 }])
    await userEvent.click(within(d).getByRole('button', { name: /Ver mi lista/ }))
    expect(await screen.findByRole('dialog', { name: /MI LISTA/ }, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.queryByTestId('quickview')).toBeNull()
  })

  it('ctrl+clic conserva el enlace normal y /p/:code sigue siendo una página', async () => {
    renderApp('/')
    const link = within(within(card('DB1082')).getByRole('heading')).getByRole('link')
    expect(link).toHaveAttribute('href', '/p/db1082')
    fireEvent.click(link, { ctrlKey: true })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('/p/:code directo no abre modal', () => {
    renderApp('/p/db1082')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
  })
})

describe('Carrusel en la tarjeta', () => {
  const src = (code) => card(code).querySelector('img').getAttribute('src')
  it('flechas y puntos cambian la foto sin abrir el modal', async () => {
    const p = byCode('VR1149')
    renderApp('/')
    expect(src('VR1149')).toBe(p.images[0].thumb)
    await userEvent.click(within(card('VR1149')).getByRole('button', { name: 'Foto siguiente' }))
    expect(src('VR1149')).toBe(p.images[1].thumb)
    await userEvent.click(within(card('VR1149')).getByRole('button', { name: 'Foto siguiente' }))
    expect(src('VR1149')).toBe(p.images[0].thumb)
    await userEvent.click(within(card('VR1149')).getByRole('button', { name: 'Ver foto 2' }))
    expect(src('VR1149')).toBe(p.images[1].thumb)
    expect(screen.queryByRole('dialog')).toBeNull()
  })
  it('con una sola foto no hay controles', () => {
    renderApp('/')
    expect(within(card('DB1082')).queryByRole('button', { name: 'Foto siguiente' })).toBeNull()
  })
  it('en táctil se desliza con el dedo', () => {
    renderApp('/')
    const el = card('VR1149')
    fireEvent.touchStart(el, { touches: [{ clientX: 150, clientY: 10 }] })
    fireEvent.touchEnd(el, { changedTouches: [{ clientX: 60, clientY: 12 }] })
    expect(src('VR1149')).toBe(byCode('VR1149').images[1].thumb)
  })

  it('"Ver detalles" de la tarjeta abre la vista rápida', async () => {
    renderApp('/')
    await userEvent.click(within(card('VR1111')).getByRole('link', { name: 'Ver detalles' }))
    const d = await screen.findByRole('dialog')
    expect(d).toHaveAttribute('aria-labelledby', 'quickview-title')
    expect(document.getElementById('quickview-title')).toHaveTextContent(byCode('VR1111').title)
    expect(location()).toBe('/')
  })
})
