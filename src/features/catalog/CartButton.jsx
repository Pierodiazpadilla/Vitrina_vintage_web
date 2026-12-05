// Botón principal de un producto en la tienda: "Agregar al carrito" (o su estado). Lo usan tarjeta y consola.
import { Link } from 'react-router-dom'
import { useCart } from '../cart/cartStore.js'
import { buyState } from './productActions.js'
import { useLocale } from '../../lib/locale.jsx'
import { useQuickViewLink } from '../../lib/quickView.js'
import { IconBag } from '../layout/icons.jsx'

/**
 * @param {{ product: object, className?: string, variantClass?: string, compact?: boolean }} props
 *   className: tamaño/forma; variantClass reemplaza el relleno primario (p. ej. el botón 3D de la consola);
 *   compact: tarjetas angostas del catálogo (sin ícono y "Próximamente" en vez de "Precio por confirmar")
 *   tight: en pantallas de menos de 380 px se lee "Agregar" (el nombre accesible sigue completo)
 */
export default function CartButton({ product, className = '', variantClass = 'vv-btn-primary', compact = false, tight = false }) {
  const { add, lines, openPanel } = useCart()
  const { t } = useLocale()
  const quickView = useQuickViewLink()
  const state = buyState(product)
  const base = `vv-btn min-w-0 whitespace-nowrap ${className}`

  if (state === 'sold' || state === 'pending') {
    return (
      <button type="button" disabled className={base}>
        <span className="truncate">{state === 'sold' ? t('card.soldOut') : t(compact ? 'card.comingSoon' : 'card.pricePending')}</span>
      </button>
    )
  }
  if (state === 'choose') {
    return (
      <Link to={`/p/${product.code.toLowerCase()}`} {...quickView(product.code)} className={`${base} ${variantClass}`}>
        <span className="truncate">{t('card.chooseVersion')}</span>
      </Link>
    )
  }
  if (lines.some((l) => l.code === product.code)) {
    return (
      <button type="button" onClick={openPanel} className={`${base} vv-btn-ghost`}>
        <span className="truncate">{t('card.inCart')}</span>
      </button>
    )
  }
  return (
    <button type="button" onClick={() => add(product)} aria-label={tight ? t('card.addToCart') : undefined} className={`${base} ${variantClass}`}>
      {!compact && <IconBag width="18" height="18" className="shrink-0" aria-hidden="true" />}
      {tight && <span className="truncate min-[380px]:hidden" aria-hidden="true">{t('card.addShort')}</span>}
      <span className={tight ? 'hidden truncate min-[380px]:inline' : 'truncate'}>{t('card.addToCart')}</span>
    </button>
  )
}

/** Acción secundaria: abre la vista rápida (o la ficha, con clic medio / sin JS). */
export function DetailsLink({ product, className = '' }) {
  const { t } = useLocale()
  const quickView = useQuickViewLink()
  return (
    <Link
      to={`/p/${product.code.toLowerCase()}`}
      {...quickView(product.code)}
      className={`vv-btn vv-btn-ghost min-w-0 whitespace-nowrap ${className}`}
    >
      <span className="truncate">{t('card.details')}</span>
    </Link>
  )
}
