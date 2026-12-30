// Detalle de una cortesía (3 rayitas de su tarjeta o enlace directo ?cortesia=…): foto con lupa, condiciones y enlace.
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { courtesyExtraPrice, courtesyMaxFree, courtesyText } from '../../shared/courtesies.js'
import { useLocale } from '../../lib/locale.jsx'
import ZoomButton from '../catalog/ZoomButton.jsx'
import ImageViewer from '../product/ImageViewer.jsx'
import { IconClose } from '../layout/icons.jsx'
import CopyCourtesyLink from './CopyCourtesyLink.jsx'
import { CourtesyImage, FreeBadge } from './CourtesyList.jsx'

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
const TITLE_ID = 'courtesy-detail-title'

export default function CourtesyDetail({ courtesy: c, minPen, onClose }) {
  const { t, lang, money } = useLocale()
  const [viewer, setViewer] = useState(false)
  const [broken, setBroken] = useState(null)
  const panel = useRef(null)
  const closeBtn = useRef(null)
  const closing = useRef(false)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const title = courtesyText(c, 'title', lang)
  const conditions = courtesyText(c, 'conditions', lang)
  const extra = courtesyExtraPrice(c)

  // Cerrar puede retroceder en el historial: una sola vez aunque se toque dos veces.
  const close = useCallback(() => {
    if (closing.current) return
    closing.current = true
    onCloseRef.current()
  }, [])

  // Con el visor abierto encima, este teclado no se entera: ImageViewer lo atiende en captura.
  useEffect(() => {
    const trigger = document.activeElement
    closeBtn.current?.focus({ preventScroll: true })
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e) => {
      if (e.key === 'Escape') return close()
      if (e.key !== 'Tab') return
      const items = [...panel.current.querySelectorAll(FOCUSABLE)]
      const first = items[0]
      const last = items[items.length - 1]
      const inside = panel.current.contains(document.activeElement)
      if (!inside || (!e.shiftKey && document.activeElement === last)) {
        e.preventDefault()
        first.focus()
      } else if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
      trigger?.focus?.({ preventScroll: true })
    }
  }, [close])

  const facts = [
    c.code && [t('courtesies.code'), c.code],
    [t('courtesies.freeUnits'), courtesyMaxFree(c)],
    extra != null && [t('courtesies.extraUnit'), money(extra)],
  ].filter(Boolean)

  return createPortal(
    <>
      <div className="fixed inset-0 z-40 flex items-center justify-center p-2 sm:p-6" data-testid="courtesy-detail">
        <div className="absolute inset-0 bg-[var(--color-scrim)]" data-testid="courtesy-detail-scrim" aria-hidden="true" onClick={close} />
        <div
          ref={panel}
          role="dialog"
          aria-modal="true"
          aria-labelledby={TITLE_ID}
          className="vv-pop vv-dialog relative flex w-full max-w-3xl flex-col overflow-hidden rounded-brand bg-card"
          style={{ border: 'var(--border-hard)', boxShadow: 'var(--shadow-hard)' }}
        >
          <button ref={closeBtn} type="button" onClick={close} aria-label={t('courtesies.detailClose')} className="vv-btn vv-btn-ghost absolute right-2 top-2 z-30 h-11 w-11 p-0">
            <IconClose />
          </button>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain sm:grid sm:grid-cols-2">
            <div className="relative border-b-2 border-navy bg-card sm:border-b-0 sm:border-r-2">
              <CourtesyImage url={c.image_url} className="h-[46vh] w-full sm:aspect-square sm:h-full" onFail={setBroken} />
              {c.image_url && broken !== c.image_url && (
                <div className="absolute bottom-0 right-0 z-10"><ZoomButton title={title} onOpen={() => setViewer(true)} /></div>
              )}
            </div>
            <div className="flex min-w-0 flex-col p-4 sm:p-5 sm:pt-16">
              <FreeBadge minPen={minPen} className="mb-2" />
              <h2 id={TITLE_ID} className="break-words font-title text-xl font-bold leading-snug">{title}</h2>
              {conditions && <p className="mt-2 whitespace-pre-line break-words leading-relaxed text-muted">{conditions}</p>}
              <dl className="mt-3 text-sm">
                {facts.map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-3 py-1.5" style={{ borderTop: '2px solid var(--color-navy-tint)' }}>
                    <dt className="text-muted">{label}</dt>
                    <dd className="font-mono font-bold">{value}</dd>
                  </div>
                ))}
              </dl>
              <CopyCourtesyLink courtesy={c} title={title} className="mt-auto pt-4" />
            </div>
          </div>
        </div>
      </div>
      {viewer && <ImageViewer images={[{ full: c.image_url }]} title={title} onClose={() => setViewer(false)} closeOnBackdrop />}
    </>,
    document.body,
  )
}
