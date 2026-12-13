import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import { renderApp } from './helpers.jsx'
import { PRODUCTS } from '../fixtures/products.js'
import { SUGGEST_LIMIT, searchSuggestions } from '../../src/features/catalog/SearchBox.jsx'

const loc = () => screen.getByTestId('location').textContent
const box = () => screen.getAllByRole('searchbox')[0]
const form = () => box().closest('form')
const type = (value) => fireEvent.change(box(), { target: { value } })
const panel = () => within(form()).queryByTestId('search-suggestions')
const submit = () => fireEvent.submit(form())

beforeEach(() => localStorage.clear())

describe('searchSuggestions', () => {
  it('desde 2 caracteres; mismo orden que el catálogo y sin vendidos', () => {
    expect(searchSuggestions(PRODUCTS, 'd')).toBeNull()
    expect(searchSuggestions(PRODUCTS, '  d ')).toBeNull()
    const list = searchSuggestions(PRODUCTS, 'db1082')
    expect(list.map((p) => p.code)).toEqual(['DB1082'])
    expect(searchSuggestions(PRODUCTS, 'cz0010')).toEqual([]) // vendido
  })
})

describe('Buscador con resultados previos', () => {
  it('al escribir 2+ letras muestra el contador y la lista, sin tocar la URL', () => {
    renderApp('/')
    type('d')
    expect(panel()).toBeNull()
    type('dragon')
    const expected = searchSuggestions(PRODUCTS, 'dragon')
    expect(expected.length).toBeGreaterThan(1)
    const p = panel()
    expect(p).toHaveClass('z-50')
    expect(within(p).getByText(`${expected.length} Resultados`)).toBeInTheDocument()
    const items = within(p).getAllByTestId(/^suggestion-/)
    expect(items.map((el) => el.dataset.testid.slice(11))).toEqual(expected.slice(0, SUGGEST_LIMIT).map((x) => x.code))
    // cada resultado: miniatura, título en negrita, extracto y precio
    const first = within(p).getByTestId('suggestion-DB1082')
    expect(within(first).getByText('Dragon Ball Z 3 álbum')).toHaveClass('font-bold')
    expect(within(first).getByText(/Dragon Ball · caja de 100 sobres/)).toBeInTheDocument()
    expect(within(first).getByText('S/ 250.00')).toBeInTheDocument()
    expect(first.querySelector('img')).not.toBeNull()
    expect(loc()).toBe('/')
  })

  it('sin coincidencias lo dice y ofrece buscar igual', () => {
    renderApp('/')
    type('zzzz')
    expect(within(panel()).getByText('0 Resultados')).toBeInTheDocument()
    expect(within(panel()).getByText(/Sin coincidencias/)).toBeInTheDocument()
  })

  it('tocar un resultado previo abre su ficha en el modal', async () => {
    renderApp('/')
    type('db1082')
    await userEvent.click(within(panel()).getByTestId('suggestion-DB1082'))
    expect(loc()).toBe('/p/db1082')
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('heading', { name: 'Dragon Ball Z 3 álbum' })).toBeInTheDocument()
    expect(panel()).toBeNull()
  })

  it('Enter ejecuta la búsqueda completa y cierra el panel', () => {
    renderApp('/')
    type('dragon')
    expect(panel()).not.toBeNull()
    submit()
    expect(loc()).toBe('/?q=dragon')
    expect(panel()).toBeNull()
    expect(box()).toHaveValue('dragon')
  })

  it('la lupa también ejecuta la búsqueda', async () => {
    renderApp('/politicas')
    type('goku')
    await userEvent.click(within(form()).getByRole('button', { name: 'Buscar' }))
    expect(loc()).toBe('/?q=goku')
  })

  it('una búsqueda nueva limpia los filtros; repetir la misma los conserva', () => {
    renderApp('/?q=dragon&cat=dragon-ball')
    submit()
    expect(loc()).toBe('/?q=dragon&cat=dragon-ball')
    type('pokemon')
    submit()
    expect(loc()).toBe('/?q=pokemon')
  })

  it('la × del campo borra la búsqueda y conserva los demás filtros', async () => {
    renderApp('/?q=dragon&cat=dragon-ball')
    await userEvent.click(within(form()).getByRole('button', { name: 'Borrar búsqueda' }))
    expect(box()).toHaveValue('')
    expect(loc()).toBe('/?cat=dragon-ball')
  })

  it('Escape y tocar fuera cierran el panel', () => {
    renderApp('/')
    type('dragon')
    fireEvent.keyDown(box(), { key: 'Escape' })
    expect(panel()).toBeNull()
    type('dragon b')
    expect(panel()).not.toBeNull()
    fireEvent.pointerDown(document.body)
    expect(panel()).toBeNull()
  })

  it('quitar el chip de búsqueda vacía el campo', () => {
    renderApp('/?q=dragon')
    type('dragon b')
    fireEvent.click(screen.getByRole('button', { name: /Quitar filtro “dragon”/ }))
    expect(box()).toHaveValue('')
    expect(loc()).toBe('/')
  })

  it('escribir y seleccionar texto no mueve la página', () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    const into = vi.fn()
    Element.prototype.scrollIntoView = into
    renderApp('/')
    type('goku')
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

  it('la grilla tiene altura mínima y el CSS raíz reserva la barra de scroll sin scroll-padding', () => {
    renderApp('/?q=zzzz')
    expect(screen.getByTestId('catalog-results')).toHaveClass('min-h-[60vh]')
    const css = readFileSync('src/index.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(css).toContain('scrollbar-gutter: stable')
    expect(css).not.toContain('scroll-padding')
  })
})

describe('Vista de resultados de búsqueda', () => {
  it('con ?q= oculta banners, consola, "Explora tu vitrina" y estantes; muestra el encabezado y el catálogo', () => {
    renderApp('/?q=dragon', { products: PRODUCTS.map((p) => (p.code === 'DB1082' ? { ...p, is_most_requested: true } : p)) })
    expect(screen.queryByTestId('home-banners')).toBeNull()
    expect(screen.queryByTestId('home-intro')).toBeNull()
    expect(screen.queryByRole('region', { name: 'NUEVOS INGRESOS' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'EXPLORA TU VITRINA' })).toBeNull()
    expect(screen.queryAllByTestId(/^shelf-(?!card)/)).toHaveLength(0)
    const header = screen.getByTestId('search-results-header')
    expect(within(header).getByRole('heading', { level: 2 })).toHaveTextContent('Resultados de búsqueda para: “dragon”')
    const catalog = screen.getByRole('region', { name: 'CATÁLOGO' })
    expect(header.compareDocumentPosition(catalog) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // los filtros del catálogo siguen ahí
    expect(within(catalog).getByRole('complementary', { name: 'Filtros' })).toBeInTheDocument()
  })

  it('"Volver a la portada" limpia la búsqueda y vuelven las secciones', async () => {
    renderApp('/?q=dragon&cat=dragon-ball')
    await userEvent.click(screen.getByRole('button', { name: /Volver a la portada/ }))
    expect(loc()).toBe('/')
    expect(screen.queryByTestId('search-results-header')).toBeNull()
    expect(screen.getByTestId('home-intro')).toBeInTheDocument()
    expect(box()).toHaveValue('')
  })

  it('sin búsqueda la portada no muestra el encabezado de resultados', () => {
    renderApp('/?cat=pokemon')
    expect(screen.queryByTestId('search-results-header')).toBeNull()
    expect(screen.getByTestId('home-intro')).toBeInTheDocument()
  })

})
