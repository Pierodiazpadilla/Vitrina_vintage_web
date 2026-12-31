import { render } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import AdminRoot from '../../src/features/admin/AdminRoot.jsx'
import { AdminApiContext } from '../../src/features/admin/adminApi.js'
import { LocationProbe } from './helpers.jsx'
import { POLICY_IMAGES } from '../fixtures/policyImages.js'

export const adminSession = (status = 'admin') => ({
  status,
  user: status === 'anon' ? null : { id: 'u1', email: 'dueno@example.com' },
  signIn: vi.fn(async () => null),
  signOut: vi.fn(),
})

export function draftRow(overrides = {}) {
  return {
    id: overrides.code ?? 'id',
    code: 'DB1082',
    code_is_temp: false,
    title: 'Dragon Ball Z 3 álbum',
    price: 250,
    discount_percent: 0,
    category: 'dragon-ball',
    is_original: true,
    era: null,
    condition: 'Sellado',
    tags: ['sellado'],
    variants: [],
    editorial: 'Navarrete',
    year: 1999,
    extras: null,
    stock: 1,
    is_preorder: false,
    preorder_eta: null,
    featured_rank: null,
    images: [
      { path: 'products/DB1082/a', full: '/a-full.webp', thumb: '/a-thumb.webp', w: 1, h: 1 },
      { path: 'products/DB1082/b', full: '/b-full.webp', thumb: '/b-thumb.webp', w: 1, h: 1 },
    ],
    status: 'draft',
    raw_ocr_text: '250 soles. Dragon Ball Z 3 álbum (Cod. DB1082)',
    ocr_warnings: [],
    source_files: ['_1 DRAGON BALL/LICENCIADOS/VITRINAdblic (7).jpg'],
    file_hashes: ['m1'],
    ...overrides,
    id: overrides.id ?? `id-${overrides.code ?? 'DB1082'}`,
  }
}

/** Taxonomía de la base (como queda tras la migración de la Fase 1). */
export const BACKGROUNDS = [
  { id: 'bg-navidad', label: 'Fondo Navidad', image_url: '/images/FONDO%20NAVIDAD.webp', is_active: false, is_preset: true },
  { id: 'bg-nieve', label: 'Fondo Nieve', image_url: '/images/FONDO%20NIEVE.webp', is_active: true, is_preset: true },
  { id: 'bg-custom', label: 'Halloween', image_url: 'https://cdn.test/backgrounds/h.webp', is_active: false, is_preset: false },
]

