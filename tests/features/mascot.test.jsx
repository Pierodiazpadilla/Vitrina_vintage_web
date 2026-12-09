import { act, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from './helpers.jsx'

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
  it('la × la oculta solo en esta visita: nada en localStorage ni sessionStorage, y al recargar vuelve', async () => {
    const { unmount } = renderApp('/')
    await userEvent.click(screen.getByRole('button', { name: 'Ocultar mascota' }))
    expect(screen.queryByTestId('mascot-desktop')).not.toBeInTheDocument()
    expect(sessionStorage.length).toBe(0)
    expect(Object.keys(localStorage).filter((k) => /mascot/i.test(k))).toEqual([])
    unmount() // "F5"
    renderApp('/')
    expect(screen.getByTestId('mascot-desktop')).toBeInTheDocument()
  })

  it('el envoltorio no bloquea clics (filtros / tarjetas); solo la mascota y sus controles los reciben', () => {
    renderApp('/')
    const desktop = screen.getByTestId('mascot-desktop')
    expect(desktop).toHaveClass('pointer-events-none')
    expect(screen.getByTestId('mascot-whatsapp')).toHaveClass('pointer-events-auto')
    expect(within(desktop).getByRole('button', { name: 'Ocultar mascota' })).toHaveClass('pointer-events-auto')
    expect(screen.getByTestId('mascot-bubble').parentElement).toHaveClass('pointer-events-none')
  })

  it('clic en la mascota abre WhatsApp en pestaña nueva; el globito invita a escribir', () => {
    renderApp('/')
    const desktop = screen.getByTestId('mascot-desktop')
    const wa = within(desktop).getByRole('link', { name: /Hola coleccionista/ })
    expect(wa).toBe(screen.getByTestId('mascot-whatsapp'))
    expect(wa.getAttribute('href')).toMatch(/^https:\/\/wa\.me\//)
    expect(wa).toHaveAttribute('target', '_blank')
    expect(wa.querySelector('img')).not.toBeNull()
    const bubble = screen.getByTestId('mascot-bubble')
    expect(bubble).toHaveTextContent('¡Hola coleccionista!')
    expect(bubble).toHaveTextContent('¡Escríbenos!')
    expect(bubble.querySelector('svg')).not.toBeNull()
    // el ícono de WhatsApp va al costado de "¡Escríbenos!", en la misma línea
    const write = screen.getByTestId('mascot-write')
    expect(write).toHaveClass('whitespace-nowrap', 'flex-nowrap')
    expect(write.querySelector('svg')).not.toBeNull()
    // separada del borde para que el globito no se corte
    expect(screen.getByTestId('mascot-desktop')).toHaveClass('right-6')
  })

  it('al bajar 300 px aparece "↑ Subir": sube sin abrir WhatsApp; la × tampoco abre WhatsApp', async () => {
    const spy = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    const opened = vi.fn()
    renderApp('/')
    const desktop = screen.getByTestId('mascot-desktop')
    desktop.addEventListener('click', (e) => e.target.closest('a') && opened())
    expect(within(desktop).queryByRole('button', { name: 'Volver arriba' })).toBeNull()
    scrollTo(300)
    const up = within(desktop).getByRole('button', { name: 'Volver arriba' })
    expect(up).toHaveTextContent('↑ Subir')
    expect(up.closest('a')).toBeNull()
    await userEvent.click(up)
    expect(spy).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }))
    await userEvent.click(within(desktop).getByRole('button', { name: 'Ocultar mascota' }))
    expect(opened).not.toHaveBeenCalled()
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
