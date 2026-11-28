import { displayPrice } from './productActions.js'
import { useLocale } from '../../lib/locale.jsx'

/** Precio en mono, grande, en azul marino: lo segundo que se ve tras la foto. */
export default function Price({ product, variant = null, size = 'md' }) {
  const { t, money } = useLocale()
  const p = displayPrice(product, variant)
  const big = { sm: 'text-lg', md: 'text-xl sm:text-2xl', lg: 'text-3xl sm:text-4xl' }[size]
  if (p.onRequest) {
    return <p className={`font-mono font-bold leading-tight text-navy ${size === 'lg' ? 'text-2xl' : 'text-base'}`}>{t('product.priceOnRequest')}</p>
  }
  if (p.final == null) return null
  return (
    <p className="flex flex-wrap items-baseline gap-x-2 font-mono leading-none text-navy">
      {p.from && <span className="text-xs font-medium text-muted">{t('product.from')}</span>}
      <span className={`${big} font-bold tracking-tight`}>{money(p.final)}</span>
      {p.list != null && (
        <s className="text-sm text-muted" aria-label={t('product.before', { price: money(p.list) })}>{money(p.list)}</s>
      )}
    </p>
  )
}
