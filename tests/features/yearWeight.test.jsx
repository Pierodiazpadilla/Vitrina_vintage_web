// Fase 3: peso del producto (BD, /admin, ficha) y filtro por año del catálogo.
import { readFileSync } from 'node:fs'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from './helpers.jsx'
import { draftRow, fakeApi, renderAdmin } from './adminHelpers.jsx'
import { PRODUCTS } from '../fixtures/products.js'
import { filterProducts, filtersFromParams, filtersToParams } from '../../src/shared/search.js'
import { activeChips } from '../../src/features/catalog/Filters.jsx'
import { EDITABLE, toPatch } from '../../src/features/admin/adminApi.js'
import { PUBLIC_COLUMNS } from '../../src/lib/products.js'
import { MESSAGES } from '../../src/shared/i18n/index.js'

const flatten = (s) => s.replace(/--[^\n]*/g, '').replace(/\s+/g, ' ').toLowerCase()
const grid = () => screen.getByRole('region', { name: 'CATÁLOGO' })
const cardCodes = () => within(grid()).queryAllByTestId(/^card-/).map((el) => el.dataset.testid.slice(5))
const aside = () => screen.getByRole('complementary', { name: 'Filtros' })

beforeEach(() => localStorage.clear())

describe('Peso: base de datos', () => {
  const migration = flatten(readFileSync('supabase/migrations/20261213120000_product_weight.sql', 'utf8')).trim()
  const schema = flatten(readFileSync('supabase/schema.sql', 'utf8'))
  it('la migración agrega weight text y schema.sql la incluye', () => {
    expect(migration).toContain('alter table public.products add column if not exists weight text;')
    expect(schema).toContain(migration)
    expect(schema).toContain('year smallint, weight text, extras text,')
  })
  it('el catálogo público lee weight y el admin lo puede editar (texto recortado, vacío = null)', () => {
    expect(PUBLIC_COLUMNS.split(',')).toContain('weight')
    expect(EDITABLE).toContain('weight')
    expect(toPatch({ weight: '  1.2 kg ' }).weight).toBe('1.2 kg')
    expect(toPatch({ weight: '   ' }).weight).toBeNull()
  })
})

describe('Peso: /admin', () => {
  it('Editar producto: el campo Peso está junto a Año y se envía al guardar', async () => {
    const api = fakeApi({ listAll: vi.fn(async () => [draftRow({ code: 'DB1082', status: 'published', weight: '300 g' })]) })
    renderAdmin('/admin/catalogo/productos', { api })
    const row = await screen.findByTestId('row-DB1082', {}, { timeout: 5000 })
    await userEvent.click(within(row).getByRole('button', { name: 'Editar' }))
    const weight = within(row).getByRole('textbox', { name: 'Peso' })
    expect(weight).toHaveValue('300 g')
    // ubicado justo después de Año
    const year = within(row).getByRole('spinbutton', { name: 'Año' })
    expect(year.closest('label').nextElementSibling).toBe(weight.closest('label'))
    await userEvent.clear(weight)
    await userEvent.type(weight, '350 g')
    await userEvent.click(within(row).getByRole('button', { name: 'Guardar cambios' }))
    await waitFor(() => expect(api.saveProduct).toHaveBeenCalled())
    expect(api.saveProduct.mock.calls[0][1].weight).toBe('350 g')
  })

  it('Revisión rápida: muestra el Peso del borrador y lo publica', async () => {
    const api = fakeApi({ listDrafts: vi.fn(async () => [draftRow({ code: 'DB1082', weight: '1.2 kg' })]) })
    renderAdmin('/admin/catalogo/revision', { api })
    const weight = await screen.findByRole('textbox', { name: 'Peso' }, { timeout: 5000 })
    expect(weight).toHaveValue('1.2 kg')
    await userEvent.type(screen.getByRole('textbox', { name: 'Título' }), '{Enter}')
    await waitFor(() => expect(api.publish).toHaveBeenCalledWith('id-DB1082', expect.objectContaining({ weight: '1.2 kg' }), expect.anything()))
  })
})

