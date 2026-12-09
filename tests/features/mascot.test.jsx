import { act, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from './helpers.jsx'
import { MASCOT_HIDDEN_KEY } from '../../src/features/layout/FloatingMascot.jsx'

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  window.scrollY = 0
})

function scrollTo(y) {
  act(() => {
    window.scrollY = y
    fireEvent.scroll(window)
  })
}

describe('Mascota flotante', () => {
  it('en PC se puede ocultar durante la sesión', async () => {
    renderApp('/')
    expect(screen.getByTestId('mascot-desktop')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Ocultar mascota' }))
    expect(screen.queryByTestId('mascot-desktop')).not.toBeInTheDocument()
    expect(sessionStorage.getItem(MASCOT_HIDDEN_KEY)).toBe('1')
  })

  it('oculta en la sesión, no vuelve a aparecer al recargar', () => {
    sessionStorage.setItem(MASCOT_HIDDEN_KEY, '1')
    renderApp('/')
    expect(screen.queryByTestId('mascot-desktop')).not.toBeInTheDocument()
  })

  it('en PC: arriba saluda y abre WhatsApp; al bajar 300 px el globito invita a subir', async () => {
    const spy = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    renderApp('/')
    const desktop = screen.getByTestId('mascot-desktop')
    const hello = within(desktop).getByRole('link', { name: /Hola coleccionista/ })
    expect(hello.getAttribute('href')).toMatch(/^https:\/\/wa\.me\//)
    expect(hello).toHaveTextContent('¡Hola coleccionista!')
    scrollTo(300)
    const up = within(desktop).getByRole('button', { name: 'Volver arriba' })
    expect(up).toHaveTextContent('¡Subir ↑!')
    await userEvent.click(up)
    expect(spy).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }))
    spy.mockRestore()
  })

  it('en celular el botón aparece tras bajar 280 px y vuelve arriba al tocarlo', async () => {
    const spy = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    renderApp('/')
    expect(screen.queryByTestId('mascot-top')).not.toBeInTheDocument()
    scrollTo(281)
    const fab = screen.getByTestId('mascot-top')
    expect(fab).toHaveAccessibleName('Volver arriba')
    await userEvent.click(fab)
    expect(spy).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }))
    scrollTo(100)
    expect(screen.queryByTestId('mascot-top')).not.toBeInTheDocument()
    spy.mockRestore()
  })

  it('usa la versión elegida en /admin (store_settings.mascot_variant)', () => {
    const { unmount } = renderApp('/')
    expect(screen.getByTestId('mascot-desktop').querySelector('img').getAttribute('src')).toMatch(/navidad/)
    unmount()
    renderApp('/', { settings: { usd_exchange_rate: 3.75, mascot_variant: 'normal' } })
    expect(screen.getByTestId('mascot-desktop').querySelector('img').getAttribute('src')).toMatch(/normal/)
  })

  it('muestra la imagen de fondo global si está configurada', () => {
    renderApp('/', { settings: { usd_exchange_rate: 3.75, background_image_url: 'https://x.test/bg.webp' } })
    expect(screen.getByTestId('site-background').style.backgroundImage).toContain('https://x.test/bg.webp')
  })
})
