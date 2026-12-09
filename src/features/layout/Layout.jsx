import { lazy, Suspense, useEffect, useRef } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { useCart } from '../cart/cartStore.js'
import Navbar from './Navbar.jsx'
import Footer from './Footer.jsx'
import FloatingMascot from './FloatingMascot.jsx'
import LoadingFace from '../catalog/LoadingFace.jsx'
import { useLocale } from '../../lib/locale.jsx'
import { useSettings } from '../../lib/storeSettings.js'

const CartPanel = lazy(() => import('../cart/CartPanel.jsx'))

export default function Layout() {
  const { pathname, hash } = useLocation()
  const { panelOpen } = useCart()
  const { t } = useLocale()
  const { background_image_url: background } = useSettings()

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
      {/* Imagen de fondo global elegida en /admin/configuracion (fija detrás de todo el contenido) */}
      {background && (
        <div
          aria-hidden="true"
          data-testid="site-background"
          className="vv-site-bg pointer-events-none fixed inset-0 -z-10 bg-cover bg-center"
          // Velo del color de fondo sobre la imagen: los títulos y textos sueltos se siguen leyendo
          style={{
            backgroundImage: `linear-gradient(var(--vv-bg-veil), var(--vv-bg-veil)), url(${JSON.stringify(background)})`,
          }}
        />
      )}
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
      {panelOpen && (
        <Suspense fallback={null}>
          <CartPanel />
        </Suspense>
      )}
    </>
  )
}
