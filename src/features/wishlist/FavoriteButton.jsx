// Botón estrella (⭐) para marcar un producto como favorito. Va sobre la foto de la tarjeta, en la pantalla de la
// consola y en la ficha. stopPropagation + preventDefault: marcar nunca abre la ficha ni sigue el enlace de abajo.
import { useLocale } from '../../lib/locale.jsx'
import { useWishlist } from '../../lib/wishlist.jsx'
import { IconStar } from '../layout/icons.jsx'

/**
 * @param {{ product: object, withLabel?: boolean, className?: string }} props
 *   withLabel: botón con texto ("Guardar en favoritos" / "En favoritos") para la ficha; si no, solo el ícono.
 */
export default function FavoriteButton({ product, withLabel = false, className = '' }) {
  const { t, text } = useLocale()
  const { has, toggle } = useWishlist()
  if (!product?.id) return null
  const on = has(product.id)
  const title = text(product, 'title')
  const label = on ? t('fav.remove', { title }) : t('fav.add', { title })
  const onClick = (e) => {
    e.preventDefault()
    e.stopPropagation()
    toggle(product.id)
  }

  if (withLabel) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={on}
        aria-label={label}
        data-testid={`fav-${product.code}`}
        className={`vv-btn vv-btn-ghost vv-fav-labeled gap-2 px-3 text-sm ${className}`}
        data-on={on}
      >
        <IconStar filled={on} width="20" height="20" className="vv-fav-star shrink-0" />
        <span>{on ? t('fav.saved') : t('fav.addShort')}</span>
      </button>
    )
  }
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      aria-label={label}
      title={on ? t('fav.savedShort') : t('fav.addShort')}
      data-testid={`fav-${product.code}`}
      className={`vv-img-action vv-fav ${className}`}
      data-on={on}
    >
      <span><IconStar filled={on} width="18" height="18" className="vv-fav-star" /></span>
    </button>
  )
}
