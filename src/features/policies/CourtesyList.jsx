// Cortesías activas dentro de /politicas#cortesias: regla oficial (GRATIS desde la compra mínima) y, por cortesía,
// foto, título, condiciones y, si tiene precio, el costo de cada unidad adicional. Nunca un precio base de venta.
import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { COURTESY_PARAM, courtesyExtraPrice, courtesyMinPen, courtesyRef, courtesyText } from '../../shared/courtesies.js'
import { useSettings } from '../../lib/storeSettings.js'
import { useLocale } from '../../lib/locale.jsx'
import LoadingFace from '../catalog/LoadingFace.jsx'
import ZoomButton from '../catalog/ZoomButton.jsx'
import ImageViewer from '../product/ImageViewer.jsx'
import { IconMenu } from '../layout/icons.jsx'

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

/** 3 rayitas: abre el detalle con su enlace en la URL (atrás lo cierra); en pestaña nueva es el enlace directo. */
function DetailLink({ courtesy, title }) {
  const { t } = useLocale()
  const { search } = useLocation()
  const params = new URLSearchParams(search)
  params.set(COURTESY_PARAM, courtesyRef(courtesy))
  return (
    <Link
      to={{ search: `?${params}`, hash: '#cortesias' }}
      state={{ policyTab: true, courtesyModal: true }}
      aria-label={t('card.detailsOf', { title })}
      title={t('card.details')}
      className="vv-img-action"
    >
      <span><IconMenu width="18" height="18" /></span>
    </Link>
  )
}

/** Tarjeta de una cortesía: lupa (con foto) al visor del catálogo y 3 rayitas al detalle. */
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
        {/* En columna: las fotos son cuadradas en un marco 4:3 y así los botones caen en el margen, no sobre el arte */}
        <div className="absolute bottom-0 right-0 z-10 flex flex-col">
          {c.image_url && broken !== c.image_url && <ZoomButton title={title} onOpen={() => setViewer(true)} />}
          <DetailLink courtesy={c} title={title} />
        </div>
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

export default function CourtesyList({ courtesies, loading }) {
  const { t, money } = useLocale()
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
