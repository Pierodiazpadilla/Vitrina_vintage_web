import { act, fireEvent, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { renderApp } from './helpers.jsx'

const loc = () => screen.getByTestId('location').textContent
const box = () => screen.getAllByRole('searchbox')[0]
const type = (value) => fireEvent.change(box(), { target: { value } })
const wait = (ms) => act(() => { vi.advanceTimersByTime(ms) })

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers()
})
afterEach(() => vi.useRealTimers())

describe('Buscador', () => {
  it('sincroniza con la URL 250 ms después de la última tecla y conserva el espacio final', () => {
    renderApp('/')
    type('dra')
    wait(200)
    type('dragon ')
    wait(200)
    expect(loc()).toBe('/')
    wait(60)
    expect(loc()).toBe('/?q=dragon')
    expect(box()).toHaveValue('dragon ')
  })
  it('escribir y seleccionar texto no mueve la página', () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    const into = vi.fn()
    Element.prototype.scrollIntoView = into
    renderApp('/')
    type('goku')
    wait(300)
    fireEvent.mouseDown(box())
    fireEvent.select(box())
    expect(document.body.style.overflow).toBe('hidden')
    fireEvent.mouseMove(box(), { buttons: 1 })
    fireEvent.mouseUp(box())
    expect(document.body.style.overflow).toBe('')
    expect(scrollTo).not.toHaveBeenCalled()
    expect(into).not.toHaveBeenCalled()
    scrollTo.mockRestore()
    delete Element.prototype.scrollIntoView
  })
  it('una búsqueda nueva limpia los filtros; afinarla o borrarla los conserva', () => {
    renderApp('/?cat=pokemon')
    type('a')
    wait(300)
    expect(loc()).toBe('/?q=a')
  })
  it('borrar el texto conserva los filtros puestos después', () => {
    renderApp('/?q=dragon&cat=dragon-ball')
    type('')
    wait(300)
    expect(loc()).toBe('/?cat=dragon-ball')
  })
  it('quitar el chip cancela lo pendiente y vacía el campo', () => {
    renderApp('/?q=dragon')
    type('dragon b')
    fireEvent.click(screen.getByRole('button', { name: /Quitar filtro/ }))
    wait(400)
    expect(box()).toHaveValue('')
    expect(loc()).toBe('/')
  })
  it('fuera del catálogo no navega hasta enviar', () => {
    renderApp('/politicas')
    type('dragon')
    wait(400)
    expect(loc()).toBe('/politicas')
  })
  it('la grilla tiene altura mínima y el CSS raíz reserva la barra de scroll sin scroll-padding', () => {
    renderApp('/?q=zzzz')
    expect(screen.getByTestId('catalog-results')).toHaveClass('min-h-[60vh]')
    const css = readFileSync('src/index.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(css).toContain('scrollbar-gutter: stable')
    expect(css).not.toContain('scroll-padding')
  })
})
