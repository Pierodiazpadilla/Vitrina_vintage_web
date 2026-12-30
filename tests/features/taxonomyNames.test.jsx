// Los nombres del gestor de /admin (categorías, subcategorías y licencias) se muestran tal como están escritos.
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from './helpers.jsx'
import { fakeApi, renderAdmin } from './adminHelpers.jsx'
import { CATEGORIES_CACHE_KEY, CategoriesProvider, useCategoryList } from '../../src/lib/categories.js'
import { FILTER_PANEL_CACHE_KEY, FilterPanelProvider, useLicenseFilters } from '../../src/lib/filterPanel.js'
import { notifyTaxonomyChanged } from '../../src/lib/taxonomyRefresh.js'
import { PRODUCTS } from '../fixtures/products.js'

const db = vi.hoisted(() => ({ categories: [], catalog_filters: [], filter_groups: [] }))
vi.mock('../../src/lib/supabase.js', () => ({
  supabase: {
    from: (table) => {
      const chain = new Proxy({}, { get: (_t, prop) => (prop === 'then' ? (ok, ko) => Promise.resolve({ data: db[table] ?? [], error: null }).then(ok, ko) : () => chain) })
      return chain
    },
  },
}))

const cat = (slug, name_es, sort_order, subcategories = [], name_en = null) => ({ id: slug, slug, name_es, name_en, sort_order, is_active: true, subcategories })
const CATEGORIES = [
  cat('caballeros-del-zodiaco', 'CABALLEROS DEL ZODIACO', 10, [], 'SAINT SEIYA'),
  cat('dragon-ball', 'DRAGON BALL', 20),
  cat('variado', 'vARIADOS', 30, [{ id: 's1', slug: 'musicales', name_es: 'MUSICALES y más', sort_order: 1, is_active: true }]),
]
const GROUP = { slug: 'licencia', name_es: 'Edición', source: 'license', is_system: true, sort_order: 1, in_panel: true }
afterEach(() => localStorage.clear())

const categoryGroup = () => within(within(screen.getByRole('complementary')).getByRole('group', { name: 'Categorías' }))

describe('Nombres del gestor en la tienda', () => {
  it('filtro lateral: texto exacto, orden del gestor, subcategorías y chip activo', async () => {
    renderApp('/', { categories: CATEGORIES })
    const boxes = categoryGroup().getAllByRole('checkbox').map((b) => b.closest('label').textContent.replace(/[\s()\d]+$/, ''))
    expect(boxes).toEqual(['CABALLEROS DEL ZODIACO', 'DRAGON BALL', 'vARIADOS', 'MUSICALES y más'])
    expect(categoryGroup().queryByText('Dragon Ball')).toBeNull()
    expect(screen.getByRole('list', { name: /vARIADOS/ })).toBeInTheDocument()
    await userEvent.click(categoryGroup().getByRole('checkbox', { name: /DRAGON BALL/ }))
    expect(screen.getByRole('button', { name: /DRAGON BALL/ })).toBeInTheDocument()
  })

  it('menú Colecciones y "Explora tu Vitrina" usan el mismo nombre; el menú móvil no fuerza mayúsculas', async () => {
    renderApp('/', { categories: CATEGORIES })
    expect(within(screen.getByTestId('tile-dragon-ball')).getByRole('link', { name: 'DRAGON BALL' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Abrir menú' }))
    const link = within(document.getElementById('mobile-menu')).getByRole('link', { name: 'vARIADOS' })
    expect(link).not.toHaveClass('uppercase')
  })

  it('ficha del producto: categoría y licencia del gestor', () => {
    const product = PRODUCTS.find((p) => p.status === 'published' && p.category === 'dragon-ball')
    renderApp(`/p/${product.code}`, {
      products: [{ ...product, license_type: 'remasterizado' }],
      categories: CATEGORIES,
      // aunque la opción y su grupo estén ocultos en el panel lateral
      filterPanel: {
        groups: [{ ...GROUP, name_es: 'eDICIÓN', in_panel: false }],
        filters: [{ id: 'l', filter_group: 'licencia', slug: 'remasterizado', name_es: 'REMASTERIZADO hd', sort_order: 1, is_active: true, in_panel: false }],
      },
    })
    expect(screen.getAllByText('DRAGON BALL').length).toBeGreaterThan(0)
    expect(screen.getAllByText('REMASTERIZADO hd').length).toBeGreaterThan(0)
    expect(screen.getByText('eDICIÓN')).toBeInTheDocument()
    expect(document.body.textContent).not.toContain('valor anterior')
  })
})

describe('Cambios del gestor sin recargar', () => {
  function Names() {
    return <p data-testid="names">{[...useCategoryList(), ...useLicenseFilters()].map((r) => r.name_es).join('|')}</p>
  }
  const license = (name_es) => [{ id: 'l', filter_group: 'licencia', slug: 'original', name_es, sort_order: 1, is_active: true }]

  it('tras guardar se vuelve a leer la base; otra pestaña se entera por el caché', async () => {
    Object.assign(db, { categories: [cat('digimon', 'Digimon', 1)], catalog_filters: license('Original'), filter_groups: [GROUP] })
    render(<CategoriesProvider><FilterPanelProvider><Names /></FilterPanelProvider></CategoriesProvider>)
    await waitFor(() => expect(screen.getByTestId('names')).toHaveTextContent('Digimon|Original'))

    Object.assign(db, { categories: [cat('digimon', 'DIGIMON', 1)], catalog_filters: license('ORIGINAL') })
    act(() => notifyTaxonomyChanged())
    await waitFor(() => expect(screen.getByTestId('names')).toHaveTextContent('DIGIMON|ORIGINAL'))

    for (const [key, rows] of [[CATEGORIES_CACHE_KEY, [cat('digimon', 'Digi MON', 1)]], [FILTER_PANEL_CACHE_KEY, { groups: [GROUP], filters: license('OriginaL') }]]) {
      localStorage.setItem(key, JSON.stringify(rows))
      act(() => { window.dispatchEvent(new StorageEvent('storage', { key, newValue: localStorage.getItem(key) })) })
    }
    expect(screen.getByTestId('names')).toHaveTextContent('Digi MON|OriginaL')
  })

  it('el slug queda bloqueado al editar y libre al crear', async () => {
    renderAdmin('/admin/catalogo/categorias', { api: fakeApi() })
    const row = within(await screen.findByTestId('taxon-futbol', {}, { timeout: 5000 }))
    await userEvent.click(row.getByRole('button', { name: 'Editar' }))
    expect(row.getByRole('textbox', { name: /^Slug/ })).toHaveAttribute('readonly')
    expect(row.getByText(/se actualizan solos en toda la tienda/)).toBeInTheDocument()
    expect(within(screen.getByRole('form', { name: 'Nueva categoría' })).getByRole('textbox', { name: /^Slug/ })).not.toHaveAttribute('readonly')
  })
})
