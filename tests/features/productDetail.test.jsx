import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from './helpers.jsx'
import { CART_KEY } from '../../src/features/cart/cartStore.js'
import { FIT_SCREEN } from '../../src/features/product/Gallery.jsx'
import { PAGE_GRID, splitExtras } from '../../src/features/product/ProductDetail.jsx'

beforeEach(() => localStorage.clear())

describe('Detalle de producto', () => {
  it('/p/db1082 muestra DB1082 (código sin distinguir mayúsculas)', () => {
    renderApp('/p/db1082')
    expect(screen.getByRole('heading', { level: 1, name: 'Dragon Ball Z 3 álbum' })).toBeInTheDocument()
    expect(screen.getByTestId('product-code').parentElement).toHaveTextContent('Código DB1082')
    expect(document.title).toMatch(/DB1082/)
  })

  it('código inexistente → mensaje y enlace al catálogo', () => {
    renderApp('/p/nope123')
    expect(screen.getByText('No encontramos este producto')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver el catálogo' })).toHaveAttribute('href', '/#catalogo')
  })

  it('con versiones obliga a elegir una y el precio cambia', async () => {
    renderApp('/p/tmp-3f9a1c2b')
    const bar = screen.getByTestId('buy-bar')
    const add = within(bar).getByRole('button', { name: 'Elige una versión' })
    expect(add).toBeDisabled()
    await userEvent.click(screen.getByRole('radio', { name: /Tapa dura/ }))
    expect(within(screen.getByRole('article')).getByText('S/ 90.00', { selector: 'span.text-3xl' })).toBeInTheDocument()
    await userEvent.click(within(bar).getByRole('button', { name: 'COLECCIONAR' }))
    expect(JSON.parse(localStorage.getItem(CART_KEY))).toEqual([{ code: 'TMP-3f9a1c2b', variant: 'Tapa dura', qty: 1 }])
    expect(within(bar).getByRole('button', { name: '✓ Ver mis colecciones' })).toBeInTheDocument()
    expect(within(bar).getByRole('group', { name: /en tus colecciones/ })).toHaveTextContent('1')
  })

  it('"COLECCIONAR" agrega {code, variant: null}, se vuelve contador y no hay WhatsApp en la ficha', async () => {
    renderApp('/p/vr1111')
    const bar = screen.getByTestId('buy-bar')
    expect(within(bar).queryByRole('link')).toBeNull()
    expect(screen.getByRole('main').querySelector('a[href*="wa.me"]')).toBeNull()
    await userEvent.click(within(bar).getByRole('button', { name: 'COLECCIONAR' }))
    expect(JSON.parse(localStorage.getItem(CART_KEY))).toEqual([{ code: 'VR1111', variant: null, qty: 1 }])
    expect(screen.getByTestId('cart-count')).toHaveTextContent('1')
    await userEvent.click(within(bar).getByRole('button', { name: 'Agregar uno' }))
    expect(screen.getByTestId('cart-count')).toHaveTextContent('2')
    await userEvent.click(within(bar).getByRole('button', { name: 'Quitar uno' }))
    await userEvent.click(within(bar).getByRole('button', { name: 'Quitar uno' }))
    expect(within(bar).getByRole('button', { name: 'COLECCIONAR' })).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem(CART_KEY))).toEqual([])
  })

  it('la lupa de la galería abre el visor ampliado en la foto actual', async () => {
    renderApp('/p/vr1149')
    await userEvent.click(screen.getByRole('button', { name: 'Foto siguiente' }))
    await userEvent.click(screen.getByTestId('gallery-zoom'))
    const viewer = screen.getByRole('dialog', { name: /Imagen ampliada de/ })
    expect(within(viewer).getByTestId('viewer-counter')).toHaveTextContent('2/2')
    await userEvent.click(within(viewer).getByRole('button', { name: 'Cerrar imagen ampliada' }))
    expect(screen.queryByTestId('image-viewer')).toBeNull()
  })

  it('la galería navega con botones accesibles', async () => {
    renderApp('/p/vr1149')
    expect(screen.getByAltText(/foto 1 de 2/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Foto siguiente' }))
    expect(screen.getByAltText(/foto 2 de 2/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Foto anterior' }))
    expect(screen.getByAltText(/foto 1 de 2/)).toBeInTheDocument()
  })

  it('extras aparecen en "Incluye"', () => {
    renderApp('/p/pv0001')
    const section = screen.getByRole('region', { name: 'INCLUYE' })
    expect(within(section).getByText('305 stickers (36 especiales)')).toBeInTheDocument()
    expect(within(section).getByText('Caja para figuritas')).toBeInTheDocument()
  })

  it('preventa sin precio: "Precio por confirmar" deshabilitado, sin WhatsApp', () => {
    renderApp('/p/pv0001')
    const bar = screen.getByTestId('buy-bar')
    expect(within(bar).getByRole('button', { name: 'Precio por confirmar' })).toBeDisabled()
    expect(within(bar).queryByRole('link')).toBeNull()
  })

  it('en escritorio la foto tiene tope (700 px de ancho y el alto de la ventana) y la ficha va centrada; en móvil, a todo el ancho', () => {
    renderApp('/p/db1082')
    const page = screen.getByRole('article')
    expect(page).toHaveClass('mx-auto', 'w-full', 'lg:max-w-[1600px]')
    const grid = page.querySelector(':scope > .grid')
    expect(grid).toHaveClass(...PAGE_GRID.split(' '))
    expect(PAGE_GRID).toContain('lg:grid-cols-[min(53%,700px)_minmax(0,1fr)]')
    expect(PAGE_GRID).not.toMatch(/(^| )(sm:|md:)?grid-cols-/)
    expect(grid.firstChild).toHaveClass('min-w-0')
    expect(grid.querySelector('img.object-contain')).toHaveClass('aspect-square', 'w-full', FIT_SCREEN)
  })

  it('splitExtras separa por · + y comas fuera de paréntesis', () => {
    expect(splitExtras('álbum sellado + caja (dorada, grande), póster')).toEqual(['Álbum sellado', 'Caja (dorada, grande)', 'Póster'])
  })
})
