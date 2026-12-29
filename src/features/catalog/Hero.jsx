// Consola portátil 8-bit de la portada: solo para jugar. Va en paralelo con "Explora tu vitrina" en escritorio y
// arriba de ella en móvil. Los minijuegos (features/arcade) se descargan aparte; mientras llegan, un marco con las
// mismas medidas evita que la página salte.
import { Suspense, lazy } from 'react'
import { useLocale } from '../../lib/locale.jsx'

/** Si no bajan (sin señal), la consola lo dice y no se cae la página. */
const Arcade = lazy(() => import('../arcade/Arcade.jsx').catch(() => ({ default: ArcadeUnavailable })))

const CONSOLE_CLASS = 'vv-theme-light mx-auto w-full max-w-[440px] scroll-mt-[7.5rem] rounded-[14px] rounded-br-[40px] bg-primary p-3.5 lg:max-w-none'
const CONSOLE_STYLE = { border: 'var(--border-hard)', boxShadow: '6px 6px 0 var(--color-shadow)' }

/** Las medidas de ArcadeFrame: barra de Vin, marcador, pantalla cuadrada y controles. */
function ArcadePlaceholder({ children }) {
  return (
    <div data-testid="arcade-placeholder">
      <div className="rounded-[8px] rounded-br-[20px] bg-navy p-2.5">
        <div className="mb-1.5 h-9" />
        <div className="mb-2 h-11 lg:h-9" />
        <div className="flex aspect-square w-full flex-col items-center justify-center gap-3 rounded-[3px] bg-card p-4 text-center text-navy">{children}</div>
      </div>
      <div className="mt-3 h-[140px] lg:h-[90px]" />
    </div>
  )
}

function ArcadeLoading() {
  const { t } = useLocale()
  return (
    <ArcadePlaceholder>
      <span role="status" className="font-display text-3xl"><span aria-hidden="true">^<span className="vv-blink">_</span>^</span><span className="sr-only">{t('arcade.loading')}</span></span>
    </ArcadePlaceholder>
  )
}

function ArcadeUnavailable() {
  const { t } = useLocale()
  return (
    <ArcadePlaceholder>
      <p role="alert" className="font-body text-sm">{t('arcade.unavailable')}</p>
      <button type="button" onClick={() => window.location.reload()} className="vv-btn vv-btn-navy">{t('home.retry')}</button>
    </ArcadePlaceholder>
  )
}

export default function Hero({ products = [], className = '' }) {
  const { t } = useLocale()
  return (
    <section aria-label={t('arcade.title')} data-testid="hero" data-mascot-avoid="console" className={`${CONSOLE_CLASS} ${className}`} style={CONSOLE_STYLE}>
      <Suspense fallback={<ArcadeLoading />}>
        <Arcade products={products} />
      </Suspense>
    </section>
  )
}
