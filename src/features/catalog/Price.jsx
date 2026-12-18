import { displayPrice } from './productActions.js'
import { useLocale } from '../../lib/locale.jsx'

/**
 * Precio en mono, grande, en azul marino: lo segundo que se ve tras la foto.
 * stacked (tarjetas): "desde" y el precio tachado van siempre en su propia línea, arriba del precio, para que
 * todas las tarjetas midan igual con o sin descuento.
 */
export default function Price({ product, variant = null, size = 'md', stacked = false }) {
  const { t, money } = useLocale()
  const p = displayPrice(product, variant)
  // En las tarjetas, a 1024 px (4 columnas + filtros) el precio vuelve al tamaño de celular para no salirse
  const big = stacked ? 'text-xl sm:text-2xl lg:text-xl xl:text-2xl' : { sm: 'text-lg', md: 'text-xl sm:text-2xl', lg: 'text-3xl sm:text-4xl' }[size]
  if (p.onRequest) {
    return <p className={`font-mono font-bold leading-tight text-navy ${size === 'lg' ? 'text-2xl' : 'text-base'}`}>{t('product.priceOnRequest')}</p>
  }
  if (p.final == null) return null
  const from = p.from && <span className="text-xs font-medium text-muted">{t('product.from')}</span>
  const final = <span className={`notranslate ${big} whitespace-nowrap font-bold tracking-tight`} translate="no">{money(p.final)}</span>
  const list = p.list != null && (
    <s className="notranslate text-sm text-muted" translate="no" aria-label={t('product.before', { price: money(p.list) })}>{money(p.list)}</s>
  )
  if (stacked) {
    return (
      <p className="font-mono leading-none text-navy" data-testid="price">
        {(from || list) && <span className="flex h-5 items-baseline gap-x-2 whitespace-nowrap">{from}{list}</span>}
        {final}
      </p>
    )
  }
  return (
    <p className="flex flex-wrap items-baseline gap-x-2 font-mono leading-none text-navy" data-testid="price">
      {from}
      {final}
      {list}
    </p>
  )
}
