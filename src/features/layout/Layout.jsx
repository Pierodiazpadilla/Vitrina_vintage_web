import { lazy, Suspense, useEffect, useRef } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { useCart } from '../cart/cartStore.js'
import Navbar from './Navbar.jsx'
import Footer from './Footer.jsx'
import FloatingMascot from './FloatingMascot.jsx'
import QuickView from '../product/QuickView.jsx'
import { useQuickView } from '../../lib/quickView.js'
import { useCatalog } from '../../lib/catalogContext.jsx'
import LoadingFace from '../catalog/LoadingFace.jsx'
import { useLocale } from '../../lib/locale.jsx'

const CartPanel = lazy(() => import('../cart/CartPanel.jsx'))

export default function Layout() {
  const { pathname, hash } = useLocation()
  const { panelOpen } = useCart()
  const { t } = useLocale()
  const { products } = useCatalog()
  const quick = useQuickView()
  const quickProduct = quick.code ? products.find((p) => p.code === quick.code) : null

  // Con #ancla, a esa sección; al cambiar de página sin ancla, arriba.
  // Cambiar solo los filtros (?…) no mueve la página.
  const lastPath = useRef(pathname)
  useEffect(() => {
    if (hash) {
      const el = document.getElementById(decodeURIComponent(hash.slice(1)))
      if (el) {
        el.scrollIntoView?.({ block: 'start' })
        lastPath.current = pathname
        return
      }
    }
    if (lastPath.current !== pathname) window.scrollTo?.(0, 0)
    lastPath.current = pathname
  }, [pathname, hash])

  return (
    <>
      <a href="#contenido" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:bg-card focus:p-2">
        {t('layout.skip')}
      </a>
      <Navbar />
      {/* isolate: el patrón de puntos (z -1) queda detrás del Hero y las tarjetas, pero sobre el fondo */}
      <main id="contenido" className="relative isolate">
        <div className="vv-dots" aria-hidden="true"><span /><span /></div>
        <Suspense fallback={<LoadingFace />}>
          <Outlet />
        </Suspense>
      </main>
      <Footer />
      <FloatingMascot />
      {quickProduct && !panelOpen && <QuickView key={quickProduct.code} product={quickProduct} onClose={quick.close} />}
      {panelOpen && (
        <Suspense fallback={null}>
          <CartPanel />
        </Suspense>
      )}
    </>
  )
}