export const TAXONOMY = {
  categories: [
    { id: 'c-db', slug: 'dragon-ball', name_es: 'Dragon Ball', name_en: 'Dragon Ball', sort_order: 10, is_active: true },
    { id: 'c-pk', slug: 'pokemon', name_es: 'Pokémon', name_en: 'Pokémon', sort_order: 20, is_active: true },
    { id: 'c-cz', slug: 'caballeros-del-zodiaco', name_es: 'Caballeros del Zodiaco', name_en: 'Saint Seiya', sort_order: 30, is_active: true },
    { id: 'c-dg', slug: 'digimon', name_es: 'Digimon', name_en: 'Digimon', sort_order: 40, is_active: true },
    { id: 'c-ft', slug: 'futbol', name_es: 'Fútbol', name_en: 'Football', sort_order: 50, is_active: true },
    { id: 'c-va', slug: 'variado', name_es: 'Variados', name_en: 'Assorted', sort_order: 60, is_active: true },
  ],
  subcategories: [
    { id: 's-ella', category_id: 'c-va', slug: 'para-ella', name_es: 'Para ella', name_en: 'For her', sort_order: 10, is_active: true },
    { id: 's-mus', category_id: 'c-va', slug: 'musical', name_es: 'Musical', name_en: 'Music', sort_order: 20, is_active: true },
  ],
  conditions: [
    { id: 'co-nuevo', slug: 'nuevo', name_es: 'Nuevo', name_en: 'New', sort_order: 10 },
    { id: 'co-usado', slug: 'usado', name_es: 'Usado', name_en: 'Used', sort_order: 20 },
  ],
  groups: [
    { id: 'g-cat', slug: 'categoria', name_es: 'Categoría', name_en: 'Category', source: 'category', is_system: true, sort_order: 10, in_panel: true },
    { id: 'g-lic', slug: 'licencia', name_es: 'Licencia (¿Original?)', name_en: 'License', source: 'license', is_system: true, sort_order: 20, in_panel: true },
    { id: 'g-era', slug: 'epoca', name_es: 'Época', name_en: 'Era', source: 'era', is_system: true, sort_order: 30, in_panel: false },
    { id: 'g-anio', slug: 'anio', name_es: 'Año', name_en: 'Year', source: 'year', is_system: true, sort_order: 40, in_panel: true },
    { id: 'g-est', slug: 'estado', name_es: 'Estado', name_en: 'Condition', source: 'tags', is_system: true, sort_order: 50, in_panel: true },
    { id: 'g-com', slug: 'compra', name_es: 'Compra', name_en: 'Purchase', source: 'purchase', is_system: true, sort_order: 60, in_panel: true },
    { id: 'g-pre', slug: 'precio', name_es: 'Precio', name_en: 'Price', source: 'price', is_system: true, sort_order: 70, in_panel: true },
    { id: 'g-tipo', slug: 'tipo', name_es: 'Tipo', name_en: 'Type', source: 'custom', is_system: false, sort_order: 80, in_panel: true },
  ],
  filters: [
    { id: 'f-sellado', filter_group: 'estado', slug: 'sellado', name_es: 'Sellado', name_en: 'Sealed', sort_order: 10, is_active: true },
    { id: 'f-completo', filter_group: 'estado', slug: 'completo', name_es: 'Completo', name_en: 'Complete', sort_order: 20, is_active: true },
    { id: 'f-retro', filter_group: 'epoca', slug: 'retro', name_es: 'Retro', name_en: 'Retro', sort_order: 10, is_active: true },
    { id: 'f-edicion', filter_group: 'licencia', slug: 'edicion', name_es: 'Edición', name_en: 'Edition', sort_order: 30, is_active: true },
    { id: 'f-original', filter_group: 'licencia', slug: 'original', name_es: 'Original', name_en: 'Original', sort_order: 10, is_active: true },
    { id: 'f-sin', filter_group: 'licencia', slug: 'sin-licencia', name_es: 'Sin Licencia', name_en: 'Unlicensed', sort_order: 1, is_active: true },
    { id: 'f-remaster', filter_group: 'licencia', slug: 'remasterizado', name_es: 'Remasterizado', name_en: 'Remastered', sort_order: 20, is_active: true },
    { id: 'f-oculta', filter_group: 'licencia', slug: 'oculta', name_es: 'Oculta', name_en: null, sort_order: 5, is_active: false },
    { id: 'f-holo', filter_group: 'tipo', slug: 'holografico', name_es: 'Holográfico', name_en: 'Holographic', sort_order: 10, is_active: true },
  ],
}

/** TAXONOMY con las editoriales de "Licenciado", rangos, Compra y un grupo propio con subfiltros. */
export const PANEL_TAXONOMY = {
  ...TAXONOMY,
  filters: [
    ...TAXONOMY.filters,
    { id: 'f-lic', filter_group: 'licencia', slug: 'licenciado', name_es: 'Licenciado', name_en: 'Licensed', sort_order: 40, is_active: true },
    { id: 'f-nav', filter_group: 'licencia', parent_id: 'f-lic', slug: 'licenciado-navarrete', name_es: 'Navarrete', name_en: null, sort_order: 10, is_active: true, in_panel: true },
    { id: 'f-pan', filter_group: 'licencia', parent_id: 'f-lic', slug: 'licenciado-panini', name_es: 'Panini', name_en: null, sort_order: 20, is_active: true, in_panel: true },
    { id: 'f-90', filter_group: 'anio', slug: '1990-1999', name_es: '1990–1999', name_en: null, sort_order: 10, is_active: true, range_min: 1990, range_max: 1999, in_panel: true },
    { id: 'f-2020', filter_group: 'anio', slug: '2020', name_es: '2020+', name_en: null, sort_order: 20, is_active: true, range_min: 2020, range_max: null, in_panel: true },
    { id: 'f-pre', filter_group: 'compra', slug: 'preventas', name_es: 'Solo preventas', name_en: null, sort_order: 10, is_active: true, in_panel: true },
    { id: 'f-ofe', filter_group: 'compra', slug: 'ofertas', name_es: 'Ofertas', name_en: null, sort_order: 20, is_active: true, in_panel: true },
    { id: 'f-holo-oro', filter_group: 'tipo', parent_id: 'f-holo', slug: 'holografico-oro', name_es: 'Oro', name_en: null, sort_order: 10, is_active: true, in_panel: true },
  ],
}

