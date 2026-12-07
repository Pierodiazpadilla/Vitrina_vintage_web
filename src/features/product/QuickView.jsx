// Modal con la ficha completa del producto, sobre el catálogo oscurecido.
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import ProductDetail from './ProductDetail.jsx'
import { IconCheck, IconClose, IconLink } from '../layout/icons.jsx'
import { useLocale } from '../../lib/locale.jsx'
import { copyText } from '../../lib/clipboard.js'
import { productUrl } from '../../lib/quickView.js'

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])'
const TITLE_ID = 'quickview-title'
const COPIED_MS = 1800

/** Copia el enlace directo /p/:code y confirma con un sticker breve (anunciado a lectores de pantalla). */
function CopyLinkButton({ code }) {
  const { t } = useLocale()
  const [status, setStatus] = useState(null) // 'ok' | 'fail' | null
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => setStatus(null), [code])

  const copy = async () => {
    const ok = await copyText(productUrl(code))
    setStatus(ok ? 'ok' : 'fail')
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setStatus(null), COPIED_MS)
  }

  return (
    <>
      <button
        type="button"
        onClick={copy}
        aria-label={t('quick.copyLink')}
        title={t('quick.copyLink')}
        data-testid="copy-link"
        className="vv-btn vv-btn-ghost h-11 w-11 p-0"
      >
        {status === 'ok' ? <IconCheck width="20" height="20" /> : <IconLink width="20" height="20" />}
      </button>
      <p role="status" className="pointer-events-none absolute right-0 top-full mt-2 whitespace-nowrap">
        {status && (
          <span className={`vv-sticker vv-pop text-xs ${status === 'ok' ? 'vv-sticker-cyan' : ''}`} style={{ transform: 'rotate(-2deg)' }}>
            {status === 'ok' ? t('quick.linkCopied') : t('quick.copyFailed')}
          </span>
        )}
      </p>
    </>
  )
}

export default function QuickView({ product, onClose }) {
  const { t } = useLocale()
  const panel = useRef(null)
  const closeBtn = useRef(null)
  const closing = useRef(false)
  const scroller = useRef(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  // Cerrar retrocede en el historial: una sola vez aunque se toque dos veces.
  const close = useCallback(() => {
    if (closing.current) return
    closing.current = true
    onCloseRef.current()
  }, [])

  useEffect(() => {
    const trigger = document.activeElement
    closeBtn.current?.focus({ preventScroll: true })
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e) => {
      if (e.key === 'Escape') return close()
      if (e.key !== 'Tab') return
      const items = [...panel.current.querySelectorAll(FOCUSABLE)].filter((el) => el.tabIndex >= 0)
      const first = items[0]
      const last = items[items.length - 1]
      if (!panel.current.contains(document.activeElement)) {
        e.preventDefault()
        first.focus()
      } else if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
      trigger?.focus?.({ preventScroll: true })
    }
  }, [close])

  // Al cambiar a otro producto (recomendaciones, complementos) la ficha vuelve arriba suavemente.
  const firstCode = useRef(product.code)
  useEffect(() => {
    if (product.code === firstCode.current) return
    firstCode.current = product.code
    const reduce = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    scroller.current?.scrollTo?.({ top: 0, behavior: reduce ? 'auto' : 'smooth' })
  }, [product.code])

  // Portal: los gestos del modal nunca llegan al catálogo de abajo.
  return createPortal(
    <div className="fixed inset-0 z-40 flex items-center justify-center p-2 sm:p-6" data-testid="quickview">
      <div className="absolute inset-0 bg-[var(--color-scrim)]" data-testid="quickview-scrim" aria-hidden="true" onClick={close} />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={TITLE_ID}
        className="vv-pop vv-dialog relative flex w-full max-w-5xl flex-col overflow-hidden rounded-brand bg-surface sm:max-h-[90vh]"
        style={{ border: 'var(--border-hard)', boxShadow: 'var(--shadow-hard)' }}
      >
        <div className="absolute right-2 top-2 z-30 flex gap-2">
          <CopyLinkButton code={product.code} />
          <button
            ref={closeBtn}
            type="button"
            onClick={close}
            aria-label={t('quick.close')}
            className="vv-btn vv-btn-ghost h-11 w-11 p-0"
          >
            <IconClose />
          </button>
        </div>
        <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain" data-testid="quickview-scroll">
          <ProductDetail key={product.code} product={product} modal titleId={TITLE_ID} onLeave={close} />
        </div>
      </div>
    </div>,
    document.body,
  )
}
