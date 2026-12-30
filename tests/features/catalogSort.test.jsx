import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import App from '../../src/App.jsx'
import { LANG_KEY } from '../../src/lib/locale.jsx'
import { PRODUCTS } from '../fixtures/products.js'

const base = PRODUCTS.find((p) => p.status === 'published')
const make = (code, title, day) => ({ ...base, id: code, code, title, title_en: null, published_at: `2026-12-0${day}T00:00:00Z` })
const LIST = [make('Z1', 'Zorro', 2), make('A1', 'ÁLBUM Naruto', 1), make('B1', 'Barcelona', 3)]
let search
const Probe = () => { search = useLocation().search; return null }
const open = (path = '/') => render(
  <MemoryRouter initialEntries={[path]}><App catalog={{ products: LIST, loading: false, error: null }} /><Probe /></MemoryRouter>,
)
const grid = () => within(document.getElementById('catalogo'))
const codes = () => grid().getAllByTestId(/^card-/).map((c) => c.dataset.testid.slice(5))
const select = (name = 'Ordenar por') => grid().getByRole('combobox', { name })

afterEach(() => localStorage.clear())

describe('Selector "Ordenar por"', () => {
  it('etiqueta visible, 7 opciones y la más reciente por defecto', () => {
    open()
    expect(grid().getByText('Ordenar por')).not.toHaveClass('sr-only')
    expect(within(select()).getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Recientes a más antiguo', 'Más antiguo a reciente', 'Precio: menor a mayor', 'Precio: mayor a menor',
      'Mayor descuento', 'Alfabético: A a Z', 'Alfabético: Z a A',
    ])
    expect(select()).toHaveValue('new')
    expect(codes()).toEqual(['B1', 'Z1', 'A1'])
  })

  it('reordena y lo guarda en la URL; el orden por defecto la deja limpia', async () => {
    open()
    for (const [label, sort, expected] of [
      ['Más antiguo a reciente', '?sort=old', ['A1', 'Z1', 'B1']],
      ['Alfabético: A a Z', '?sort=name-asc', ['A1', 'B1', 'Z1']],
      ['Alfabético: Z a A', '?sort=name-desc', ['Z1', 'B1', 'A1']],
      ['Recientes a más antiguo', '', ['B1', 'Z1', 'A1']],
    ]) {
      await userEvent.selectOptions(select(), label)
      expect(search).toBe(sort)
      expect(codes()).toEqual(expected)
    }
  })

  it('un enlace antiguo ?sort=new sigue funcionando', () => {
    open('/?sort=new')
    expect(select()).toHaveValue('new')
    expect(codes()).toEqual(['B1', 'Z1', 'A1'])
  })

  describe('al buscar', () => {
    const SEVEN = 7
    const options = () => within(select()).getAllByRole('option').map((o) => o.textContent)
    // "Z1" es el código exacto de Zorro: por relevancia va primero aunque no sea el más reciente
    const FOUND = [...LIST, make('B2', 'Barco Z1', 5)]
    const search_ = (path) => render(
      <MemoryRouter initialEntries={[path]}><App catalog={{ products: FOUND, loading: false, error: null }} /><Probe /></MemoryRouter>,
    )

    it.each(['/?q=z1', '/?q=z1&sort=relevance'])('%s: "Más relevantes" primero y elegido', (path) => {
      search_(path)
      expect(options()).toHaveLength(SEVEN + 1)
      expect(options()[0]).toBe('Más relevantes')
      expect(select()).toHaveValue('relevance')
      expect(codes()).toEqual(['Z1', 'B2'])
    })

    it('respeta otro orden (también el más reciente) y vuelve a relevancia', async () => {
      search_('/?q=z1')
      for (const [value, url, expected] of [
        ['new', '?q=z1&sort=new', ['B2', 'Z1']],
        ['name-desc', '?q=z1&sort=name-desc', ['Z1', 'B2']],
        ['name-asc', '?q=z1&sort=name-asc', ['B2', 'Z1']],
        ['relevance', '?q=z1', ['Z1', 'B2']],
      ]) {
        await userEvent.selectOptions(select(), value)
        expect(search).toBe(url)
        expect(select()).toHaveValue(value)
        expect(codes()).toEqual(expected)
      }
    })

    it.each([
      ['× del buscador', () => screen.getAllByRole('button', { name: 'Borrar búsqueda' })[0]],
      ['chip de la búsqueda', () => grid().getByRole('button', { name: /^Quitar.*“z1”/ })],
      ['Limpiar', () => grid().getByRole('button', { name: 'Limpiar' })],
      ['volver a la portada', () => within(screen.getByTestId('search-results-header')).getByRole('button')],
    ])('quitar la búsqueda con "%s" vuelve a "Recientes a más antiguo" con la URL limpia', async (_name, button) => {
      search_('/?q=z1&sort=name-asc')
      await userEvent.click(button())
      expect(search).toBe('')
      expect(options()).toHaveLength(SEVEN)
      expect(options()).not.toContain('Más relevantes')
      expect(select()).toHaveValue('new')
      expect(codes()).toEqual(['B2', 'B1', 'Z1', 'A1'])
    })
  })

  it('en inglés', () => {
    localStorage.setItem(LANG_KEY, JSON.stringify('en'))
    open('/?sort=name-asc')
    expect(within(select('Sort by')).getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Newest to oldest', 'Oldest to newest', 'Price: low to high', 'Price: high to low',
      'Biggest discount', 'Alphabetical: A to Z', 'Alphabetical: Z to A',
    ])
    expect(codes()).toEqual(['A1', 'B1', 'Z1'])
  })

  it('en inglés, al buscar', () => {
    localStorage.setItem(LANG_KEY, JSON.stringify('en'))
    open('/?q=zorro')
    expect(within(select('Sort by')).getAllByRole('option')[0]).toHaveTextContent('Most relevant')
  })
})
