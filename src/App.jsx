import { lazy, Suspense } from 'react'
import { Routes, Route } from 'react-router-dom'
import { CatalogProvider, useCatalog } from './lib/catalogContext.jsx'
import { CartProvider } from './features/cart/cartStore.js'
import { BannersProvider } from './lib/banners.js'
import { DEFAULT_SETTINGS, StoreSettingsProvider } from './lib/storeSettings.js'
import { LocaleProvider } from './lib/locale.jsx'
import Layout from './features/layout/Layout.jsx'
import Home from './pages/Home.jsx'
import ProductPage from './pages/ProductPage.jsx'
import LoadingFace from './features/catalog/LoadingFace.jsx'

const PoliciesPage = lazy(() => import('./features/policies/PoliciesPage.jsx'))
const AdminRoot = lazy(() => import('./features/admin/AdminRoot.jsx'))

function WithCart({ children }) {
  const { products } = useCatalog()
  return <CartProvider products={products}>{children}</CartProvider>
}

/**
 * `catalog` / `banners` / `settings` inyectan datos en pruebas; en la app se cargan de Supabase o de los fixtures.
 * Con catálogo inyectado y sin el resto, no hay banners y el tipo de cambio es el default
 * (las pruebas nunca tocan la red).
 */
export default function App({ catalog, banners, settings }) {
  return (
    <CatalogProvider value={catalog}>
      <BannersProvider value={banners ?? (catalog ? [] : undefined)}>
      <StoreSettingsProvider value={settings ?? (catalog ? DEFAULT_SETTINGS : undefined)}>
      <LocaleProvider>
      <WithCart>
        <Routes>
            <Route path="/admin/*" element={<Suspense fallback={<LoadingFace />}><AdminRoot /></Suspense>} />
            <Route element={<Layout />}>
              <Route index element={<Home />} />
              <Route path="p/:code" element={<ProductPage />} />
              <Route path="politicas" element={<PoliciesPage />} />
              <Route path="*" element={<Home />} />
            </Route>
          </Routes>
      </WithCart>
      </LocaleProvider>
      </StoreSettingsProvider>
      </BannersProvider>
    </CatalogProvider>
  )
}
