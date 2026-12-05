// Modal con la ficha completa del producto, sobre el catálogo oscurecido.
import { useCallback, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import ProductDetail from './ProductDetail.jsx'
import { IconClose } from '../layout/icons.jsx'
import { useLocale } from '../../lib/locale.jsx'

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])'
const TITLE_ID = 'quickview-title'

export default function QuickView({ product, onClose }) {
  const { t } = useLocale()
  const panel = useRef(null)
  const closeBtn = useRef(null)
  const closing = useRef(false)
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

  // Portal: los gestos del modal nunca llegan al catálogo de abajo.
  return createPortal(
    <div className="fixed inset-0 z-40 flex items-center justify-center p-2 sm:p-6" data-testid="quickview">
      <div className="absolute inset-0 bg-[var(--color-scrim)]" data-testid="quickview-scrim" aria-hidden="true" onClick={close} />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={TITLE_ID}
        className="vv-pop vv-dialog relative flex w-full max-w-5xl flex-col overflow-hidden rounded-brand bg-surface"
        style={{ border: 'var(--border-hard)', boxShadow: 'var(--shadow-hard)' }}
      >
        <button
          ref={closeBtn}
          type="button"
          onClick={close}
          aria-label={t('quick.close')}
          className="vv-btn vv-btn-ghost absolute right-2 top-2 z-30 h-11 w-11 p-0"
        >
          <IconClose />
        </button>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <ProductDetail key={product.code} product={product} modal titleId={TITLE_ID} onLeave={close} />
        </div>
      </div>
    </div>,
    document.body,
  )
}
