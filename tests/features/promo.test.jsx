// Portada: franja "Destacados" y campaña ("Ofertas"), y su panel /admin/promos/ofertas.
import { readFileSync } from 'node:fs'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from './helpers.jsx'
import { draftRow, fakeApi, renderAdmin } from './adminHelpers.jsx'
import { PRODUCTS } from '../fixtures/products.js'
import { featuredShelf, promoShelf } from '../../src/shared/homeSections.js'
import { PROMO_DEFAULTS, inPromo, normalizePromo, parsePromoForm, promoTitle } from '../../src/shared/promo.js'
import { filterProducts } from '../../src/shared/search.js'
import { toPatch } from '../../src/features/admin/adminApi.js'

const codes = (list) => list.map((p) => p.code)
const cards = (shelf) => within(shelf).getAllByTestId(/^shelf-card-/).map((el) => el.dataset.testid.slice(11))
const p = (code, extra = {}) => ({ code, title: code, status: 'published', price: 10, stock: 1, discount_percent: 0, featured_rank: null, ...extra })
const NAVIDAD = { promo_section_title_es: 'Ofertas de Navidad', promo_section_title_en: 'Christmas Deals' }

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

describe('Destacados', () => {
  it('ordena por featured_rank y deja fuera lo no publicado y lo no marcado', () => {
    const shelf = featuredShelf([
      p('C', { featured_rank: 10 }), p('A', { featured_rank: 1 }), p('X'), p('B', { featured_rank: 2 }),
      p('S', { featured_rank: 1, status: 'sold' }), p('D', { featured_rank: 1, status: 'draft' }), p('H', { featured_rank: 1, status: 'hidden' }),
    ])
    expect(codes(shelf.products)).toEqual(['A', 'B', 'C'])
    expect(featuredShelf([p('X'), p('S', { featured_rank: 1, status: 'sold' })])).toBeNull()
  })

  it('va debajo de "Explora tu vitrina" y encima de Catálogo, con las tarjetas del catálogo y sin "Ver todos"', () => {
    renderApp('/')
    const shelf = screen.getByTestId('shelf-featured')
    expect(within(shelf).getByRole('heading', { name: 'DESTACADOS' })).toBeInTheDocument()
    expect(cards(shelf)).toEqual(['PV0001', 'PV0002', 'PV0003'])
    expect(within(shelf).queryByRole('link', { name: /Ver todos/ })).toBeNull()
    const after = (a, b) => a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING
    expect(after(screen.getByTestId('home-intro'), shelf)).toBeTruthy()
    expect(after(shelf, screen.getByRole('region', { name: 'CATÁLOGO' }))).toBeTruthy()
  })

  it('sin destacados no hay sección; al buscar tampoco; en inglés es FEATURED', () => {
    const none = renderApp('/', { products: PRODUCTS.map((x) => ({ ...x, featured_rank: null })) })
    expect(screen.queryByTestId('shelf-featured')).toBeNull()
    none.unmount()
    const search = renderApp('/?q=dragon')
    expect(screen.queryByTestId('shelf-featured')).toBeNull()
    search.unmount()
    localStorage.setItem('vv:lang:v1', '"en"')
    renderApp('/')
    expect(within(screen.getByTestId('shelf-featured')).getByRole('heading', { name: 'FEATURED' })).toBeInTheDocument()
  })
})

