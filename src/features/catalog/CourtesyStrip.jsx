// Franja compacta bajo "Explora tu vitrina": lleva a las cortesías y sus condiciones.
// Solo aparece con al menos una cortesía activa (el enlace del footer y la pestaña de políticas están siempre).
// Sin precio de venta: GRATIS con la compra mínima dinámica (store_settings.courtesy_min_purchase_pen).
import { Link } from 'react-router-dom'
import { useCourtesies } from '../../lib/courtesies.js'
import { useLocale } from '../../lib/locale.jsx'
import { useSettings } from '../../lib/storeSettings.js'
import { courtesyMinPen } from '../../shared/courtesies.js'
import { IconArrow } from '../layout/icons.jsx'

export default function CourtesyStrip({ className = '' }) {
  const { t, money } = useLocale()
  const { courtesies } = useCourtesies()
  const minPen = courtesyMinPen(useSettings())
  if (!courtesies.length) return null
  return (
    <div className={className}>
    <Link
      to="/politicas#cortesias"
      data-testid="courtesy-strip"
      className="vv-press flex min-h-[48px] w-full items-center justify-between gap-3 rounded-brand bg-[var(--color-brand-navy)] px-3 py-2 text-[var(--color-brand-white)] sm:px-4"
      style={{ border: '2px solid var(--color-header)' }}
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <span aria-hidden="true" className="hidden shrink-0 font-display text-base sm:inline">^ ^</span>
        <span className="min-w-0">
          <span className="block font-title text-[15px] font-bold leading-tight sm:text-lg">{t('courtesies.strip')}</span>
          <span className="block font-mono text-xs" data-testid="courtesy-strip-min">
            <span className="mr-1.5 rounded-[3px] bg-[var(--color-header)] px-1 font-bold text-[var(--color-brand-navy)]">{t('courtesies.free')}</span>
            {t('courtesies.fromMin', { amount: money(minPen) })}
          </span>
        </span>
      </span>
      <span className="ml-auto inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-[3px] bg-[var(--color-header)] px-2 text-[13px] font-bold text-[var(--color-brand-navy)] sm:px-2.5 sm:text-sm">
        {t('courtesies.stripCta')} <IconArrow dir="right" width="14" height="14" />
      </span>
    </Link>
    </div>
  )
}
