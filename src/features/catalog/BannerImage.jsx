// Flyer de un banner dentro de su marco: SIEMPRE entero (object-contain, nunca recorta títulos ni logos).
// Si no cubre el ancho, los costados se rellenan con la misma imagen difuminada ("blur", por defecto)
// o con un marco liso azul marino ("solid"). La usan la portada y la vista previa de /admin/banners.
import { edgeStyleOf } from '../../shared/banners.js'

/**
 * @param {{ banner: { image_url: string, edge_style?: string }, alt: string, eager?: boolean,
 *   imgProps?: object, className?: string }} props
 *   El contenedor padre define el tamaño; esta capa lo ocupa entero (absolute inset-0).
 */
export default function BannerImage({ banner, alt, eager = false, imgProps = {}, className = '' }) {
  const edge = edgeStyleOf(banner)
  return (
    <span
      data-testid="banner-image"
      data-edge={edge}
      className={`absolute inset-0 block overflow-hidden bg-[var(--color-brand-navy)] ${className}`}
    >
      {edge === 'blur' && (
        <img
          src={banner.image_url}
          alt=""
          aria-hidden="true"
          data-testid="banner-backdrop"
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          draggable={false}
          className="pointer-events-none absolute inset-0 h-full w-full scale-110 select-none object-cover blur-2xl brightness-75"
        />
      )}
      <img
        src={banner.image_url}
        alt={alt}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        draggable={false}
        {...imgProps}
        className="relative z-10 h-full w-full select-none object-contain"
      />
    </span>
  )
}
