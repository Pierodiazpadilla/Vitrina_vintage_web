import { displayPrice } from './productActions.js'
import { useLocale } from '../../lib/locale.jsx'

/** Precio en mono, grande, en azul marino: lo segundo que se ve tras la foto. El tachado va al lado (o debajo si no cabe). */
export default function Price({ product, variant = null, size = 'md' }) {
  const { t, money } = useLocale()
  const p = displayPrice(product, variant)
  const big = {
    sm: 'text-lg',
    md: 'text-xl sm:text-2xl',
    lg: 'text-3xl sm:text-4xl',
    card: 'text-xl sm:text-2xl lg:text-xl xl:text-2xl', // a 1024 px (4 columnas + filtros) vuelve al de celular para no salirse
  }[size]
  if (p.onRequest) {
    return <p className={`font-mono font-bold leading-tight text-navy ${size === 'lg' ? 'text-2xl' : 'text-base'}`}>{t('product.priceOnRequest')}</p>
  }
  if (p.final == null) return null
  const from = p.from && <span className="text-xs font-medium text-muted">{t('product.from')}</span>
  const final = <span className={`notranslate ${big} whitespace-nowrap font-bold tracking-tight`} translate="no">{money(p.final)}</span>
  const list = p.list != null && (
    <s className="notranslate text-sm text-muted" translate="no" aria-label={t('product.before', { price: money(p.list) })}>{money(p.list)}</s>
  )
  return (
    <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 font-mono leading-none text-navy" data-testid="price">
      {from}
      {final}
      {list}
    </p>
  )
}
