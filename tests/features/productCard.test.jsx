import userEvent from '@testing-library/user-event'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { CartProvider } from '../../src/features/cart/cartStore.js'
import ProductCard from '../../src/features/catalog/ProductCard.jsx'
import { byCode } from '../fixtures/products.js'

function renderCard(product) {
  render(
    <MemoryRouter>
      <CartProvider products={[product]}>
        <ProductCard product={product} />
      </CartProvider>
    </MemoryRouter>,
  )
  return screen.getByTestId(`card-${product.code}`)
}

beforeEach(() => localStorage.clear())

describe('ProductCard', () => {
  it('Original / Réplica', () => {
    expect(within(renderCard(byCode('DB1082'))).getByText('Original')).toBeInTheDocument()
  })
  it('Réplica', () => {
    expect(within(renderCard(byCode('VR1111'))).getByText('Réplica')).toBeInTheDocument()
  })

  it('descuento: precio final, precio original tachado y -35%', () => {
    const card = renderCard(byCode('VR1149'))
    expect(within(card).getByText('S/ 162.50')).toBeInTheDocument()
    const old = within(card).getByText('S/ 250.00')
    expect(old.tagName).toBe('S')
    expect(within(card).getByText('-35%')).toBeInTheDocument()
  })

  it('stock 5 → "Quedan 5"', () => {
    expect(within(renderCard(byCode('VR1111'))).getByText('Quedan 5')).toBeInTheDocument()
  })
  it('stock 3 → "Últimas unidades"', () => {
    const card = renderCard({ ...byCode('VR1111'), stock: 3 })
    expect(within(card).getByText('Últimas unidades')).toBeInTheDocument()
  })
  it('stock 1 → sin aviso de stock', () => {
    const card = renderCard(byCode('DB1082'))
    expect(within(card).queryByText(/Quedan|Últimas unidades/)).toBeNull()
  })

  it('sin WhatsApp en la tarjeta: solo "Agregar al carrito" y "Ver detalles"', () => {
    const card = renderCard(byCode('VR1111'))
    expect(within(card).queryByRole('link', { name: /WhatsApp/ })).toBeNull()
    expect(card.querySelector('a[href*="wa.me"]')).toBeNull()
    const add = within(card).getByRole('button', { name: 'Agregar al carrito' })
    expect(add).toHaveClass('vv-btn-primary')
    const details = within(card).getByRole('link', { name: 'Ver detalles' })
    expect(details).toHaveClass('vv-btn-ghost')
    expect(details).toHaveAttribute('href', '/p/vr1111')
  })

  it('agregar cambia a "✓ En el carrito"', async () => {
    const card = renderCard(byCode('VR1111'))
    await userEvent.click(within(card).getByRole('button', { name: 'Agregar al carrito' }))
    expect(within(card).getByRole('button', { name: '✓ En el carrito' })).toBeInTheDocument()
  })

  it('preventa sin precio → "Precio a consultar" y botón deshabilitado "Próximamente"', () => {
    const card = renderCard(byCode('PV0001'))
    expect(within(card).getByText('Precio a consultar')).toBeInTheDocument()
    expect(within(card).getByRole('button', { name: 'Próximamente' })).toBeDisabled()
    expect(within(card).queryByRole('button', { name: 'Agregar al carrito' })).toBeNull()
    expect(within(card).getByRole('link', { name: 'Ver detalles' })).toBeInTheDocument()
  })

  it('preventa con precio → badge "Preventa" y se puede agregar al carrito', () => {
    const card = renderCard(byCode('PV0002'))
    expect(within(card).getByText('Preventa')).toBeInTheDocument()
    expect(within(card).getByRole('button', { name: 'Agregar al carrito' })).toBeEnabled()
  })

  it('vendido → "Vendido" y botón deshabilitado "Agotado"', () => {
    const card = renderCard(byCode('CZ0010'))
    expect(within(card).getByText('Vendido')).toBeInTheDocument()
    expect(within(card).getByRole('button', { name: 'Agotado' })).toBeDisabled()
    expect(within(card).queryByRole('button', { name: 'Agregar al carrito' })).toBeNull()
  })

  it('con versiones manda a elegir versión en el detalle', () => {
    const card = renderCard(byCode('TMP-3f9a1c2b'))
    expect(within(card).getByRole('link', { name: 'Elegir versión' })).toHaveAttribute('href', '/p/tmp-3f9a1c2b')
    expect(within(card).getByText('desde')).toBeInTheDocument()
  })

  it('imagen: thumb, lazy y con width/height', () => {
    const p = byCode('DB1082')
    const img = renderCard(p).querySelector('img')
    expect(img).toHaveAttribute('src', p.images[0].thumb)
    expect(img).toHaveAttribute('loading', 'lazy')
    expect(img).toHaveAttribute('width')
    expect(img).toHaveAttribute('height')
  })

  it('muestra editorial y año como stickers', () => {
    const card = renderCard(byCode('DB1082'))
    expect(within(card).getByText('Navarrete')).toBeInTheDocument()
    expect(within(card).getByText('1999')).toBeInTheDocument()
  })

  it('oferta: misma estructura que las demás, avisos encima de la foto y texto corto en el botón', () => {
    const offer = renderCard(byCode('VR1149'))
    const box = offer.querySelector('img, [class*="aspect-square"]').closest('.aspect-square')
    expect(box).toHaveClass('aspect-square', 'w-full', 'overflow-hidden')
    expect(within(box).getByText('-35%')).toBeInTheDocument()
    expect(within(box).getByText('OFERTA')).toBeInTheDocument()
    expect(within(offer).getByText('S/ 250.00').tagName).toBe('S')
    expect(within(offer).getByRole('button', { name: 'Agregar al carrito' })).toBeInTheDocument()
    expect(offer).toHaveClass('flex', 'flex-col', 'h-full')
    expect(offer.className).not.toMatch(/col-span|grid/)
  })

  it('sin descuento no muestra OFERTA', () => {
    expect(within(renderCard(byCode('VR1111'))).queryByText('OFERTA')).toBeNull()
  })
})

describe('ProductGrid', () => {
  it('todas las tarjetas ocupan 1 columna, con o sin descuento', async () => {
    const { default: ProductGrid } = await import('../../src/features/catalog/ProductGrid.jsx')
    const products = [byCode('VR1149'), byCode('VR1111'), byCode('DB1082')]
    const { container } = render(
      <MemoryRouter>
        <CartProvider products={products}>
          <ProductGrid products={products} />
        </CartProvider>
      </MemoryRouter>,
    )
    const items = container.querySelectorAll('li.vv-lift-zone')
    expect(items).toHaveLength(3)
    for (const li of items) expect(li.className).not.toMatch(/col-span/)
  })
})