export function fakeApi(overrides = {}) {
  return {
    listDrafts: vi.fn(async () => []),
    countDrafts: vi.fn(async () => 0),
    listOrders: vi.fn(async () => []),
    listAll: vi.fn(async () => []),
    saveProduct: vi.fn(async (id, patch) => ({ id, ...patch })),
    generateProductCode: vi.fn(async () => '10000007'),
    createProduct: vi.fn(async (form, status) => ({ id: 'new', ...form, status })),
    publish: vi.fn(async (id, p) => ({ ...p, id, status: 'published' })),
    hide: vi.fn(async (id) => ({ id, status: 'hidden' })),
    markSold: vi.fn(),
    decrementStock: vi.fn(),
    restock: vi.fn(),
    setFeatured: vi.fn(),
    deleteProduct: vi.fn(async () => undefined),
    uploadImages: vi.fn(async () => [{ path: 'p', full: '/f.webp', thumb: '/t.webp', w: 1, h: 1 }]),
    findDuplicates: vi.fn(async () => []),
    appendImages: vi.fn(async (row) => row),
    removeImageFiles: vi.fn(async () => undefined),
    listBanners: vi.fn(async () => []),
    createBanner: vi.fn(async (form) => ({ id: 'b-new', image_url: '/b.webp', ...form })),
    updateBanner: vi.fn(async (id, patch) => ({ id, image_url: '/b.webp', ...patch })),
    deleteBanner: vi.fn(async () => undefined),
    reorderBanners: vi.fn(async () => undefined),
    listPopups: vi.fn(async () => []),
    createPopup: vi.fn(async (form) => ({ id: 'pop-new', image_url: '/pop.webp', ...form })),
    updatePopup: vi.fn(async (id, form) => ({ id, image_url: '/pop.webp', ...form })),
    deletePopup: vi.fn(async () => undefined),
    listCourtesies: vi.fn(async () => []),
    createCourtesy: vi.fn(async (form) => ({ id: 'c-new', image_url: null, product: null, ...form })),
    updateCourtesy: vi.fn(async (courtesy, form) => ({ ...courtesy, ...form })),
    deleteCourtesy: vi.fn(async () => undefined),
    reorderCourtesies: vi.fn(async () => undefined),
    updateCourtesyMin: vi.fn(async (value) => ({ id: 1, courtesy_min_purchase_pen: Number(value) })),
    getSettings: vi.fn(async () => ({ id: 1, usd_exchange_rate: '3.7500', updated_at: '2026-11-28T12:00:00Z' })),
    updateExchangeRate: vi.fn(async (rate) => ({ id: 1, usd_exchange_rate: Number(rate), updated_at: '2026-11-28T13:00:00Z' })),
    updatePromoSettings: vi.fn(async (form) => ({ id: 1, ...form })),
    setInPromo: vi.fn(async (id, on) => ({ id, is_in_promo: on })),
    updateMascotVariant: vi.fn(async (v) => ({ id: 1, mascot_variant: v })),
    listBackgrounds: vi.fn(async () => structuredClone(BACKGROUNDS)),
    createBackground: vi.fn(async (file, label) => ({ id: 'bg-new', label: label || 'Nuevo', image_url: 'https://cdn.test/backgrounds/new.webp', is_active: false, is_preset: false })),
    activateBackground: vi.fn(async (id) => structuredClone(BACKGROUNDS).map((b) => ({ ...b, is_active: b.id === id }))),
    deleteBackground: vi.fn(async () => undefined),
    listPolicyImages: vi.fn(async () => structuredClone(POLICY_IMAGES)),
    createPolicyImage: vi.fn(async (form) => ({ id: 'p-new', image_url: 'https://cdn.test/politicas/new.webp', is_preset: false, ...form })),
    updatePolicyImage: vi.fn(async (row, form, file) => ({ ...row, ...form, ...(file ? { image_url: 'https://cdn.test/politicas/new.webp', is_preset: false } : {}) })),
    deletePolicyImage: vi.fn(async () => undefined),
    reorderPolicyImages: vi.fn(async () => undefined),
    listFilterUsage: vi.fn(async () => []),
    listTaxonomy: vi.fn(async () => structuredClone(TAXONOMY)),
    createTaxon: vi.fn(async (kind, form) => ({ id: `new-${kind}`, ...form })),
    updateTaxon: vi.fn(async (kind, id, form) => ({ id, ...form })),
    setTaxonFields: vi.fn(async (kind, id, patch) => ({ id, ...patch })),
    deleteTaxon: vi.fn(async () => undefined),
    uploadCategoryImage: vi.fn(async (category) => ({ ...category, image_url: `https://cdn.test/storage/v1/object/public/catalog/categories/${category.slug}-1.webp` })),
    removeCategoryImage: vi.fn(async (category) => ({ ...category, image_url: null })),
    ...overrides,
  }
}

export function renderAdmin(path, { session = adminSession(), api = fakeApi() } = {}) {
  const utils = render(
    <MemoryRouter initialEntries={[path]}>
      <AdminApiContext.Provider value={api}>
        <Routes>
          <Route path="/admin/*" element={<AdminRoot session={session} />} />
        </Routes>
      </AdminApiContext.Provider>
      <LocationProbe />
    </MemoryRouter>,
  )
  return { ...utils, api, session }
}