describe('Campaña: reglas', () => {
  const list = [
    p('MANO', { is_in_promo: true }), p('DESC', { discount_percent: 20 }), p('NADA'),
    p('VENDIDO', { is_in_promo: true, discount_percent: 20, status: 'sold' }), p('BORRADOR', { is_in_promo: true, status: 'draft' }),
  ]

  it('is_in_promo siempre entra; el descuento solo si promo_include_discounted; nada sin publicar', () => {
    expect(codes(list.filter((x) => inPromo(x)))).toEqual(['MANO', 'DESC'])
    const manual = { ...PROMO_DEFAULTS, promo_include_discounted: false }
    expect(codes(list.filter((x) => inPromo(x, manual)))).toEqual(['MANO'])
    expect(codes(filterProducts(list, { discount: true }))).toEqual(['MANO', 'DESC'])
    expect(codes(filterProducts(list, { discount: true, sold: true }, manual))).toEqual(['MANO'])
  })

  it('el estante usa el título del idioma y desaparece oculto o vacío', () => {
    const s = normalizePromo(NAVIDAD)
    expect(promoShelf(list, s, 'es')).toMatchObject({ title: 'Ofertas de Navidad', total: 2 })
    expect(promoShelf(list, s, 'en').title).toBe('Christmas Deals')
    expect(promoShelf(list, { ...s, promo_section_enabled: false }, 'es')).toBeNull()
    expect(promoShelf([p('NADA')], s, 'es')).toBeNull()
  })

  it('normaliza y valida los nombres', () => {
    expect(normalizePromo(null)).toEqual(PROMO_DEFAULTS)
    expect(normalizePromo({ promo_section_title_es: '  ', promo_section_enabled: false })).toMatchObject({ promo_section_title_es: 'Ofertas', promo_section_enabled: false })
    expect(promoTitle(PROMO_DEFAULTS, 'en')).toBe('Deals')
    expect(parsePromoForm({ ...PROMO_DEFAULTS, promo_section_title_es: '  Fiestas   Patrias ' })).toMatchObject({ ok: true, value: { promo_section_title_es: 'Fiestas Patrias' } })
    expect(parsePromoForm({ ...PROMO_DEFAULTS, promo_section_title_en: ' ' }).ok).toBe(false)
    expect(parsePromoForm({ ...PROMO_DEFAULTS, promo_section_title_en: 'x'.repeat(41) }).ok).toBe(false)
  })
})

describe('Campaña en la tienda', () => {
  it.each([['es', 'Ofertas de Navidad'], ['en', 'Christmas Deals']])('en %s el título sale en header, menú, filtro, chip, encabezado y portada', async (lang, title) => {
    localStorage.setItem('vv:lang:v1', JSON.stringify(lang))
    const home = renderApp('/', { settings: NAVIDAD })
    expect(within(screen.getByTestId('shelf-promo')).getByRole('heading', { name: title })).toBeInTheDocument()
    expect(within(screen.getByTestId('quicknav')).getByRole('link', { name: title })).toHaveAttribute('href', '#estante-promo')
    expect(within(screen.getByTestId('shelf-promo')).getByRole('link', { name: /\(1\)/ })).toHaveAttribute('href', '/?discount=1#catalogo')
    expect(within(screen.getByRole('banner')).getAllByRole('link', { name: title })).toHaveLength(1)
    await userEvent.click(screen.getByRole('button', { name: lang === 'es' ? 'Abrir menú' : 'Open menu' }))
    expect(within(screen.getByRole('banner')).getAllByRole('link', { name: title })).toHaveLength(2)
    expect(within(screen.getByRole('complementary')).getByRole('checkbox', { name: new RegExp(`^${title}`) })).not.toBeChecked()
    home.unmount()

    renderApp('/?discount=1', { settings: NAVIDAD })
    const catalog = screen.getByRole('region', { name: title })
    expect(within(catalog).getAllByTestId(/^card-/).map((el) => el.dataset.testid)).toEqual(['card-VR1149'])
    expect(within(catalog).getByRole('button', { name: new RegExp(title) })).toBeInTheDocument()
    expect(screen.queryByTestId('shelf-promo')).toBeNull()
  })

  it('oculta: sin enlace, filtro ni estante, y ?discount=1 muestra el catálogo completo', async () => {
    renderApp('/?discount=1', { settings: { ...NAVIDAD, promo_section_enabled: false } })
    await userEvent.click(screen.getByRole('button', { name: 'Abrir menú' }))
    expect(screen.queryByText('Ofertas de Navidad')).toBeNull()
    expect(screen.queryByText('Ofertas')).toBeNull()
    expect(screen.queryByTestId('shelf-promo')).toBeNull()
    expect(within(screen.getByRole('region', { name: 'CATÁLOGO' })).getAllByTestId(/^card-/).length).toBeGreaterThan(1)
  })
})

