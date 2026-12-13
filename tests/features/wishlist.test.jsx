import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from './helpers.jsx'
import { byCode } from '../fixtures/products.js'
import { staticCustomer } from '../../src/lib/customer.jsx'
import { GUEST_WISHLIST_KEY, createWishlistApi } from '../../src/lib/wishlist.jsx'
import { CART_KEY } from '../../src/features/cart/cartStore.js'

const id = (code) => byCode(code).id
const guestIds = () => JSON.parse(localStorage.getItem(GUEST_WISHLIST_KEY) ?? 'null')
const signedIn = () => staticCustomer({ status: 'signed-in', user: { id: 'u1', email: 'ana@example.com' }, profile: null })

/** API de favoritos en memoria (como public.wishlist_items de una cuenta). */
function fakeApi(initial = []) {
  const rows = [...initial]
  return {
    rows,
    list: vi.fn(async () => [...rows]),
    add: vi.fn(async (_u, pid) => { if (!rows.includes(pid)) rows.unshift(pid) }),
    merge: vi.fn(async (_u, pids) => { for (const pid of pids) if (!rows.includes(pid)) rows.unshift(pid) }),
    remove: vi.fn(async (_u, pid) => { const i = rows.indexOf(pid); if (i >= 0) rows.splice(i, 1) }),
  }
}

beforeEach(() => localStorage.clear())

describe('Estrella de favoritos', () => {
  it('en la tarjeta alterna el favorito sin abrir la ficha y lo guarda como invitado', async () => {
    renderApp('/')
    const card = screen.getByTestId('card-VR1111')
    const star = within(card).getByRole('button', { name: /^Agregar .* a favoritos$/ })
    expect(star).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(star)
    expect(star).toHaveAttribute('aria-pressed', 'true')
    expect(star).toHaveAccessibleName(/^Quitar .* de favoritos$/)
    expect(screen.getByTestId('location').textContent).toBe('/')
    expect(guestIds()).toEqual([id('VR1111')])
    await userEvent.click(star)
    expect(star).toHaveAttribute('aria-pressed', 'false')
    expect(guestIds()).toEqual([])
  })

  it('también está en la consola "Nuevos ingresos" y en la ficha', async () => {
    renderApp('/p/vr1111')
    const fav = await screen.findByTestId('fav-VR1111')
    expect(fav).toHaveTextContent('Guardar en favoritos')
    await userEvent.click(fav)
    expect(fav).toHaveTextContent('En favoritos')
    expect(guestIds()).toEqual([id('VR1111')])
  })

  it('la consola lleva su propia estrella', () => {
    renderApp('/')
    expect(within(screen.getByTestId('hero')).getByRole('button', { name: /a favoritos$/ })).toBeInTheDocument()
  })
})

describe('Favoritos de invitado (localStorage)', () => {
  it('persisten al recargar y el header muestra el contador', async () => {
    localStorage.setItem(GUEST_WISHLIST_KEY, JSON.stringify([id('VR1111'), id('VR1663')]))
    const { unmount } = renderApp('/')
    expect(screen.getByTestId('favorites-link')).toHaveAccessibleName('Revisar favoritos, 2 productos')
    expect(screen.getByTestId('favorites-link')).toHaveAttribute('href', '/favoritos')
    expect(screen.getByTestId('favorites-count')).toHaveTextContent('2')
    unmount() // "F5"
    renderApp('/favoritos')
    const list = await screen.findByRole('list', { name: 'Colecciones favoritas' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getByTestId('fav-guest-note')).toBeInTheDocument()
  })

  it('sin favoritos muestra la carita y el enlace al catálogo; /cuenta tiene el acceso rápido', async () => {
    const { unmount } = renderApp('/favoritos')
    expect(await screen.findByTestId('fav-empty')).toHaveTextContent('Aún no tienes favoritos')
    unmount()
    renderApp('/cuenta')
    expect(await screen.findByTestId('account-favorites')).toHaveAttribute('href', '/favoritos')
  })
})

describe('Favoritos con cuenta (wishlist_items)', () => {
  it('al iniciar sesión fusiona los de invitado en la cuenta y limpia solo el caché de invitado', async () => {
    localStorage.setItem(GUEST_WISHLIST_KEY, JSON.stringify([id('VR1111'), id('VR1663')]))
    const api = fakeApi([id('VR1663'), id('DB1082')])
    renderApp('/favoritos', { customer: signedIn(), wishlist: api })
    await waitFor(() => expect(api.merge).toHaveBeenCalledWith('u1', [id('VR1111'), id('VR1663')]))
    await waitFor(() => expect(guestIds()).toBeNull())
    const list = await screen.findByRole('list', { name: 'Colecciones favoritas' })
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(3))
    expect(api.rows).toEqual([id('VR1111'), id('VR1663'), id('DB1082')])
    expect(screen.queryByTestId('fav-guest-note')).toBeNull()
  })

  it('si la fusión falla, los de invitado no se pierden', async () => {
    localStorage.setItem(GUEST_WISHLIST_KEY, JSON.stringify([id('VR1111')]))
    const api = { ...fakeApi(), merge: vi.fn(async () => { throw new Error('sin red') }) }
    renderApp('/', { customer: signedIn(), wishlist: api })
    await waitFor(() => expect(api.merge).toHaveBeenCalled())
    expect(guestIds()).toEqual([id('VR1111')])
    await waitFor(() => expect(screen.getByTestId('favorites-link')).toHaveAccessibleName('Revisar favoritos, 1 producto'))
  })

  it('la estrella escribe en la cuenta; cerrar sesión no borra la lista guardada', async () => {
    const api = fakeApi()
    const { unmount } = renderApp('/', { customer: signedIn(), wishlist: api })
    await waitFor(() => expect(api.list).toHaveBeenCalled())
    const star = within(screen.getByTestId('card-VR1111')).getByRole('button', { name: /a favoritos$/ })
    await userEvent.click(star)
    expect(api.add).toHaveBeenCalledWith('u1', id('VR1111'))
    expect(guestIds()).toBeNull() // con cuenta no se escribe en el navegador
    unmount()
    renderApp('/', { customer: staticCustomer(), wishlist: api }) // sesión cerrada
    expect(api.remove).not.toHaveBeenCalled()
    expect(api.rows).toEqual([id('VR1111')])
    expect(screen.getByTestId('favorites-link')).toHaveAccessibleName('Revisar favoritos, 0 productos')
  })

  it('si guardar en la cuenta falla, la estrella vuelve a su estado', async () => {
    const api = { ...fakeApi(), add: vi.fn(async () => { throw new Error('rls') }) }
    renderApp('/', { customer: signedIn(), wishlist: api })
    await waitFor(() => expect(api.list).toHaveBeenCalled())
    const star = within(screen.getByTestId('card-VR1111')).getByRole('button', { name: /a favoritos$/ })
    await userEvent.click(star)
    await waitFor(() => expect(star).toHaveAttribute('aria-pressed', 'false'))
  })
})

