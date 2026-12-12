import { render, screen } from '@testing-library/react'
import SiteBackground, { parallaxOffset, SCALE, TRAVEL } from '../../src/features/layout/SiteBackground.jsx'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('Fondo global con parallax', () => {
  it('el desplazamiento va de +TRAVEL/2 a −TRAVEL/2 del alto y nunca supera el margen de la ampliación', () => {
    const h = 800
    expect(parallaxOffset(0, 4000, h)).toBeCloseTo((TRAVEL / 2) * h)
    expect(parallaxOffset(2000, 4000, h)).toBeCloseTo(0)
    expect(parallaxOffset(4000, 4000, h)).toBeCloseTo(-(TRAVEL / 2) * h)
    // rebote de iOS (scroll negativo o mayor al máximo) y páginas cortas: siempre dentro del rango
    expect(parallaxOffset(-300, 4000, h)).toBeCloseTo((TRAVEL / 2) * h)
    expect(parallaxOffset(9000, 4000, h)).toBeCloseTo(-(TRAVEL / 2) * h)
    expect(parallaxOffset(100, 0, h)).toBeCloseTo((TRAVEL / 2) * h)
    const margin = ((SCALE - 1) / 2) * h
    for (const y of [0, 1000, 2500, 4000]) expect(Math.abs(parallaxOffset(y, 4000, h))).toBeLessThan(margin)
  })

  it('va fijo debajo del header, a todo el ancho, sin capturar toques y con velo de contraste', () => {
    render(<SiteBackground url="/images/FONDO%20NIEVE.webp" />)
    const layer = screen.getByTestId('site-background')
    expect(layer).toHaveClass('fixed', 'inset-x-0', 'bottom-0', 'pointer-events-none', 'overflow-hidden', 'vv-site-bg')
    expect(layer).toHaveAttribute('aria-hidden', 'true')
    expect(layer.style.top).toBe('var(--header-height, 0px)')
    const image = screen.getByTestId('site-background-image')
    expect(image.style.backgroundImage).toContain('/images/FONDO%20NIEVE.webp')
    expect(image.style.transform).toContain(`scale(${SCALE})`)
    expect(layer.lastElementChild.style.background).toBe('var(--vv-bg-veil)')
  })

  it('al hacer scroll mueve la imagen con requestAnimationFrame (translate3d)', () => {
    const frames = []
    vi.stubGlobal('requestAnimationFrame', (cb) => { frames.push(cb); return frames.length })
    vi.stubGlobal('cancelAnimationFrame', () => {})
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    Object.defineProperty(document.documentElement, 'scrollHeight', { configurable: true, value: 3000 })
    render(<SiteBackground url="/bg.webp" />)
    const image = screen.getByTestId('site-background-image')
    window.scrollY = 3000 - window.innerHeight
    window.dispatchEvent(new Event('scroll'))
    window.dispatchEvent(new Event('scroll')) // varios eventos → un solo frame
    expect(frames).toHaveLength(1)
    frames[0]()
    expect(image.style.transform).toMatch(/^translate3d\(0, -[\d.]+px, 0\) scale\(1\.1\)$/)
    delete document.documentElement.scrollHeight
  })

  it('con prefers-reduced-motion no se mueve', () => {
    const raf = vi.fn()
    vi.stubGlobal('requestAnimationFrame', raf)
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    render(<SiteBackground url="/bg.webp" />)
    window.dispatchEvent(new Event('scroll'))
    expect(raf).not.toHaveBeenCalled()
    expect(screen.getByTestId('site-background-image').style.transform).toBe(`scale(${SCALE})`)
  })
})
