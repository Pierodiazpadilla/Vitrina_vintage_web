// Barra de cortesías dentro de "Explora tu vitrina" (entre el título y las tarjetas): lleva a sus condiciones.
// Solo aparece con al menos una cortesía activa (el enlace del footer y la pestaña de políticas están siempre).
// El monto es la compra mínima dinámica (store_settings.courtesy_min_purchase_pen): en español, en soles;
// en inglés, en dólares enteros hacia arriba con el tipo de cambio de /admin (sin importar la moneda elegida).
// Animaciones (.vv-courtesy-* en index.css): solo con prefers-reduced-motion: no-preference y sin mover el layout.
import { Link } from 'react-router-dom'
import { useCourtesies } from '../../lib/courtesies.js'
import { useLocale } from '../../lib/locale.jsx'
import { useSettings } from '../../lib/storeSettings.js'
import { courtesyMinPen } from '../../shared/courtesies.js'
import { toUsdCeil } from '../../shared/currency.js'
import { IconArrow, IconGift } from '../layout/icons.jsx'

/** 40 → "40"; 55.5 → "55.50". */
const soles = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(2))

export default function CourtesyStrip({ className = '' }) {
  const { t, lang, rate } = useLocale()
  const { courtesies } = useCourtesies()
  const minPen = courtesyMinPen(useSettings())
  if (!courtesies.length) return null
  const amount = lang === 'en' ? String(toUsdCeil(minPen, rate)) : soles(minPen)
  // La frase es una sola en i18n; aquí solo se resalta la palabra GRATIS / FREE que ya contiene
  const free = t('courtesies.free')
  const [before, after] = t('courtesies.strip', { amount }).split(free)
  return (
    <div className={className}>
      <Link
        to="/politicas#cortesias"
        data-testid="courtesy-strip"
        className="vv-press vv-courtesy flex w-full flex-col gap-2.5 rounded-brand px-3 py-3 sm:min-h-[56px] sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-4 sm:py-2"
      >
        <span className="flex min-w-0 items-center gap-3">
          <span aria-hidden="true" className="vv-courtesy-gift" data-testid="courtesy-gift"><IconGift width="20" height="20" /></span>
          <span className="min-w-0 font-title text-base font-bold leading-snug sm:text-lg" data-testid="courtesy-strip-text">
            {before}
            {after !== undefined && <><mark className="vv-courtesy-free">{free}</mark>{after}</>}
          </span>
        </span>
        <span className="vv-courtesy-cta" data-mascot-avoid data-testid="courtesy-strip-cta">
          {t('courtesies.stripCta')} <IconArrow dir="right" width="14" height="14" />
        </span>
      </Link>
    </div>
  )
}
