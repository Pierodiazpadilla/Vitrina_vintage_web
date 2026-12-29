import { act, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from './helpers.jsx'
import { dodgeOffset, liftOffset } from '../../src/features/layout/FloatingMascot.jsx'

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

  it('WhatsApp va acoplado a la mascota (48 px) y abre el chat sin "↑ Subir" ni cerrar la mascota', async () => {
    const spy = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    renderApp('/')
    scrollTo(300)
    const desktop = screen.getByTestId('mascot-desktop')
    const badge = within(desktop).getByTestId('mascot-wa-badge')
    expect(badge).toHaveAccessibleName('Contactar por WhatsApp')
    expect(badge.getAttribute('href')).toMatch(/^https:\/\/wa\.me\//)
    expect(badge).toHaveAttribute('target', '_blank')
    expect(badge).toHaveClass('h-12', 'w-12', 'rounded-full', 'vv-wa-badge')
    expect(badge.querySelector('svg')).not.toBeNull()
    // esquina inferior derecha; la × (más chica) arriba a la derecha
    expect(badge).toHaveClass('bottom-1', '-right-2')
    expect(within(desktop).getByRole('button', { name: 'Ocultar mascota' })).toHaveClass('h-8', 'w-8', 'top-2')
    await userEvent.click(badge)
    expect(spy).not.toHaveBeenCalled()
    expect(screen.getByTestId('mascot-desktop')).toBeInTheDocument()
    // "↑ Subir" centrado justo debajo, sin otro botón debajo; el WhatsApp suelto no se muestra en PC
    const up = within(desktop).getByTestId('mascot-up')
    expect(up).toHaveClass('left-1/2', '-translate-x-1/2', 'top-[calc(100%+0.5rem)]')
    expect(screen.getByTestId('whatsapp-fab')).toHaveClass('lg:hidden')
    spy.mockRestore()
  })

  it('al cerrar la mascota en PC queda el WhatsApp suelto en la esquina y "↑ Subir" sobre él', async () => {
    const spy = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    renderApp('/')
    await userEvent.click(within(screen.getByTestId('mascot-desktop')).getByRole('button', { name: 'Ocultar mascota' }))
    expect(screen.queryByTestId('mascot-desktop')).toBeNull()
    const fab = screen.getByTestId('whatsapp-fab')
    expect(fab).not.toHaveClass('lg:hidden')
    expect(fab).toHaveClass('vv-wa-badge', 'right-4', 'bottom-5')
    expect(screen.queryByTestId('mascot-up-alone')).toBeNull()
    scrollTo(300)
    await userEvent.click(screen.getByTestId('mascot-up-alone'))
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
    expect(screen.getByTestId('site-background-image').style.backgroundImage).toContain('https://x.test/bg.webp')
  })
})

describe('El globito no tapa el footer', () => {
  const bubble = () => screen.getByTestId('mascot-bubble')
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('con el footer en pantalla se calla (la mascota sigue) y al salir vuelve a lo normal, sin repetir el saludo', () => {
    vi.useFakeTimers()
    const observers = []
    vi.stubGlobal('IntersectionObserver', class {
      constructor(cb) { Object.assign(this, { cb, disconnect: vi.fn() }); observers.push(this) }
      observe(el) { this.el = el }
      unobserve() {}
    })
    const { unmount } = renderApp('/')
    const mine = observers.filter((o) => o.el === screen.getByRole('contentinfo'))
    expect(mine).toHaveLength(1)
    const footer = (isIntersecting) => act(() => mine[0].cb([{ isIntersecting }]))
    footer(false)
    scrollTo(400)
    expect(bubble()).toHaveAttribute('data-show', 'true')
    footer(true)
    expect(bubble()).toHaveAttribute('data-show', 'false')
    expect(bubble()).toHaveAttribute('data-muted', 'true') // tampoco con hover o foco (index.css)
    expect(screen.getByTestId('mascot-whatsapp')).toBeInTheDocument()
    act(() => vi.advanceTimersByTime(3000))
    footer(false)
    expect(bubble()).toHaveAttribute('data-muted', 'false')
    expect(bubble()).toHaveAttribute('data-show', 'false') // el saludo ya venció
    scrollTo(0)
    expect(bubble()).toHaveAttribute('data-show', 'true')
    act(() => vi.advanceTimersByTime(3000))
    expect(bubble()).toHaveAttribute('data-show', 'false')
    expect(observers.filter((o) => o.el === screen.getByRole('contentinfo'))).toHaveLength(1)
    unmount()
    expect(mine[0].disconnect).toHaveBeenCalled()
  })

  it('sin IntersectionObserver funciona como siempre', () => {
    vi.stubGlobal('IntersectionObserver', undefined)
    renderApp('/')
    expect(bubble()).toHaveAttribute('data-muted', 'false')
    scrollTo(400)
    expect(bubble()).toHaveAttribute('data-show', 'true')
  })
})

