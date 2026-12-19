import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { adminSession, fakeApi, renderAdmin } from './adminHelpers.jsx'

describe('AdminGuard y login', () => {
  it('sin sesión redirige al login guardando a dónde iba', async () => {
    renderAdmin('/admin/productos', { session: adminSession('anon') })
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/admin/login?next=%2Fadmin%2Fproductos'))
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeInTheDocument()
  })

  it('un cliente (no está en admin_users) vuelve al inicio sin perder su sesión de cliente', async () => {
    const session = adminSession('not-admin')
    renderAdmin('/admin/revision', { session })
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/'))
    expect(session.signOut).not.toHaveBeenCalled()
    expect(screen.queryByRole('navigation', { name: 'Panel' })).not.toBeInTheDocument()
  })

  it('un cliente con sesión que entra a /admin/login también vuelve al inicio sin cerrar sesión', async () => {
    const session = adminSession('not-admin')
    renderAdmin('/admin/login?next=%2Fadmin%2Fnuevo', { session })
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/'))
    expect(session.signOut).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Entrar' })).not.toBeInTheDocument()
  })

  it('el admin entra al panel', async () => {
    renderAdmin('/admin')
    expect(await screen.findByRole('navigation', { name: 'Panel' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/admin/pedidos'))
    const links = within(screen.getByRole('navigation', { name: 'Panel' })).getAllByRole('link')
    expect(links.map((l) => l.textContent)).toEqual(['Pedidos', 'Catálogo', 'Clientes y Promos', 'Diseño', 'Envíos y Ajustes'])
  })

  it.each([
    ['revision', 'catalogo/revision'], ['nuevo', 'catalogo/nuevo'], ['productos', 'catalogo/productos'], ['taxonomia', 'catalogo/categorias'],
    ['banners', 'diseno/banners'], ['cortesias', 'promos/cortesias'], ['cupones', 'promos/cupones'],
    ['envios', 'ajustes/envios'], ['configuracion', 'ajustes/tipo-de-cambio'], ['catalogo', 'catalogo/productos'], ['otra-cosa', 'pedidos'],
  ])('la ruta /admin/%s lleva a /admin/%s', async (from, to) => {
    renderAdmin(`/admin/${from}?x=1`)
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe(`/admin/${to}?x=1`))
  })

  it('Revisión rápida muestra cuántos borradores quedan', async () => {
    renderAdmin('/admin/catalogo/productos', { api: fakeApi({ countDrafts: vi.fn(async () => 7) }) })
    expect(await screen.findByTestId('draft-count')).toHaveTextContent('7')
  })

  it('el login envía correo y contraseña', async () => {
    const session = adminSession('anon')
    renderAdmin('/admin/login', { session })
    await userEvent.type(screen.getByLabelText('Correo'), 'dueno@example.com')
    await userEvent.type(screen.getByLabelText('Contraseña'), 'secreta')
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(session.signIn).toHaveBeenCalledWith('dueno@example.com', 'secreta')
  })

  it('ya con sesión de admin, el login lleva a "next"', async () => {
    renderAdmin('/admin/login?next=%2Fadmin%2Fnuevo')
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/admin/catalogo/nuevo'))
  })

  it('el panel no se indexa', () => {
    renderAdmin('/admin/revision')
    expect(document.head.querySelector('meta[name="robots"]')?.content).toMatch(/noindex/)
  })
})