describe('/admin/promos/ofertas', () => {
  const rows = [
    draftRow({ code: 'DB1082', status: 'published' }),
    draftRow({ code: 'PK1511', title: 'Pokémon álbum', status: 'published', is_in_promo: true }),
    draftRow({ code: 'VR1149', title: 'Copa 2026', status: 'published', discount_percent: 35 }),
  ]
  const open = async (overrides) => {
    const api = fakeApi({ listAll: vi.fn(async () => structuredClone(rows)), ...overrides })
    renderAdmin('/admin/promos/ofertas', { api })
    await screen.findByRole('heading', { name: 'Campaña de la tienda' }, { timeout: 5000 })
    return api
  }

  it('guarda nombres e interruptores', async () => {
    const api = await open()
    const save = screen.getByRole('button', { name: 'Guardar campaña' })
    expect(save).toBeDisabled()
    const es = screen.getByLabelText('Nombre en español')
    await userEvent.clear(es)
    await userEvent.click(save)
    expect(await screen.findByRole('alert')).toHaveTextContent('Escribe el nombre en los dos idiomas')
    await userEvent.type(es, 'Fiestas Patrias')
    await userEvent.click(screen.getByRole('switch', { name: /Mostrar en la tienda/ }))
    await userEvent.click(screen.getByRole('switch', { name: /Incluir automáticamente/ }))
    await userEvent.click(save)
    expect(await screen.findByText('Campaña guardada.')).toBeInTheDocument()
    expect(api.updatePromoSettings).toHaveBeenCalledWith({
      promo_section_enabled: false, promo_section_title_es: 'Fiestas Patrias', promo_section_title_en: 'Deals', promo_include_discounted: false,
    })
    // sin sumar descuentos, la lista automática se va
    expect(screen.queryByRole('list', { name: /Entran por su descuento/ })).toBeNull()
  })

  it('agrega y quita productos con un clic, sin tocar nada más', async () => {
    const api = await open()
    const chosen = () => screen.getByRole('list', { name: /Agregados a mano/ })
    expect(within(chosen()).getByTestId('promo-PK1511')).toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: /Entran por su descuento/ })).getByTestId('promo-VR1149')).toBeInTheDocument()
    await userEvent.type(screen.getByRole('searchbox'), 'db1082')
    await userEvent.click(screen.getByRole('button', { name: 'Agregar DB1082 a la campaña' }))
    expect(api.setInPromo).toHaveBeenLastCalledWith('id-DB1082', true)
    await waitFor(() => expect(within(chosen()).getByTestId('promo-DB1082')).toBeInTheDocument())
    await userEvent.click(within(chosen()).getByRole('button', { name: 'Quitar PK1511 de la campaña' }))
    expect(api.setInPromo).toHaveBeenLastCalledWith('id-PK1511', false)
    await waitFor(() => expect(within(chosen()).queryByTestId('promo-PK1511')).toBeNull())
    expect(api.saveProduct).not.toHaveBeenCalled()
  })

  it('el interruptor está en Revisión rápida y en el editor, y se guarda como is_in_promo', async () => {
    const api = fakeApi({ listDrafts: vi.fn(async () => [draftRow()]) })
    const review = renderAdmin('/admin/catalogo/revision', { api })
    await userEvent.click(await screen.findByRole('switch', { name: 'Incluir en campaña / Ofertas' }, { timeout: 5000 }))
    await userEvent.click(screen.getByRole('button', { name: 'Aprobar y siguiente' }))
    await waitFor(() => expect(api.publish).toHaveBeenCalled())
    expect(api.publish.mock.calls[0][1]).toMatchObject({ is_in_promo: true })
    review.unmount()

    renderAdmin('/admin/catalogo/productos', { api: fakeApi({ listAll: vi.fn(async () => structuredClone(rows)) }) })
    const row = await screen.findByTestId('row-PK1511', {}, { timeout: 5000 })
    await userEvent.click(within(row).getByRole('button', { name: 'Editar' }))
    expect(within(row).getByRole('switch', { name: 'Incluir en campaña / Ofertas' })).toBeChecked()
    expect(toPatch({ is_in_promo: true })).toEqual({ is_in_promo: true })
  })
})

describe('Migración de la campaña', () => {
  it('schema.sql la incluye tal cual y no toca permisos ni políticas', () => {
    const flat = (f) => readFileSync(f, 'utf8').replace(/--[^\n]*/g, '').replace(/\s+/g, ' ').trim()
    const migration = flat('supabase/migrations/20261220130000_promo_section.sql')
    expect(flat('supabase/schema.sql')).toContain(migration)
    expect(migration).not.toMatch(/policy|grant|revoke|row level security|drop (table|column)/i)
  })
})