describe('Revisar favoritos → Mis colecciones', () => {
  const VARIANT = 'TMP-3f9a1c2b'
  const seed = (...codes) => localStorage.setItem(GUEST_WISHLIST_KEY, JSON.stringify(codes.map(id)))
  const cartCodes = () => (JSON.parse(localStorage.getItem(CART_KEY) ?? '[]')).map((l) => [l.code, l.variant, l.qty])

  it('agrega solo los seleccionados y los favoritos se quedan', async () => {
    seed('VR1111', 'VR1663', 'DB1082')
    renderApp('/favoritos')
    await screen.findByRole('list', { name: 'Colecciones favoritas' })
    await userEvent.click(within(screen.getByTestId('fav-row-VR1111')).getByRole('checkbox'))
    await userEvent.click(within(screen.getByTestId('fav-row-VR1663')).getByRole('checkbox'))
    const bulk = screen.getByRole('button', { name: 'Agregar seleccionados a Mis colecciones (2)' })
    await userEvent.click(bulk)
    expect(screen.getByTestId('fav-result')).toHaveTextContent('Agregamos 2 productos a Mis colecciones.')
    expect(cartCodes()).toEqual([['VR1111', null, 1], ['VR1663', null, 1]])
    expect(screen.getByTestId('cart-count')).toHaveTextContent('2')
    expect(within(screen.getByRole('list', { name: 'Colecciones favoritas' })).getAllByRole('listitem')).toHaveLength(3)
    expect(guestIds()).toHaveLength(3)
  })

  it('COLECCIONAR por fila y contador; un agotado no se puede seleccionar', async () => {
    seed('VR1111', 'CZ0010')
    renderApp('/favoritos')
    const sold = await screen.findByTestId('fav-row-CZ0010')
    expect(within(sold).getByRole('checkbox')).toBeDisabled()
    expect(within(sold).getByText('Agotado')).toBeInTheDocument()
    const row = screen.getByTestId('fav-row-VR1111')
    await userEvent.click(within(row).getByRole('button', { name: 'COLECCIONAR' }))
    expect(within(row).getByRole('group', { name: /en tus colecciones/ })).toHaveTextContent('1')
  })

  it('con versiones obliga a elegir una antes de agregar', async () => {
    seed(VARIANT)
    renderApp('/favoritos')
    const row = await screen.findByTestId(`fav-row-${VARIANT}`)
    const check = within(row).getByRole('checkbox')
    expect(check).toBeDisabled()
    expect(within(row).getByRole('button', { name: 'COLECCIONAR' })).toBeDisabled()
    await userEvent.selectOptions(within(row).getByRole('combobox', { name: /^Versión de / }), 'Tapa dura')
    expect(check).toBeEnabled()
    await userEvent.click(check)
    await userEvent.click(screen.getByRole('button', { name: 'Agregar seleccionados a Mis colecciones (1)' }))
    expect(cartCodes()).toEqual([[VARIANT, 'Tapa dura', 1]])
  })
})

describe('createWishlistApi', () => {
  it('fusiona con upsert sin duplicar (on conflict do nothing) y borra solo la fila propia', async () => {
    const calls = []
    const q = new Proxy({}, {
      get: (_t, prop) => (prop === 'then'
        ? (res) => res({ data: [{ product_id: 'p2' }, { product_id: 'p1' }], error: null })
        : (...args) => { calls.push([prop, ...args]); return q }),
    })
    const api = createWishlistApi({ from: (t) => { calls.push(['from', t]); return q } })
    await api.merge('u1', ['p1', 'p1', 'p2'])
    expect(calls).toContainEqual(['from', 'wishlist_items'])
    expect(calls).toContainEqual(['upsert', [{ user_id: 'u1', product_id: 'p1' }, { user_id: 'u1', product_id: 'p2' }], { onConflict: 'user_id,product_id', ignoreDuplicates: true }])
    expect(await api.list('u1')).toEqual(['p2', 'p1'])
    calls.length = 0
    await api.remove('u1', 'p1')
    expect(calls).toEqual([['from', 'wishlist_items'], ['delete'], ['eq', 'user_id', 'u1'], ['eq', 'product_id', 'p1']])
  })
})
