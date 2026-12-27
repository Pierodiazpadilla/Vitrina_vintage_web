import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../../src/App.jsx'
import { QUICKNAV_KEY, currentSection } from '../../src/features/catalog/QuickNav.jsx'
import { DEFAULT_SETTINGS } from '../../src/lib/storeSettings.js'
import { MESSAGES } from '../../src/shared/i18n/index.js'
import { PRODUCTS } from '../fixtures/products.js'
import { renderApp } from './helpers.jsx'

const targets = () => within(screen.getByTestId('quicknav')).getAllByRole('link').map((a) => a.getAttribute('href').slice(1))

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
  document.documentElement.removeAttribute('style')
})

describe('Accesos rápidos de la portada', () => {
  it('un acceso por sección visible, en el orden de la página, y todos los destinos existen', () => {
    renderApp('/')
    const list = targets()
    expect(list[0]).toBe('explora')
    expect(within(screen.getByTestId('quicknav')).getByRole('link', { name: 'Explora tu Vitrina' })).toHaveAttribute('href', '#explora')
    expect(Object.values(MESSAGES.es).filter((m) => typeof m === 'string' && m.includes('Explora tu vitrina'))).toEqual([])
    expect(list).toContain('catalogo-title')
    expect(list.at(-1)).toBe('pie-de-pagina')
    expect(within(screen.getByTestId('quicknav')).getByRole('link', { name: 'Nosotros' })).toHaveAttribute('href', '#pie-de-pagina')
    expect(screen.queryByText('Pie de página')).toBeNull()
    expect(MESSAGES.en['quicknav.footer']).toBe('About')
    const shelves = screen.getAllByTestId(/^shelf-(?!card|arrows)/).map((el) => el.getAttribute('aria-labelledby'))
    expect(list.filter((id) => id.startsWith('estante-'))).toEqual(shelves)
    const nodes = list.map((id) => document.getElementById(id))
    nodes.forEach((el, i) => {
      expect(el).toHaveClass('vv-anchor')
      if (i) expect(nodes[i - 1].compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })
  })

  it('la campaña usa su nombre editable y desaparece al desactivarla', () => {
    const products = PRODUCTS.map((p, i) => (i ? p : { ...p, status: 'published', is_in_promo: true }))
    const settings = { ...DEFAULT_SETTINGS, promo_section_title_es: 'Fiestas Patrias', promo_section_enabled: true }
    const { unmount } = renderApp('/', { products, settings })
    expect(within(screen.getByTestId('quicknav')).getByRole('link', { name: 'Fiestas Patrias' })).toHaveAttribute('href', '#estante-promo')
    unmount()
    renderApp('/', { products, settings: { ...settings, promo_section_enabled: false } })
    expect(targets()).not.toContain('estante-promo')
  })

  it('baja a la sección con scroll suave, sin cambiar la URL', async () => {
    const scroll = vi.fn()
    const before = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = scroll
    renderApp('/')
    await userEvent.click(within(screen.getByTestId('quicknav')).getByRole('link', { name: 'Catálogo' }))
    expect(scroll.mock.contexts.at(-1)).toBe(document.getElementById('catalogo-title'))
    expect(scroll).toHaveBeenLastCalledWith({ block: 'start', behavior: 'smooth' })
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/)
    Element.prototype.scrollIntoView = before
  })

  it('se oculta, lo recuerda al recargar y vuelve con su disparador', async () => {
    const { unmount } = renderApp('/')
    await userEvent.click(screen.getByRole('button', { name: 'Ocultar accesos rápidos' }))
    expect(screen.queryByTestId('quicknav')).toBeNull()
    expect(JSON.parse(localStorage.getItem(QUICKNAV_KEY))).toBe(true)
    expect(screen.getByTestId('quicknav-show')).toHaveFocus()
    unmount()
    renderApp('/')
    expect(screen.queryByTestId('quicknav')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Mostrar accesos rápidos' }))
    expect(screen.getByTestId('quicknav')).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem(QUICKNAV_KEY))).toBe(false)
  })

  it('no está al cargar mientras las cortesías ocupan la parte baja; aparece cuando ya subieron', async () => {
    let bottom = window.innerHeight - 2
    const rect = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => ({ top: 0, left: 0, right: 0, width: 0, height: 0, bottom }))
    renderApp('/')
    expect(screen.queryByTestId('quicknav')).toBeNull()
    bottom = 200
    fireEvent.scroll(window)
    await waitFor(() => expect(screen.getByTestId('quicknav')).toBeInTheDocument())
    rect.mockRestore()
  })

  it('el panel de filtros se monta fuera de <main>, por encima del header', async () => {
    renderApp('/')
    await userEvent.click(screen.getByRole('button', { name: /^Filtros/ }))
    const dialog = screen.getByRole('dialog')
    expect(dialog.parentElement).toBe(document.body)
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('no aparece con una búsqueda activa ni fuera de la portada', () => {
    const { unmount } = renderApp('/?q=dragon')
    expect(screen.queryByTestId('quicknav')).toBeNull()
    unmount()
    renderApp('/favoritos')
    expect(screen.queryByTestId('quicknav')).toBeNull()
  })

  it('sección actual y paridad de textos ES/EN', () => {
    const tops = [{ id: 'a', top: -500 }, { id: 'b', top: 100 }, { id: 'c', top: 900 }]
    expect(currentSection(tops, 300)).toBe('b')
    expect(currentSection(tops, -600)).toBeNull()
    const keys = (lang) => Object.keys(MESSAGES[lang]).filter((k) => k.startsWith('quicknav.')).sort()
    expect(keys('es')).toHaveLength(13)
    expect(keys('en')).toEqual(keys('es'))
  })
})

describe('Barra de cortesías fija', () => {
  it('se mueve dentro de su zona (antes del catálogo) y conserva su alto al fijarse', () => {
    const observers = []
    vi.stubGlobal('IntersectionObserver', class {
      constructor(cb, options) { Object.assign(this, { cb, options }); observers.push(this) }
      observe(el) { this.el = el }
      unobserve() {}
      disconnect() {}
    })
    const courtesies = [{ id: 'c1', title_es: 'Póster', is_active: true }]
    render(<MemoryRouter><App catalog={{ products: PRODUCTS, loading: false, error: null }} courtesies={courtesies} /></MemoryRouter>)
    const sticky = screen.getByTestId('courtesy-sticky')
    expect(screen.getByTestId('courtesy-zone')).toContainElement(sticky)
    expect(screen.getByTestId('courtesy-zone')).not.toContainElement(document.getElementById('catalogo'))
    expect(sticky).toHaveAttribute('data-stuck', 'false')
    Object.defineProperty(sticky, 'offsetHeight', { value: 116 })
    const io = observers.findLast((o) => o.el === sticky.previousElementSibling)
    act(() => io.cb([{ isIntersecting: false, boundingClientRect: { top: -20 } }]))
    expect(sticky).toHaveAttribute('data-stuck', 'true')
    expect(sticky).toHaveStyle({ height: '116px' })
    // por debajo de la pantalla no cuenta como fija
    act(() => io.cb([{ isIntersecting: false, boundingClientRect: { top: 2000 } }]))
    expect(sticky).toHaveAttribute('data-stuck', 'false')
    expect(sticky.style.height).toBe('')
  })
})
