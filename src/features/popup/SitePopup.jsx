// Anuncio emergente de la portada: se abre solo en "/", con la imagen ya cargada y sin nada más abierto encima.
// Se marca como visto al mostrarse y no vuelve a salir hasta recargar la página, sea cual sea su frecuencia.
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation } from 'react-router-dom'
import PopupCard from './PopupCard.jsx'
import { useLocale } from '../../lib/locale.jsx'
import { fetchActivePopup, loadPopupImage, markPopupSeen, popupSeen } from '../../lib/sitePopup.js'
import { popupStatus } from '../../shared/popup.js'
import { COURTESY_PARAM } from '../../shared/courtesies.js'

const RETRY_MS = 700

/** Otra ventana abierta (todas bloquean el scroll) o alguien escribiendo: el anuncio espera. */
const pageBusy = () => [document.body, document.documentElement].some((el) => el.style.overflow === 'hidden')
  || !!document.activeElement?.matches?.('input, textarea, select')

function PopupDialog({ popup, ratio, onClose }) {
  const { t } = useLocale()
  const panel = useRef(null)

  useEffect(() => {
    const before = document.activeElement
    panel.current.focus({ preventScroll: true })
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e) => {
      if (e.key === 'Escape') return onClose()
      if (e.key !== 'Tab') return
      const items = [...panel.current.querySelectorAll('a[href], button')]
      const at = items.indexOf(document.activeElement)
      e.preventDefault()
      items[(at < 0 ? (e.shiftKey ? items.length - 1 : 0) : at + (e.shiftKey ? -1 : 1) + items.length) % items.length].focus()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
      before?.focus?.({ preventScroll: true })
    }
  }, [onClose])

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center" data-testid="site-popup">
      <div className="absolute inset-0 bg-[var(--color-scrim)]" data-testid="popup-scrim" aria-hidden="true" onClick={onClose} />
      <div ref={panel} role="dialog" aria-modal="true" aria-label={popup.alt_text || t('popup.label')} tabIndex={-1} className="vv-popup-in relative outline-none">
        <PopupCard popup={popup} ratio={ratio} onClose={onClose} />
      </div>
    </div>,
    document.body,
  )
}

/** `value` inyecta el anuncio (pruebas; null = ninguno) sin tocar la red. */
export default function SitePopup({ value }) {
  const { pathname, search } = useLocation()
  const eligible = pathname === '/' && !new URLSearchParams(search).has(COURTESY_PARAM)
  const shown = useRef(false)
  const [open, setOpen] = useState(null) // { popup, ratio }
  const close = useCallback(() => setOpen(null), [])

  useEffect(() => {
    if (!eligible || shown.current) return undefined
    let live = true
    let timer
    const show = (popup, ratio) => {
      if (!live || popupStatus(popup) !== 'live') return
      if (pageBusy()) {
        timer = setTimeout(show, RETRY_MS, popup, ratio)
        return
      }
      shown.current = true
      markPopupSeen(popup)
      setOpen({ popup, ratio })
    }
    ;(async () => {
      const popup = value === undefined ? await fetchActivePopup() : value
      if (!live || popupStatus(popup) !== 'live' || popupSeen(popup)) return
      show(popup, await loadPopupImage(popup.image_url))
    })().catch(() => {}) // sin red o sin imagen: la portada sigue sin anuncio
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [eligible, value])

  // Salir de la portada (Atrás, un enlace) lo cierra
  useEffect(() => {
    if (!eligible) setOpen(null)
  }, [eligible])

  return open && eligible ? <PopupDialog {...open} onClose={close} /> : null
}
