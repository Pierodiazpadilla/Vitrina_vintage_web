// Entrada lazy del panel: el público nunca descarga este chunk (ni tesseract.js).
import { lazy, Suspense, useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AdminSessionProvider } from './auth.js'
import AdminGuard from './AdminGuard.jsx'
import AdminLayout from './AdminLayout.jsx'
import { ADMIN_ICON } from './AdminLogo.jsx'
import LoginPage from './LoginPage.jsx'
import { ADMIN_HOME, REDIRECTS } from './navigation.js'
import LoadingFace from '../catalog/LoadingFace.jsx'

const ReviewQueue = lazy(() => import('./ReviewQueue.jsx'))
const NewProduct = lazy(() => import('./NewProduct.jsx'))
const ProductsAdmin = lazy(() => import('./ProductsAdmin.jsx'))
const BannersAdmin = lazy(() => import('./BannersAdmin.jsx'))
const CourtesiesAdmin = lazy(() => import('./CourtesiesAdmin.jsx'))
const SettingsAdmin = lazy(() => import('./SettingsAdmin.jsx'))
const DhlAdmin = lazy(() => import('./DhlAdmin.jsx'))
const CouponsAdmin = lazy(() => import('./CouponsAdmin.jsx'))
const PromoAdmin = lazy(() => import('./PromoAdmin.jsx'))
const TaxonomyAdmin = lazy(() => import('./TaxonomyAdmin.jsx'))
const CustomersAdmin = lazy(() => import('./CustomersAdmin.jsx'))
const AppearanceAdmin = lazy(() => import('./AppearanceAdmin.jsx'))
const PoliciesAdmin = lazy(() => import('./PoliciesAdmin.jsx'))
const OrdersAdmin = lazy(() => import('./OrdersAdmin.jsx'))

const ICON_ATTRS = { href: ADMIN_ICON, type: 'image/svg+xml', sizes: 'any' }

/** Pestaña del panel: noindex, título y favicon propios; al salir vuelven los de la tienda. */
function useAdminHead() {
  useEffect(() => {
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex, nofollow'
    document.head.appendChild(meta)
    const title = document.title
    document.title = 'Admin · Vitrina Vintage'
    const icon = document.head.querySelector('link[rel="icon"]')
    const store = Object.keys(ICON_ATTRS).map((k) => [k, icon?.getAttribute(k)])
    for (const [k, v] of Object.entries(ICON_ATTRS)) icon?.setAttribute(k, v)
    return () => {
      meta.remove()
      document.title = title
      for (const [k, v] of store) if (v != null) icon.setAttribute(k, v)
    }
  }, [])
}

/** Cambia de ruta sin perder ?parámetros ni #ancla. */
function Redirect({ to }) {
  const { search, hash } = useLocation()
  return <Navigate to={{ pathname: to, search, hash }} replace />
}

/** `session` permite inyectar el estado de sesión en pruebas. */
export default function AdminRoot({ session }) {
  useAdminHead()
  return (
    <AdminSessionProvider value={session}>
      <Routes>
        <Route path="login" element={<LoginPage />} />
        <Route element={<AdminGuard><AdminLayout /></AdminGuard>}>
          <Route index element={<Redirect to={ADMIN_HOME} />} />
          <Route path="pedidos" element={<Suspense fallback={<LoadingFace />}><OrdersAdmin /></Suspense>} />
          <Route path="catalogo/productos" element={<Suspense fallback={<LoadingFace />}><ProductsAdmin /></Suspense>} />
          <Route path="catalogo/nuevo" element={<Suspense fallback={<LoadingFace />}><NewProduct /></Suspense>} />
          <Route path="catalogo/revision" element={<Suspense fallback={<LoadingFace />}><ReviewQueue /></Suspense>} />
          <Route path="catalogo/categorias" element={<Suspense fallback={<LoadingFace />}><TaxonomyAdmin /></Suspense>} />
          <Route path="promos/ofertas" element={<Suspense fallback={<LoadingFace />}><PromoAdmin /></Suspense>} />
          <Route path="promos/cupones" element={<Suspense fallback={<LoadingFace />}><CouponsAdmin /></Suspense>} />
          <Route path="promos/cortesias" element={<Suspense fallback={<LoadingFace />}><CourtesiesAdmin /></Suspense>} />
          <Route path="promos/clientes" element={<Suspense fallback={<LoadingFace />}><CustomersAdmin /></Suspense>} />
          <Route path="diseno/banners" element={<Suspense fallback={<LoadingFace />}><BannersAdmin /></Suspense>} />
          <Route path="diseno/apariencia" element={<Suspense fallback={<LoadingFace />}><AppearanceAdmin /></Suspense>} />
          <Route path="diseno/politicas" element={<Suspense fallback={<LoadingFace />}><PoliciesAdmin /></Suspense>} />
          <Route path="ajustes/envios" element={<Suspense fallback={<LoadingFace />}><DhlAdmin /></Suspense>} />
          <Route path="ajustes/tipo-de-cambio" element={<Suspense fallback={<LoadingFace />}><SettingsAdmin /></Suspense>} />
          {Object.entries(REDIRECTS).map(([from, to]) => <Route key={from} path={from} element={<Redirect to={to} />} />)}
          <Route path="*" element={<Redirect to={ADMIN_HOME} />} />
        </Route>
      </Routes>
    </AdminSessionProvider>
  )
}
