// Accesos rápidos de la portada: barra compacta fija abajo a la izquierda con las secciones que hay en ese momento.
// · Va abajo, y no bajo el header, para no sumarse a la barra de cortesías fija ni comerse la pantalla del celular.
//   A la derecha deja libre la columna de la mascota / WhatsApp / "↑ Subir" (.vv-quicknav en index.css).
// · Los accesos salen de lo que la portada muestra: una sección vacía o desactivada en /admin no aparece.
// · No está al cargar: aparece cuando la barra de cortesías ya subió por encima de ella (y de la mascota, en PC).
// · Se oculta con su botón y queda un disparador en la misma esquina; la preferencia se guarda en localStorage.
// · Va por debajo de cajones y modales (z-20) y desaparece mientras hay un juego abierto en la consola.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocale } from '../../lib/locale.jsx'
import { safeStorage } from '../../lib/storage.js'
import { IconChevron, IconClose } from '../layout/icons.jsx'

export const QUICKNAV_KEY = 'vv:quicknav-hidden:v1'
const LIST_ID = 'accesos-rapidos'

const reducedMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

/** Sección que se está viendo: la última cuyo título ya pasó el primer 40 % de la pantalla. null antes de la primera. */
export function currentSection(tops, line) {
  let current = null
  for (const { id, top } of tops) if (top <= line) current = id
  return current
}

function useCurrentSection(items, enabled) {
  const [current, setCurrent] = useState(null)
  useEffect(() => {
    if (!enabled) return undefined
    let frame = 0
    const read = () => {
      frame = 0
      const tops = items.flatMap(({ target }) => {
        const el = document.getElementById(target)
        return el ? [{ id: target, top: el.getBoundingClientRect().top }] : []
      })
      // al final de la página el pie manda, aunque en pantallas altas no llegue a subir hasta la línea
      const { scrollHeight } = document.documentElement
      const atEnd = window.scrollY > 0 && window.scrollY + window.innerHeight >= scrollHeight - 2
      setCurrent(currentSection(tops, atEnd ? window.innerHeight : window.innerHeight * 0.4))
    }
    const later = () => { frame ||= requestAnimationFrame(read) }
    later()
    window.addEventListener('scroll', later, { passive: true })
    window.addEventListener('resize', later)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', later)
      window.removeEventListener('resize', later)
    }
  }, [items, enabled])
  return current
}

/** Alto que se reserva abajo: en móvil, la barra; en PC, la barra y la mascota, que se corre para esquivar las cortesías. */
const CLEARANCE = { mobile: 80, desktop: 232 }

/** true cuando la barra de cortesías (o, sin ella, el título "Explora tu vitrina") ya dejó libre la zona de abajo. */
function useClearOfStrip() {
  const [clear, setClear] = useState(false)
  useLayoutEffect(() => {
    let frame = 0
    const read = () => {
      frame = 0
      const el = document.querySelector('.vv-courtesy') ?? document.getElementById('explora')
      const room = window.innerWidth >= 1024 ? CLEARANCE.desktop : CLEARANCE.mobile
      setClear(!el || el.getBoundingClientRect().bottom <= window.innerHeight - room)
    }
    const later = () => { frame ||= requestAnimationFrame(read) }
    read()
    window.addEventListener('scroll', later, { passive: true })
    window.addEventListener('resize', later)
    // las cortesías y los banners llegan después y mueven la barra
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(later)
    observer?.observe(document.body)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', later)
      window.removeEventListener('resize', later)
      observer?.disconnect()
    }
  }, [])
  return clear
}

/** @param {{ items: { target: string, label: string }[] }} props  target: id del título de la sección, en el orden de la página */
export default function QuickNav({ items }) {
  const { t } = useLocale()
  const [hidden, setHidden] = useState(() => safeStorage.get(QUICKNAV_KEY, false) === true)
  const clear = useClearOfStrip()
  const current = useCurrentSection(items, clear && !hidden)
  const listRef = useRef(null)
  const toggleRef = useRef(null)
  const toggled = useRef(false)

  const toggle = useCallback(() => {
    toggled.current = true
    safeStorage.set(QUICKNAV_KEY, !hidden)
    setHidden(!hidden)
  }, [hidden])
  // El botón pulsado desaparece: el foco pasa al que lo reemplaza
  useEffect(() => {
    if (!toggled.current) return
    toggled.current = false
    toggleRef.current?.focus({ preventScroll: true })
  }, [hidden])

  // El acceso activo queda a la vista dentro de la barra (sin mover la página)
  useEffect(() => {
    const list = listRef.current
    const chip = list?.querySelector('[aria-current]')
    if (!chip) return
    const left = chip.offsetLeft - (list.clientWidth - chip.offsetWidth) / 2
    list.scrollTo?.({ left, behavior: reducedMotion() ? 'auto' : 'smooth' })
  }, [current, clear])

  const go = (e, target) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    document.getElementById(target)?.scrollIntoView?.({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' })
  }

  if (!items.length || !clear) return null
  if (hidden) {
    return (
      <button
        ref={toggleRef}
        type="button"
        onClick={toggle}
        aria-expanded="false"
        aria-label={t('quicknav.show')}
        title={t('quicknav.show')}
        data-testid="quicknav-show"
        className="vv-quicknav vv-quicknav-tab vv-press"
      >
        <IconChevron className="-rotate-90" width="20" height="20" />
      </button>
    )
  }
  return (
    <nav aria-label={t('quicknav.label')} data-testid="quicknav" className="vv-quicknav vv-quicknav-bar">
      <button
        ref={toggleRef}
        type="button"
        onClick={toggle}
        aria-expanded="true"
        aria-controls={LIST_ID}
        aria-label={t('quicknav.hide')}
        title={t('quicknav.hide')}
        data-testid="quicknav-hide"
        className="vv-quicknav-hide"
      >
        <IconClose width="16" height="16" />
      </button>
      <ul id={LIST_ID} ref={listRef} className="vv-scroll-x relative flex min-w-0 overflow-x-auto">
        {items.map(({ target, label }) => (
          <li key={target} className="shrink-0">
            <a
              href={`#${target}`}
              onClick={(e) => go(e, target)}
              aria-current={current === target ? 'location' : undefined}
              title={label}
              className="vv-quicknav-link"
            >
              <span className="max-w-[170px] truncate">{label}</span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}
