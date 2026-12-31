// Foto real del producto. Grilla: thumb + srcset con full; detalle: full.
import { useState } from 'react'
import { useLocale } from '../../lib/locale.jsx'
import { MAX_RETRIES, isBlank, retryUrl } from './blankPhoto.js'

const THUMB_MAX = 480

/** Protección anti-descarga casual (no es DRM: las fotos siguen siendo públicas). */
export const blockContextMenu = (e) => e.preventDefault()

/** Capa transparente sobre la foto: el clic derecho / pulsación larga cae aquí y no en el <img>. */
export function ProtectLayer({ className = '' }) {
  return <span aria-hidden="true" data-testid="protect-layer" onContextMenu={blockContextMenu} className={`vv-protect absolute inset-0 ${className}`} />
}

export function thumbSize(img) {
  const w = Number(img?.w) || 1000
  const h = Number(img?.h) || 1000
  const k = Math.min(1, THUMB_MAX / Math.max(w, h))
  return { w: Math.round(w * k), h: Math.round(h * k) }
}

export default function ProductImage({ image, alt, variant = 'thumb', sizes, className = '', priority = false }) {
  if (!image) return <NoPhoto className={className} />
  return <Photo image={image} alt={alt} variant={variant} sizes={sizes} className={className} priority={priority} />
}

function NoPhoto({ className }) {
  const { t } = useLocale()
  return (
    <div className={`flex items-center justify-center bg-[var(--color-navy-tint)] text-muted ${className}`}>
      <span className="font-display text-xl" aria-hidden="true">^ ^</span>
      <span className="sr-only">{t('product.noPhoto')}</span>
    </div>
  )
}

function Photo({ image, alt, variant, sizes, className, priority }) {
  const base = variant === 'thumb' ? image.thumb || image.full : image.full || image.thumb
  // Atado a la foto: si el mismo <img> pasa a mostrar otra, empieza de cero.
  const [saved, setSaved] = useState(null)
  const { retry, cors } = saved?.base === base ? saved : { retry: 0, cors: true }
  const full = { w: Number(image.w) || 1000, h: Number(image.h) || 1000 }
  const { w, h } = variant === 'thumb' ? thumbSize(image) : full
  const src = retryUrl(base, retry)
  // Sin `sizes` el navegador asume 100vw y baja la foto grande: solo hay srcset si se indica el ancho.
  const srcSet = sizes && image.thumb && image.full && image.thumb !== image.full
    ? `${retryUrl(image.thumb, retry)} ${thumbSize(image).w}w, ${retryUrl(image.full, retry)} ${full.w}w`
    : undefined
  // Foto cargada pero en blanco (ver blankPhoto.js): se pide de nuevo con otra URL.
  const check = async (e) => {
    const img = e.currentTarget
    const seen = img.currentSrc
    if (!cors || retry >= MAX_RETRIES || !(await isBlank(img))) return
    if (img.isConnected && img.currentSrc === seen) setSaved({ base, retry: retry + 1, cors })
  }
  // crossOrigin va antes que src (si no, se descarga dos veces) y permite leer la foto; si el servidor no lo admite, se quita.
  return (
    <img
      crossOrigin={cors ? 'anonymous' : undefined}
      onLoad={check}
      onError={() => cors && setSaved({ base, retry, cors: false })}
      src={src}
      srcSet={srcSet}
      sizes={srcSet ? sizes : undefined}
      alt={alt}
      width={w}
      height={h}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      fetchpriority={priority ? 'high' : undefined}
      draggable={false}
      onContextMenu={blockContextMenu}
      className={`vv-protect select-none ${className}`}
    />
  )
}
