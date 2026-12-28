// Cortesías activas dentro de /politicas#cortesias: regla oficial (GRATIS desde la compra mínima) y, por cortesía,
// foto, título, condiciones y, si tiene precio, el costo de cada unidad adicional. Nunca un precio base de venta.
import { useState } from 'react'
import { useCourtesies } from '../../lib/courtesies.js'
import { courtesyExtraPrice, courtesyMinPen, courtesyText } from '../../shared/courtesies.js'
import { useSettings } from '../../lib/storeSettings.js'
import { useLocale } from '../../lib/locale.jsx'
import LoadingFace from '../catalog/LoadingFace.jsx'
import ZoomButton from '../catalog/ZoomButton.jsx'
import ImageViewer from '../product/ImageViewer.jsx'

/** Foto de la cortesía; sin foto (o si ya no existe) muestra la carita, nunca una imagen rota. */
export function CourtesyImage({ url, className = '', onFail }) {
  const [failed, setFailed] = useState(null)
  if (url && failed !== url) {
    return <img src={url} alt="" loading="lazy" decoding="async" onError={() => { setFailed(url); onFail?.(url) }} className={`bg-card object-contain ${className}`} />
  }
  return (
    <span aria-hidden="true" data-testid="courtesy-placeholder" className={`flex items-center justify-center bg-[var(--color-navy-tint)] font-display text-2xl text-navy ${className}`}>^ ^</span>
  )
}

/** Insignia GRATIS + "Desde S/ 40.00" (dinámico). */
export function FreeBadge({ minPen, className = '' }) {
  const { t, money } = useLocale()
  return (
    <span className={`inline-flex flex-wrap items-center gap-2 ${className}`}>
      <span className="vv-sticker vv-sticker-cyan px-1.5 py-0.5 text-xs" style={{ transform: 'rotate(-2deg)' }}>{t('courtesies.free')}</span>
      <span className="font-mono text-xs font-bold">{t('courtesies.fromMin', { amount: money(minPen) })}</span>
    </span>
  )
}

/** Tarjeta de una cortesía; con foto, la lupa la abre en el visor del catálogo. */
function CourtesyCard({ courtesy: c, minPen }) {
  const { t, lang, money } = useLocale()
  const [viewer, setViewer] = useState(false)
  const [broken, setBroken] = useState(null)
  const title = courtesyText(c, 'title', lang)
  const conditions = courtesyText(c, 'conditions', lang)
  const extra = courtesyExtraPrice(c)
  return (
    <li className="vv-box flex min-w-0 flex-col overflow-hidden" data-testid="courtesy-card">
      <div className="relative" style={{ borderBottom: 'var(--border-hard)' }}>
        <CourtesyImage url={c.image_url} className="aspect-[4/3] w-full" onFail={setBroken} />
        {c.image_url && broken !== c.image_url && (
          <div className="absolute bottom-0 right-0 z-10"><ZoomButton title={title} onOpen={() => setViewer(true)} /></div>
        )}
      </div>
      <div className="p-4">
        <FreeBadge minPen={minPen} className="mb-1.5" />
        <h3 className="break-words font-title text-lg font-bold leading-snug">{title}</h3>
        {conditions && <p className="mt-1 whitespace-pre-line break-words leading-relaxed text-muted">{conditions}</p>}
        {extra != null && <p className="mt-1.5 font-mono text-xs text-muted" data-testid="courtesy-extra">{t('courtesies.extraNote', { amount: money(extra) })}</p>}
      </div>
      {viewer && <ImageViewer images={[{ full: c.image_url }]} title={title} onClose={() => setViewer(false)} closeOnBackdrop />}
    </li>
  )
}

export default function CourtesyList() {
  const { t, money } = useLocale()
  const { courtesies, loading } = useCourtesies()
  const minPen = courtesyMinPen(useSettings())
  if (loading && !courtesies.length) return <LoadingFace label={t('courtesies.loading')} />
  if (!courtesies.length) {
    return (
      <div className="vv-box mt-6 p-6 text-center" data-testid="courtesies-empty">
        <p className="font-display text-3xl" aria-hidden="true">^ ^</p>
        <p className="mt-2 font-title text-lg font-bold">{t('courtesies.emptyTitle')}</p>
        <p className="mt-1 text-muted">{t('courtesies.emptyText')}</p>
      </div>
    )
  }
  return (
    <>
    <div className="vv-box mt-6 p-4" data-testid="courtesy-rule">
      <FreeBadge minPen={minPen} />
      <p className="mt-2 font-title font-bold leading-snug">{t('courtesies.threshold', { amount: money(minPen) })}</p>
      <p className="mt-1 leading-relaxed" data-testid="courtesy-speech">{t('courtesies.speech')}</p>
    </div>
    <ul className="mt-4 grid gap-4 sm:grid-cols-2" aria-label={t('courtesies.list')}>
      {courtesies.map((c) => <CourtesyCard key={c.id} courtesy={c} minPen={minPen} />)}
    </ul>
    </>
  )
}
