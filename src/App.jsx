import { lazy, Suspense } from 'react'
import { Routes, Route, useLocation } from 'react-router-dom'
import { CatalogProvider, useCatalog } from './lib/catalogContext.jsx'
import { CartProvider, useCart } from './features/cart/cartStore.js'
import { BannersProvider } from './lib/banners.js'
import { DEFAULT_SETTINGS, StoreSettingsProvider } from './lib/storeSettings.js'
import { CategoriesProvider, defaultCategories } from './lib/categories.js'
import { FilterPanelProvider } from './lib/filterPanel.js'
import { ConditionsProvider } from './lib/conditions.js'
import { DEFAULT_CONDITIONS } from './shared/condition.js'
import { LocaleProvider } from './lib/locale.jsx'
import { ThemeProvider } from './lib/theme.jsx'
import { DhlRatesProvider } from './lib/dhlRates.js'
import { CourtesiesProvider } from './lib/courtesies.js'
import { PolicyImagesProvider } from './lib/policyImages.js'
import { CustomerProvider, staticCustomer } from './lib/customer.jsx'
import { WishlistProvider } from './lib/wishlist.jsx'
import Layout from './features/layout/Layout.jsx'
import Home from './pages/Home.jsx'
import ProductPage from './pages/ProductPage.jsx'
import LoadingFace from './features/catalog/LoadingFace.jsx'
import QuickView from './features/product/QuickView.jsx'
import SitePopup from './features/popup/SitePopup.jsx'
import { useQuickView } from './lib/quickView.js'

const PoliciesPage = lazy(() => import('./features/policies/PoliciesPage.jsx'))
const AccountPage = lazy(() => import('./features/account/AccountPage.jsx'))
const FavoritesPage = lazy(() => import('./features/wishlist/FavoritesPage.jsx'))
const AdminRoot = lazy(() => import('./features/admin/AdminRoot.jsx'))

/** Ficha en modal sobre la página de fondo, cuando la URL es /p/:code y se llegó desde la tienda. */
function QuickViewHost() {
  const { products } = useCatalog()
  const { panelOpen } = useCart()
  const quick = useQuickView()
  if (!quick.code || panelOpen) return null
  const wanted = quick.code.toUpperCase()
  const product = products.find((p) => p.code.toUpperCase() === wanted)
  return product ? <QuickView product={product} onClose={quick.close} /> : null
}

function WithCart({ children }) {
  const { products } = useCatalog()
  return <CartProvider products={products}>{children}</CartProvider>
}

/**
 * `catalog` / `banners` / `settings` / `categories` / `customer` / `dhlRates` / `wishlist` / `courtesies` / `filterPanel` / `conditions` / `popup` inyectan datos en pruebas; en la app se cargan de Supabase.
 * Con catálogo inyectado y sin el resto, no hay banners, el tipo de cambio es el default y no hay sesión de cliente
 * (las pruebas nunca tocan la red).
 */
export default function App({ catalog, banners, settings, categories, customer, dhlRates, wishlist, courtesies, policyImages, filterPanel, conditions, popup }) {
  const location = useLocation()
  // Con la vista rápida abierta, las rutas siguen mostrando la página de fondo (catálogo, filtros, scroll)
  const background = location.state?.background
  return (
    <ThemeProvider>
    <CatalogProvider value={catalog}>
      <BannersProvider value={banners ?? (catalog ? [] : undefined)}>
      <StoreSettingsProvider value={settings ?? (catalog ? DEFAULT_SETTINGS : undefined)}>
      <CategoriesProvider value={categories ?? (catalog ? defaultCategories() : undefined)}>
      <FilterPanelProvider value={filterPanel ?? (catalog ? {} : undefined)}>
      <ConditionsProvider value={conditions ?? (catalog ? DEFAULT_CONDITIONS : undefined)}>
      <LocaleProvider>
      <CustomerProvider value={customer ?? (catalog ? staticCustomer() : undefined)}>
      {/* favoritos: con catálogo inyectado y sin API, se guardan solo en el navegador (sin red) */}
      <WishlistProvider api={wishlist !== undefined ? wishlist : catalog ? null : undefined}>
      <DhlRatesProvider value={dhlRates ?? (catalog ? [] : undefined)}>
      <CourtesiesProvider value={courtesies ?? (catalog ? [] : undefined)}>
      <PolicyImagesProvider value={policyImages ?? (catalog ? [] : undefined)}>
      <WithCart>
        <Routes location={background ?? location}>
            <Route path="/admin/*" element={<Suspense fallback={<LoadingFace />}><AdminRoot /></Suspense>} />
            <Route element={<Layout />}>
              <Route index element={<Home />} />
              <Route path="p/:code" element={<ProductPage />} />
              <Route path="politicas" element={<PoliciesPage />} />
              <Route path="cuenta" element={<AccountPage />} />
              <Route path="favoritos" element={<FavoritesPage />} />
              <Route path="*" element={<Home />} />
            </Route>
          </Routes>
        <QuickViewHost />
        <SitePopup value={popup ?? (catalog ? null : undefined)} />
      </WithCart>
      </PolicyImagesProvider>
      </CourtesiesProvider>
      </DhlRatesProvider>
      </WishlistProvider>
      </CustomerProvider>
      </LocaleProvider>
      </ConditionsProvider>
      </FilterPanelProvider>
      </CategoriesProvider>
      </StoreSettingsProvider>
      </BannersProvider>
    </CatalogProvider>
    </ThemeProvider>
  )
}