describe('dodgeOffset: la mascota no tapa «Ver condiciones»', () => {
  const mascot = { left: 1256, right: 1400, top: 560, bottom: 704 }
  it('se corre justo lo necesario cuando el botón pasa por su sitio', () => {
    const cta = { left: 1250, right: 1400, top: 640, bottom: 684 }
    const shift = dodgeOffset(mascot, [cta])
    expect(mascot.right - shift).toBeLessThanOrEqual(cta.left - 28)
  })
  it('se queda quieta si no se cruzan, si no hay botón o si está oculto', () => {
    expect(dodgeOffset(mascot, [{ left: 1250, right: 1400, top: 200, bottom: 244 }])).toBe(0)
    expect(dodgeOffset(mascot, [{ left: 100, right: 300, top: 640, bottom: 684 }])).toBe(0)
    expect(dodgeOffset(mascot, [])).toBe(0)
    expect(dodgeOffset(mascot, [{ left: 0, right: 0, top: 0, bottom: 0 }])).toBe(0)
  })
})

describe('La consola queda libre', () => {
  const rect = (left, top, right, bottom) => ({ left, top, right, bottom, width: right - left, height: bottom - top, x: left, y: top })
  /** Coloca la consola y mide los botones flotantes como en el navegador (jsdom no hace el layout). */
  function layout({ width, height, console3d, mascot }) {
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((fn) => { fn(); return 0 })
    vi.stubGlobal('innerWidth', width)
    vi.stubGlobal('innerHeight', height)
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(width)
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function box() {
      if (this.dataset?.testid === 'hero') return console3d.rect
      if (this.dataset?.testid === 'mascot-desktop') return mascot
      if (this.classList?.contains('vv-header')) return rect(0, 0, width, 112)
      return rect(0, 0, 0, 0)
    })
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function h() { return 'mobileFab' in this.dataset ? 56 : 0 })
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function w() { return 'mobileFab' in this.dataset ? 56 : this.dataset.testid === 'mascot-desktop' ? 128 : 0 })
    const real = window.getComputedStyle
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => {
      if ('mobileFab' in (el.dataset ?? {})) return { bottom: el.dataset.testid === 'mascot-top' ? '88px' : '20px', right: '16px' }
      if (el.dataset?.testid === 'mascot-desktop') return { right: '24px' }
      return real(el, pseudo)
    })
  }
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('PC: Vin se corre a la izquierda de la consola y al bajar al catálogo vuelve a su esquina', () => {
    const console3d = { rect: rect(853, 84, 1233, 652) }
    layout({ width: 1265, height: 800, console3d, mascot: rect(1113, 616, 1241, 744) })
    renderApp('/')
    const vin = screen.getByTestId('mascot-desktop')
    scrollTo(1)
    const shift = -parseFloat(vin.style.transform.match(/translateX\((-\d+)px\)/)[1])
    expect(1241 - shift).toBeLessThanOrEqual(853 - 28)
    expect(vin).toHaveClass('pointer-events-none')
    console3d.rect = rect(853, -816, 1233, -248)
    scrollTo(900)
    expect(vin.style.transform).toBe('')
  })

  it('PC con la mascota cerrada: el WhatsApp suelto también se corre', async () => {
    layout({ width: 1265, height: 700, console3d: { rect: rect(853, 84, 1233, 652) }, mascot: rect(0, 0, 0, 0) })
    renderApp('/')
    await userEvent.click(screen.getByRole('button', { name: 'Ocultar mascota' }))
    scrollTo(1)
    const shift = -parseFloat(screen.getByTestId('whatsapp-fab').style.translate)
    expect(1265 - 16 - shift).toBeLessThanOrEqual(853 - 28)
  })

  it('celular: sube sobre la consola, se esconde si no cabe y vuelve a su sitio al pasarla', () => {
    const console3d = { rect: rect(16, 396, 344, 970) }
    layout({ width: 360, height: 740, console3d, mascot: rect(0, 0, 0, 0) })
    renderApp('/')
    const wa = screen.getByTestId('whatsapp-fab')
    scrollTo(1)
    expect(740 - 20 + -(-parseFloat(wa.style.translate.split(' ')[1]))).toBeLessThanOrEqual(396 - 8)
    console3d.rect = rect(16, 120, 344, 694)
    scrollTo(300)
    expect(wa.style.visibility).toBe('hidden')
    expect(screen.getByTestId('mascot-top').style.visibility).toBe('hidden')
    console3d.rect = rect(16, -400, 344, 174)
    scrollTo(800)
    for (const el of [wa, screen.getByTestId('mascot-top')]) {
      expect(el.style.translate).toBe('')
      expect(el.style.visibility).toBe('')
    }
  })

  it('liftOffset: los dos botones suben juntos y no se enciman', () => {
    const target = { left: 16, right: 344, top: 396, bottom: 970 }
    const wa = { left: 288, right: 344, top: 664, bottom: 720 }
    const vin = { left: 288, right: 344, top: 572, bottom: 652 }
    const up = liftOffset(wa, target, 112)
    expect(wa.bottom - up).toBe(388)
    expect(vin.bottom - liftOffset(vin, target, 112, up)).toBeLessThanOrEqual(wa.top - up)
    expect(liftOffset(wa, { ...target, top: 150 }, 112)).toBeNull()
    expect(liftOffset(wa, { ...target, top: -300, bottom: 300 }, 112)).toBe(0)
  })
})
