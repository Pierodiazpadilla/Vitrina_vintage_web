import { existsSync, readFileSync } from 'node:fs'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { render } from '@testing-library/react'
import AdminRoot from '../../src/features/admin/AdminRoot.jsx'
import { AdminApiContext } from '../../src/features/admin/adminApi.js'
import { ADMIN_ICON } from '../../src/features/admin/AdminLogo.jsx'
import { adminSession, fakeApi, renderAdmin } from './adminHelpers.jsx'

// El <link> real de la tienda, tal como está en index.html
const html = readFileSync('index.html', 'utf8')
const storeIcon = html.match(/<link rel="icon"[^>]*>/)[0]
const STORE_TITLE = 'Álbumes de figuritas, cards y tazos en Perú | Vitrina Vintage'
const icons = () => [...document.head.querySelectorAll('link[rel="icon"]')]

beforeEach(() => {
  document.head.insertAdjacentHTML('beforeend', storeIcon)
  document.title = STORE_TITLE
})
afterEach(() => icons().forEach((el) => el.remove()))

describe('marca del panel /admin', () => {
  it('al entrar cambia favicon y título, se mantiene entre subrutas y al salir vuelven los de la tienda', async () => {
    const before = icons()[0].outerHTML
    render(
      <MemoryRouter initialEntries={['/']}>
        <AdminApiContext.Provider value={fakeApi()}>
          <Link to="/">tienda</Link><Link to="/admin/pedidos">panel</Link><Link to="/admin/ajustes/tipo-de-cambio">ajustes</Link>
          <Routes>
            <Route path="/" element={<p>portada</p>} />
            <Route path="/admin/*" element={<AdminRoot session={adminSession()} />} />
          </Routes>
        </AdminApiContext.Provider>
      </MemoryRouter>,
    )
    for (const to of ['panel', 'ajustes']) {
      await userEvent.click(screen.getByRole('link', { name: to }))
      expect(document.title).toBe('Admin · Vitrina Vintage')
      expect(icons()).toHaveLength(1)
      expect(icons()[0]).toHaveAttribute('href', ADMIN_ICON)
      expect(icons()[0]).toHaveAttribute('type', 'image/svg+xml')
    }
    await userEvent.click(screen.getByRole('link', { name: 'tienda' }))
    expect(document.title).toBe(STORE_TITLE)
    expect(icons().map((el) => el.outerHTML)).toEqual([before])
  })

  it('cabecera y login llevan a Vin con "Admin", no el logo completo', async () => {
    const { unmount } = renderAdmin('/admin/pedidos')
    const check = () => {
      const logo = screen.getByTestId('admin-logo')
      expect(logo).toHaveTextContent('Admin')
      expect(logo.querySelector('img')).toHaveAttribute('src', ADMIN_ICON)
      expect(document.querySelector('img[src*="logo"]')).toBeNull()
    }
    check()
    unmount()
    renderAdmin('/admin/login', { session: { status: 'anon', user: null, signIn: vi.fn(), signOut: vi.fn() } })
    check()
  })

  it('el SVG existe y la tienda conserva su favicon', () => {
    expect(existsSync(`public${ADMIN_ICON}`)).toBe(true)
    expect(storeIcon).toContain('/images/favicon-mascota.png')
    expect(html).not.toContain(ADMIN_ICON)
  })
})
