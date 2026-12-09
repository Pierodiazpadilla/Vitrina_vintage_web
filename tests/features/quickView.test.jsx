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
  it('abre la ficha sobre el catálogo y la URL pasa a /p/:code', async () => {
    renderApp('/?cat=futbol')
    const d = await openCard('VR1149')
    expect(location()).toBe('/p/vr1149')
    expect(card('VR1149')).toBeInTheDocument()
    expect(within(d).getByRole('heading', { name: 'Álbum Tapa dura, COPA MUNDIAL 2026' })).toBeInTheDocument()
    expect(within(d).getByText('S/ 162.50')).toBeInTheDocument()
    expect(within(d).getByTestId('zoom-layer')).toBeInTheDocument()
    expect(within(d).getByRole('button', { name: 'COLECCIONAR' })).toBeInTheDocument()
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
    await userEvent.click(within(d).getByRole('button', { name: 'COLECCIONAR' }))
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

  it('"Copiar enlace" copia la URL directa y lo confirma', async () => {
    const writeText = vi.fn().mockResolvedValue()
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    renderApp('/')
    const d = await openCard('VR1149')
    await userEvent.click(within(d).getByRole('button', { name: 'Copiar enlace' }))
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/p/vr1149`)
    expect(await within(d).findByRole('status')).toHaveTextContent('¡Enlace copiado!')
    delete navigator.clipboard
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

  it('las 3 rayitas sobre la foto abren la vista rápida', async () => {
    renderApp('/')
    await userEvent.click(within(card('VR1111')).getByRole('link', { name: /^Ver detalles de/ }))
    const d = await screen.findByRole('dialog')
    expect(d).toHaveAttribute('aria-labelledby', 'quickview-title')
    expect(document.getElementById('quickview-title')).toHaveTextContent(byCode('VR1111').title)
    expect(location()).toBe('/p/vr1111')
  })
})

describe('Complementos y recomendaciones en la ficha', () => {
  it('muestra solo los complementos publicados con stock y los suma sin cerrar el modal', async () => {
    renderApp('/')
    const d = await openCard('VR1149')
    const block = within(d).getByTestId('complements')
    expect(within(block).getByRole('heading', { name: 'Complementa tu colección' })).toBeInTheDocument()
    expect(within(block).getByText(byCode('VR1663').title)).toBeInTheDocument()
    expect(within(block).getByText(byCode('VR1111').title)).toBeInTheDocument()
    expect(within(block).queryByText(byCode('CZ0010').title)).toBeNull()
    await userEvent.click(within(block).getByRole('button', { name: `Agregar ${byCode('VR1663').title} al carrito` }))
    expect(JSON.parse(localStorage.getItem(CART_KEY))).toEqual([{ code: 'VR1663', variant: null, qty: 1 }])
    expect(screen.getByRole('dialog')).toBe(d)
    expect(location()).toBe('/p/vr1149')
  })

  it('sin complementos no hay bloque', async () => {
    renderApp('/')
    const d = await openCard('DB1082')
    expect(within(d).queryByTestId('complements')).toBeNull()
  })

  it('las recomendaciones no repiten complementos y cambian el modal y la URL; cerrar vuelve al catálogo', async () => {
    renderApp('/?cat=dragon-ball')
    let d = await openCard('DB1082')
    const recs = within(within(d).getByTestId('recommendations')).getAllByRole('link')
    expect(recs).toHaveLength(4)
    expect(recs[0]).toHaveAttribute('href', '/p/pv0001') // misma categoría primero
    await userEvent.click(recs[0])
    d = screen.getByRole('dialog')
    expect(document.getElementById('quickview-title')).toHaveTextContent(byCode('PV0001').title)
    expect(location()).toBe('/p/pv0001')
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(location()).toBe('/?cat=dragon-ball')
  })

  it('en /p/:code directo también hay recomendaciones y llevan a la página del otro producto', async () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    renderApp('/p/db1082')
    const recs = within(screen.getByTestId('recommendations')).getAllByRole('link')
    await userEvent.click(recs[0])
    expect(location()).toBe('/p/pv0001')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(byCode('PV0001').title)
    expect(scrollTo).toHaveBeenCalledWith(0, 0) // la página nueva empieza arriba
    scrollTo.mockRestore()
  })
})
