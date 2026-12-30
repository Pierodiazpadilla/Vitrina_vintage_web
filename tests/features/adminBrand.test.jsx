import { existsSync, readFileSync } from 'node:fs'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { render } from '@testing-library/react'
import AdminRoot from '../../src/features/admin/AdminRoot.jsx'
import { AdminApiContext } from '../../src/features/admin/adminApi.js'
import AdminLogo from '../../src/features/admin/AdminLogo.jsx'
import { SETTINGS_CACHE_KEY, StoreSettingsProvider } from '../../src/lib/storeSettings.js'
import { BRAND } from '../../src/shared/brand.js'
import { adminSession, fakeApi, renderAdmin } from './adminHelpers.jsx'

// El <link> real de la tienda, tal como está en index.html
const html = readFileSync('index.html', 'utf8')
const storeIcon = html.match(/<link rel="icon"[^>]*>/)[0]
const STORE_TITLE = 'Vitrina Vintage | Álbumes, figuritas, cartas y coleccionables'
const icons = () => [...document.head.querySelectorAll('link[rel="icon"]')]

beforeEach(() => {
  document.head.insertAdjacentHTML('beforeend', storeIcon)
  document.title = STORE_TITLE
})
afterEach(() => icons().forEach((el) => el.remove()))

describe('marca del panel /admin', () => {
  it('al entrar cambia el título y al salir vuelve el de la tienda; el favicon (la mascota real) no se toca', async () => {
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
      expect(icons().map((el) => el.outerHTML)).toEqual([before])
    }
    await userEvent.click(screen.getByRole('link', { name: 'tienda' }))
    expect(document.title).toBe(STORE_TITLE)
    expect(icons().map((el) => el.outerHTML)).toEqual([before])
  })

  it('cabecera y login llevan la mascota real con "Admin", no el dibujo simplificado ni el logo completo', async () => {
    const { unmount } = renderAdmin('/admin/pedidos')
    const check = () => {
      const logo = screen.getByTestId('admin-logo')
      expect(logo).toHaveTextContent('Admin')
      const img = logo.querySelector('img')
      expect(img).toHaveAttribute('src', '/images/MASCOTA%20normal.webp')
      expect(img).toHaveAttribute('alt', 'Mascota de Vitrina Vintage')
      expect(img).toHaveAttribute('draggable', 'false')
      expect(img).toHaveClass('object-contain', 'shrink-0')
      expect(logo.querySelectorAll('a, button, svg')).toHaveLength(0) // ni WhatsApp ni ×
      expect(document.querySelector('img[src*="logo"]')).toBeNull()
    }
    check()
    unmount()
    renderAdmin('/admin/login', { session: { status: 'anon', user: null, signIn: vi.fn(), signOut: vi.fn() } })
    check()
  })

  it('sigue la variante activa de la tienda, con la misma imagen', () => {
    for (const variant of ['christmas', 'normal']) {
      const { unmount } = render(<StoreSettingsProvider value={{ mascot_variant: variant }}><AdminLogo /></StoreSettingsProvider>)
      expect(screen.getByRole('img')).toHaveAttribute('src', BRAND.mascots[variant])
      expect(existsSync(`public${decodeURIComponent(BRAND.mascots[variant])}`)).toBe(true)
      unmount()
    }
  })

  it('sin respuesta de los ajustes sale la normal; con caché, la guardada desde el primer dibujo', () => {
    localStorage.removeItem(SETTINGS_CACHE_KEY)
    const first = render(<StoreSettingsProvider><AdminLogo /></StoreSettingsProvider>)
    expect(screen.getByRole('img')).toHaveAttribute('src', BRAND.mascots.normal)
    first.unmount()
    localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify({ mascot_variant: 'christmas' }))
    render(<StoreSettingsProvider><AdminLogo /></StoreSettingsProvider>)
    expect(screen.getByRole('img')).toHaveAttribute('src', BRAND.mascots.christmas)
    localStorage.removeItem(SETTINGS_CACHE_KEY)
  })

  it('la tienda conserva su favicon', () => {
    expect(storeIcon).toContain('/images/favicon-mascota.png')
    expect(existsSync('public/images/favicon-mascota.png')).toBe(true)
  })
})
