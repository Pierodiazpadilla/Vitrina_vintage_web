// Cortesías activas dentro de /politicas#cortesias: foto, título y condiciones.
import { useState } from 'react'
import { useCourtesies } from '../../lib/courtesies.js'
import { courtesyText } from '../../shared/courtesies.js'
import { useLocale } from '../../lib/locale.jsx'
import LoadingFace from '../catalog/LoadingFace.jsx'

/** Foto de la cortesía; sin foto (o si ya no existe) muestra la carita, nunca una imagen rota. */
export function CourtesyImage({ url, className = '' }) {
  const [failed, setFailed] = useState(null)
  if (url && failed !== url) {
    return <img src={url} alt="" loading="lazy" decoding="async" onError={() => setFailed(url)} className={`bg-card object-contain ${className}`} />
  }
  return (
    <span aria-hidden="true" data-testid="courtesy-placeholder" className={`flex items-center justify-center bg-[var(--color-navy-tint)] font-display text-2xl text-navy ${className}`}>^ ^</span>
  )
}

export default function CourtesyList() {
  const { t, lang } = useLocale()
  const { courtesies, loading } = useCourtesies()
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
    <ul className="mt-6 grid gap-4 sm:grid-cols-2" aria-label={t('courtesies.list')}>
      {courtesies.map((c) => {
        const conditions = courtesyText(c, 'conditions', lang)
        return (
          <li key={c.id} className="vv-box flex min-w-0 flex-col overflow-hidden" data-testid="courtesy-card">
            <div style={{ borderBottom: 'var(--border-hard)' }}>
              <CourtesyImage url={c.image_url} className="aspect-[4/3] w-full" />
            </div>
            <div className="p-4">
              <h3 className="break-words font-title text-lg font-bold leading-snug">{courtesyText(c, 'title', lang)}</h3>
              {conditions && <p className="mt-1 whitespace-pre-line break-words leading-relaxed text-muted">{conditions}</p>}
            </div>
          </li>
        )
      })}
    </ul>
  )
}
