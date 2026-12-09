// Botón principal de un producto en la tienda: "COLECCIONAR". Al agregarlo se convierte en un contador
// inline (− | cantidad | +) que respeta el stock; si la cantidad vuelve a 0 reaparece "COLECCIONAR".
// Lo usan la tarjeta del catálogo, los estantes, la consola "Nuevos ingresos" y la ficha (modal y página).
import { Link } from 'react-router-dom'
import { useCart } from '../cart/cartStore.js'
import { maxQty } from '../../shared/pricing.js'
import { buyState } from './productActions.js'
import { useLocale } from '../../lib/locale.jsx'
import { useQuickViewLink } from '../../lib/quickView.js'
import { IconBag } from '../layout/icons.jsx'

/** Cantidad de un producto (y versión) en la lista de pedido. */
export function useLineQty(product, variant = null) {
  const { lines } = useCart()
  return lines.find((l) => l.code === product.code && (l.variant ?? null) === (variant ?? null))?.qty ?? 0
}

/**
 * Contador inline − | n | +. Restar a 0 quita el producto de la lista; sumar se detiene en el stock.
 * @param {{ product: object, variant?: string|null, qty: number, className?: string }} props
 */
export function QtyStepper({ product, variant = null, qty, className = '' }) {
  const { add, setQty } = useCart()
  const { t, text } = useLocale()
  const max = maxQty(product)
  const atMax = qty >= max
  return (
    <div
      role="group"
      aria-label={t('card.qtyGroup', { title: text(product, 'title') })}
      data-testid={`stepper-${product.code}`}
      className={`vv-stepper ${className}`}
    >
      <button type="button" onClick={() => setQty(product.code, variant, qty - 1)} aria-label={t('cart.less')}>
        <span aria-hidden="true">−</span>
      </button>
      <span className="vv-stepper-qty" aria-live="polite" aria-atomic="true">
        <span className="sr-only">{t('card.qtyNow')} </span>{qty}
      </span>
      <button
        type="button"
        onClick={() => add(product, variant)}
        disabled={atMax}
        aria-label={t('cart.more')}
        title={atMax ? t('card.maxStock') : undefined}
      >
        <span aria-hidden="true">+</span>
      </button>
    </div>
  )
}

/**
 * @param {{ product: object, className?: string, variantClass?: string, compact?: boolean }} props
 *   className: tamaño/forma; variantClass reemplaza el relleno primario (p. ej. el botón 3D de la consola);
 *   compact: tarjetas angostas del catálogo (sin ícono y "Próximamente" en vez de "Precio por confirmar")
 *   stepperClass: tamaño del contador cuando el producto ya está en la lista
 */
export default function CartButton({ product, className = '', variantClass = 'vv-btn-primary', compact = false, stepperClass = 'w-full' }) {
  const { add } = useCart()
  const { t } = useLocale()
  const quickView = useQuickViewLink()
  const qty = useLineQty(product)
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
  if (qty > 0) return <QtyStepper product={product} qty={qty} className={stepperClass} />
  return (
    <button type="button" onClick={() => add(product)} className={`${base} ${variantClass}`}>
      {!compact && <IconBag width="18" height="18" className="shrink-0" aria-hidden="true" />}
      <span className="truncate">{t('card.collect')}</span>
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
