// Láminas (imágenes con texto) de /politicas: a todo el ancho; al tocarlas se abren en el visor con zoom.
import { useState } from 'react'
import ImageViewer from '../product/ImageViewer.jsx'
import { IconZoomIn } from '../layout/icons.jsx'
import { useLocale } from '../../lib/locale.jsx'

export default function PolicySheets({ images, onLoad, onError, className = '' }) {
  const { t } = useLocale()
  const [open, setOpen] = useState(null)
  return (
    <div className={`mt-5 space-y-6 ${className}`}>
      {images.map((p) => (
        <figure key={p.id} data-testid="policy-sheet">
          <button
            type="button"
            onClick={() => setOpen(p)}
            aria-label={t('policies.sheetOpen', { label: p.label })}
            className="block w-full cursor-zoom-in overflow-hidden rounded-brand bg-card"
            style={{ border: 'var(--border-hard)', boxShadow: 'var(--shadow-hard)' }}
          >
            {/* 5/6 reserva el alto hasta que la foto trae su propia proporción */}
            <img
              src={p.image_url}
              alt={p.alt_text || p.label}
              decoding="async"
              onLoad={onLoad}
              onError={() => onError?.(p)}
              className="h-auto w-full object-contain"
              style={{ aspectRatio: 'auto 5 / 6' }}
            />
          </button>
          <figcaption className="mt-2.5 flex items-center gap-1.5 text-sm text-muted">
            <IconZoomIn width="18" height="18" className="shrink-0" />
            <span><strong className="text-navy">{p.label}</strong> · {t('policies.sheetHint')}</span>
          </figcaption>
        </figure>
      ))}
      {open && (
        <ImageViewer images={[{ full: open.image_url }]} title={open.label} onClose={() => setOpen(null)} closeOnBackdrop />
      )}
    </div>
  )
}
