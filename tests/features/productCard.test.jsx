import { readFileSync } from 'node:fs'
import userEvent from '@testing-library/user-event'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { CART_KEY, CartProvider } from '../../src/features/cart/cartStore.js'
import ProductCard from '../../src/features/catalog/ProductCard.jsx'
import { WishlistProvider } from '../../src/lib/wishlist.jsx'
import { BADGE_VARIANTS } from '../../src/shared/priceBadge.js'
import { byCode } from '../fixtures/products.js'

function renderCard(product) {
  render(
    <MemoryRouter>
      <WishlistProvider api={null}>
      <CartProvider products={[product]}>
        <ProductCard product={product} />
      </CartProvider>
      </WishlistProvider>
    </MemoryRouter>,
  )
  return screen.getByTestId(`card-${product.code}`)
}

beforeEach(() => localStorage.clear())

describe('ProductCard', () => {
  it('tarjeta compacta: sin etiquetas largas (licencia, estado, editorial, año) dentro de la tarjeta', () => {
    const card = renderCard(byCode('DB1082'))
    expect(within(card).queryByRole('list', { name: 'Características' })).toBeNull()
    for (const text of ['Original', 'Sellado', 'Navarrete', '1999']) expect(within(card).queryByText(text)).toBeNull()
  })

  it('descuento: precio final, precio original tachado y -35%', () => {
    const card = renderCard(byCode('VR1149'))
    expect(within(card).getByText('S/ 162.50')).toBeInTheDocument()
    const old = within(card).getByText('S/ 250.00')
    expect(old.tagName).toBe('S')
    expect(within(card).getByText('-35%')).toBeInTheDocument()
  })

  it('preventa: "PREVENTA · Llega …" en una insignia; sin fecha, solo "PREVENTA"', () => {
    const card = renderCard({ ...byCode('PV0002'), preorder_eta: '12 de diciembre' })
    const eta = within(card).getByTestId('price-badge')
    expect(eta).toHaveTextContent('PREVENTA · Llega 12 de diciembre')
    expect(eta).toHaveClass('vv-tag-amber_red')
    expect(within(renderCard({ ...byCode('PV0001'), preorder_eta: null })).getByTestId('price-badge')).toHaveTextContent(/^PREVENTA$/)
  })

  it.each([
    [{}, ['Quedan 5']],
    [{ badge_mode: 'custom', badge_label: 'Último lote' }, ['Último lote']],
    [{ custom_badges: [{ text_es: 'NUEVO', variant: 'mint_green' }, { text_es: 'Sellado', variant: 'navy_solid' }] }, ['Quedan 5', 'NUEVO', 'Sellado']],
    [{ show_auto_badge: false, custom_badges: [{ text_es: 'OFERTA', variant: 'coral_red' }] }, ['OFERTA']],
    [{ show_auto_badge: false }, []],
  ])('etiquetas bajo el precio %o', (extra, texts) => {
    const card = renderCard({ ...byCode('VR1111'), ...extra })
    expect(within(card).queryAllByTestId('price-badge').map((b) => b.textContent)).toEqual(texts)
    // sin etiquetas no queda una fila vacía
    if (!texts.length) expect(within(card).queryByTestId('badge-row')).toBeNull()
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

  it('sin WhatsApp ni botón de texto "Ver detalles": COLECCIONAR + lupa y 3 rayitas sobre la foto', () => {
    const card = renderCard(byCode('VR1111'))
    expect(within(card).queryByRole('link', { name: /WhatsApp/ })).toBeNull()
    expect(card.querySelector('a[href*="wa.me"]')).toBeNull()
    expect(within(card).getByRole('button', { name: 'COLECCIONAR' })).toHaveClass('vv-btn-primary')
    expect(within(card).queryByRole('link', { name: 'Ver detalles' })).toBeNull()
    const actions = within(card.querySelector('.aspect-square')).getByTestId('photo-actions')
    const zoom = within(actions).getByRole('button', { name: /^Ampliar imagen de/ })
    const menu = within(actions).getByRole('link', { name: /^Ver detalles de/ })
    expect(menu).toHaveAttribute('href', '/p/vr1111')
    expect(zoom.querySelector('svg')).not.toBeNull()
    expect(menu.querySelector('svg')).not.toBeNull()
    expect(zoom).toHaveTextContent('')
  })

  it('preventa sin precio → "Precio a consultar" y botón deshabilitado "Próximamente"', () => {
    const card = renderCard(byCode('PV0001'))
    expect(within(card).getByText('Precio a consultar')).toBeInTheDocument()
    expect(within(card).getByRole('button', { name: 'Próximamente' })).toBeDisabled()
    expect(within(card).queryByRole('button', { name: 'COLECCIONAR' })).toBeNull()
    expect(within(card).getByRole('link', { name: /^Ver detalles de/ })).toBeInTheDocument()
  })

  it('preventa con precio → badge "Preventa" y se puede agregar al carrito', () => {
    const card = renderCard(byCode('PV0002'))
    expect(within(card).getByText('Preventa')).toBeInTheDocument()
    expect(within(card).getByRole('button', { name: 'COLECCIONAR' })).toBeEnabled()
  })

  it('vendido → "Vendido" y botón deshabilitado "Agotado"', () => {
    const card = renderCard(byCode('CZ0010'))
    expect(within(card).getByText('Vendido')).toBeInTheDocument()
    expect(within(card).getByRole('button', { name: 'Agotado' })).toBeDisabled()
    expect(within(card).queryByRole('button', { name: 'COLECCIONAR' })).toBeNull()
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

  it('oferta: misma estructura que las demás, avisos encima de la foto y texto corto en el botón', () => {
    const offer = renderCard(byCode('VR1149'))
    const box = offer.querySelector('img, [class*="aspect-square"]').closest('.aspect-square')
    expect(box).toHaveClass('aspect-square', 'w-full', 'overflow-hidden')
    expect(within(box).getByText('-35%')).toBeInTheDocument()
    expect(within(box).getByText('OFERTA')).toBeInTheDocument()
    expect(within(offer).getByText('S/ 250.00').tagName).toBe('S')
    expect(within(offer).getByRole('button', { name: 'COLECCIONAR' })).toBeInTheDocument()
    expect(offer).toHaveClass('flex', 'flex-col', 'h-full')
    expect(offer.className).not.toMatch(/col-span|grid/)
  })

  it('sin descuento no muestra OFERTA', () => {
    expect(within(renderCard(byCode('VR1111'))).queryByText('OFERTA')).toBeNull()
  })
})

describe('COLECCIONAR con contador inline', () => {
  const qty = (card) => within(card).getByRole('group', { name: /en tus colecciones/ })

  it('al coleccionar aparece − 1 +; suma hasta el stock y al bajar a 0 vuelve COLECCIONAR', async () => {
    const card = renderCard({ ...byCode('VR1111'), stock: 3 })
    await userEvent.click(within(card).getByRole('button', { name: 'COLECCIONAR' }))
    expect(within(card).queryByRole('button', { name: 'COLECCIONAR' })).toBeNull()
    expect(qty(card)).toHaveTextContent('1')
    const plus = within(card).getByRole('button', { name: 'Agregar uno' })
    await userEvent.click(plus)
    await userEvent.click(plus)
    expect(qty(card)).toHaveTextContent('3')
    expect(plus).toBeDisabled()
    expect(JSON.parse(localStorage.getItem(CART_KEY))).toEqual([{ code: 'VR1111', variant: null, qty: 3 }])
    for (let i = 0; i < 3; i++) await userEvent.click(within(card).getByRole('button', { name: 'Quitar uno' }))
    expect(within(card).getByRole('button', { name: 'COLECCIONAR' })).toBeInTheDocument()
    expect(within(card).queryByRole('group', { name: /en tus colecciones/ })).toBeNull()
    expect(JSON.parse(localStorage.getItem(CART_KEY))).toEqual([])
  })

  it('con stock 1 el + queda deshabilitado desde el inicio', async () => {
    const card = renderCard(byCode('DB1082'))
    await userEvent.click(within(card).getByRole('button', { name: 'COLECCIONAR' }))
    expect(within(card).getByRole('button', { name: 'Agregar uno' })).toBeDisabled()
    expect(within(card).getByRole('button', { name: 'Quitar uno' })).toBeEnabled()
  })

  it('si ya estaba en la lista (localStorage) la tarjeta arranca con el contador', () => {
    localStorage.setItem(CART_KEY, JSON.stringify([{ code: 'VR1111', variant: null, qty: 2 }]))
    const card = renderCard(byCode('VR1111'))
    expect(qty(card)).toHaveTextContent('2')
  })
})

describe('Lupa de la tarjeta', () => {
  it('abre el visor ampliado en la foto que se está viendo, sin abrir la ficha', async () => {
    const p = byCode('VR1149')
    const card = renderCard(p)
    await userEvent.click(within(card).getByRole('button', { name: 'Foto siguiente' }))
    await userEvent.click(within(card).getByRole('button', { name: /^Ampliar imagen de/ }))
    const viewer = screen.getByRole('dialog', { name: /Imagen ampliada de/ })
    expect(within(viewer).getByTestId('viewer-counter')).toHaveTextContent('2/2')
    expect(within(viewer).getByRole('img', { name: /foto 2 de 2/ })).toHaveAttribute('src', p.images[1].full)
  })
})

describe('Botones sobre la foto: solo al pasar el cursor', () => {
  const css = readFileSync('src/index.css', 'utf8')

  it('estrella, lupa y 3 rayitas llevan .vv-reveal dentro de la zona de la tarjeta', () => {
    const card = renderCard({ ...byCode('VR1111'), id: 'p-1' })
    expect(card).toHaveClass('vv-reveal-zone')
    expect(within(card).getByTestId('photo-actions')).toHaveClass('vv-reveal')
    expect(within(card).getByTestId('fav-VR1111')).toHaveClass('vv-reveal', 'vv-fav')
  })

  it('al marcar favorito la estrella queda en data-on="true" (siempre visible) y la lupa no', async () => {
    const card = renderCard({ ...byCode('VR1111'), id: 'p-1' })
    const star = within(card).getByTestId('fav-VR1111')
    expect(star).toHaveAttribute('data-on', 'false')
    await userEvent.click(star)
    expect(star).toHaveAttribute('data-on', 'true')
    expect(within(card).getByTestId('photo-actions')).not.toHaveAttribute('data-on')
  })

  it('CSS: se ocultan solo con (hover: hover); cursor, Tab y favorito los muestran (un clic no los deja pegados)', () => {
    const start = css.indexOf('.vv-reveal { opacity: 0')
    expect(css.split('.vv-reveal { opacity: 0')).toHaveLength(2)
    expect(css.slice(0, start).trimEnd().endsWith('@media (hover: hover) {')).toBe(true)
    const block = css.slice(start, css.indexOf('.vv-btn:disabled', start))
    for (const rule of ['.vv-lift-zone:hover .vv-reveal', '.vv-reveal-zone:hover .vv-reveal', '.vv-reveal-zone:has(:focus-visible) .vv-reveal', ".vv-reveal.vv-fav[data-on='true']"]) {
      expect(block).toContain(rule)
    }
    // :focus-within solo como respaldo para navegadores sin :has()
    expect(block.split(':focus-within')).toHaveLength(2)
    expect(block).toMatch(/@supports not selector\(:has\(\*\)\) \{\s*\.vv-reveal-zone:focus-within/)
  })
})

it('cada color de etiqueta tiene su clase escrita completa (si no, Tailwind la quita del CSS)', () => {
  const jsx = readFileSync('src/features/catalog/Badges.jsx', 'utf8')
  const css = readFileSync('src/index.css', 'utf8')
  for (const v of BADGE_VARIANTS) {
    expect(jsx).toContain(`'vv-tag-${v}'`)
    expect(css).toContain(`.vv-tag-${v} {`)
  }
})

describe('Alto de la tarjeta', () => {
  it('nombre, precio y etiquetas sin alturas reservadas; el espacio sobrante queda sobre el botón', () => {
    for (const code of ['DB1082', 'VR1149', 'VR1111', 'PV0001', 'PV0002', 'CZ0010', 'TMP-3f9a1c2b']) {
      const body = within(renderCard(byCode(code))).getByRole('heading', { level: 3 }).parentElement
      expect(body.innerHTML).not.toMatch(/min-h-\[|[" ]h-\[/)
      const auto = [...body.children].filter((el) => el.classList.contains('mt-auto'))
      expect(auto).toEqual([body.lastElementChild])
    }
  })
})

describe('ProductGrid', () => {
  it('todas las tarjetas ocupan 1 columna, con o sin descuento', async () => {
    const { default: ProductGrid } = await import('../../src/features/catalog/ProductGrid.jsx')
    const products = [byCode('VR1149'), byCode('VR1111'), byCode('DB1082')]
    const { container } = render(
      <MemoryRouter>
        <WishlistProvider api={null}>
        <CartProvider products={products}>
          <ProductGrid products={products} />
        </CartProvider>
      </WishlistProvider>
      </MemoryRouter>,
    )
    const items = container.querySelectorAll('li.vv-lift-zone')
    expect(items).toHaveLength(3)
    for (const li of items) expect(li.className).not.toMatch(/col-span/)
  })
})