describe('Peso y año en la ficha', () => {
  it('la ficha (modal y página) lista Año y Peso cuando están definidos', async () => {
    renderApp('/')
    await userEvent.click(within(within(screen.getByTestId('card-DB1082')).getByRole('heading')).getByRole('link'))
    const dialog = await screen.findByRole('dialog')
    const facts = within(dialog).getByText('Peso').closest('dl')
    expect(within(facts).getByText('Año').nextElementSibling).toHaveTextContent('1999')
    expect(within(facts).getByText('Peso').nextElementSibling).toHaveTextContent('350 g')
  })
  it('sin peso ni año no aparecen las filas', () => {
    renderApp('/p/na0001')
    const terms = [...document.querySelectorAll('dt')].map((dt) => dt.textContent)
    expect(terms).toContain('Código')
    expect(terms).not.toContain('Peso')
    expect(terms).not.toContain('Año')
  })
})

describe('Filtro por año', () => {
  it('filterProducts y la URL soportan ?year=', () => {
    const f = filtersFromParams(new URLSearchParams('year=2026'))
    expect(f).toEqual({ year: 2026 })
    expect(filtersToParams(f).toString()).toBe('year=2026')
    expect(filtersFromParams(new URLSearchParams('year=abc'))).toEqual({})
    expect(filterProducts(PRODUCTS, f).every((p) => p.year === 2026)).toBe(true)
    expect(filterProducts(PRODUCTS, { year: 1999 }).map((p) => p.code)).toEqual(['DB1082'])
  })
  it('el panel ofrece rangos en vez de años sueltos', async () => {
    renderApp('/')
    const group = within(aside()).getByRole('group', { name: 'Año' })
    expect(within(aside()).queryByRole('combobox')).toBeNull()
    expect(within(group).getAllByRole('checkbox').map((c) => c.closest('label').querySelector('span').textContent))
      .toEqual(['Antes de 1990', '1990–1999', '2000–2009', '2010–2019', '2020+'])
    await userEvent.click(within(group).getByRole('checkbox', { name: /^1990/ }))
    expect(screen.getByTestId('location').textContent).toBe('/?f=anio.1990-1999')
    expect(cardCodes()).toEqual(['DB1082'])
    await userEvent.click(screen.getByRole('button', { name: 'Quitar filtro 1990–1999' }))
    expect(screen.getByTestId('location').textContent).toBe('/')
  })
  it('un enlace antiguo ?year=1999 sigue filtrando y se puede quitar', async () => {
    renderApp('/?year=1999')
    expect(cardCodes()).toEqual(['DB1082'])
    await userEvent.click(screen.getByRole('button', { name: 'Quitar filtro Año 1999' }))
    expect(screen.getByTestId('location').textContent).toBe('/')
  })
  it('chip del año en ES y EN', () => {
    expect(activeChips({ year: 2017 }).map((c) => c.label)).toEqual(['Año 2017'])
    expect(activeChips({ year: 2017 }, { lang: 'en' }).map((c) => c.label)).toEqual(['Year 2017'])
  })
})

describe('i18n de la Fase 3', () => {
  it('buscador, año y peso tienen paridad exacta ES/EN', () => {
    const phase3 = (k) => k.startsWith('search.') || ['filters.yearChip', 'fact.weight'].includes(k)
    const es = Object.keys(MESSAGES.es).filter(phase3).sort()
    expect(es).toEqual(expect.arrayContaining(['search.resultsFor', 'search.results', 'search.clear', 'search.back', 'fact.weight', 'filters.yearChip']))
    expect(Object.keys(MESSAGES.en).filter(phase3).sort()).toEqual(es)
    for (const k of es) expect(typeof MESSAGES.en[k]).toBe(typeof MESSAGES.es[k])
  })
})
