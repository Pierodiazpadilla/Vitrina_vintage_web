// Mascota de temporada (consola con gorro navideño).
// · PC ancho (≥1440 px): acompaña al Hero desde el margen izquierdo, rozando el borde del contenido centrado.
//   Flota en reposo, se desfasa con un resorte al hacer scroll y lleva un globito retro (hover, foco o un
//   momento al cruzar los 300 px): arriba saluda y abre WhatsApp; abajo dice "¡Subir ↑!" y vuelve al inicio.
//   La × (hover/foco) la oculta durante la sesión. Desde 1440 px: en laptops de 1280–1366 px taparía el Hero.
// · Celular y pantallas menores: botón circular turquesa abajo a la derecha (tras bajar 280 px) con la
//   mascota saliendo por arriba y una pastilla ↑; al tocarlo vuelve arriba.
import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { BRAND } from '../../shared/brand.js'
import { generalMessage, waLink } from '../../shared/whatsapp.js'
import { useLocale } from '../../lib/locale.jsx'
import { useSettings } from '../../lib/storeSettings.js'
import { IconClose } from './icons.jsx'

export const MASCOT_HIDDEN_KEY = 'vv:mascot:hidden'
export const DESKTOP_SCROLL_THRESHOLD = 300
export const MINI_SCROLL_THRESHOLD = 280
const BUBBLE_FLASH_MS = 2200

const reducedMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
const scrollToTop = () => window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' })

/** true cuando la página bajó más de `threshold` px (solo re-renderiza al cruzar el umbral). */
function useScrolledPast(threshold) {
  const [past, setPast] = useState(false)
  useEffect(() => {
    const onScroll = () => setPast(window.scrollY > threshold)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [threshold])
  return past
}

/** Muestra el globito un momento cada vez que cambia `value` (no al montar). */
function useFlash(value) {
  const [flash, setFlash] = useState(false)
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return undefined
    }
    setFlash(true)
    const id = setTimeout(() => setFlash(false), BUBBLE_FLASH_MS)
    return () => clearTimeout(id)
  }, [value])
  return flash
}

/** Imagen de la mascota según store_settings.mascot_variant (navideña por defecto). */
function useMascotSrc() {
  const { mascot_variant: variant } = useSettings()
  return BRAND.mascots[variant] ?? BRAND.mascot
}

function readHidden() {
  try {
    return globalThis.sessionStorage?.getItem(MASCOT_HIDDEN_KEY) === '1'
  } catch {
    return false
  }
}

function saveHidden() {
  try {
    globalThis.sessionStorage?.setItem(MASCOT_HIDDEN_KEY, '1')
  } catch {
    // sin sessionStorage (navegadores in-app): se oculta solo hasta recargar
  }
}

/** Desfase elástico: al bajar, la mascota se queda un poco atrás y vuelve con un resorte amortiguado. */
function useScrollSpring(ref, enabled) {
  useEffect(() => {
    const el = ref.current
    if (!enabled || !el || reducedMotion()) return undefined
    let lastY = window.scrollY
    let offset = 0
    let velocity = 0
    let frame = 0

    const tick = () => {
      velocity = (velocity + (0 - offset) * 0.09) * 0.8
      offset += velocity
      if (Math.abs(offset) < 0.1 && Math.abs(velocity) < 0.1) {
        offset = 0
        frame = 0
        el.style.transform = ''
        return
      }
      el.style.transform = `translate3d(0, ${offset.toFixed(2)}px, 0) rotate(${(offset * 0.12).toFixed(2)}deg)`
      frame = requestAnimationFrame(tick)
    }
    const onScroll = () => {
      const y = window.scrollY
      offset = Math.max(-42, Math.min(42, offset - (y - lastY) * 0.3))
      lastY = y
      if (!frame) frame = requestAnimationFrame(tick)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      cancelAnimationFrame(frame)
      el.style.transform = ''
    }
  }, [ref, enabled])
}

function DesktopMascot() {
  const { t, lang } = useLocale()
  const mascotSrc = useMascotSrc()
  const [hidden, setHidden] = useState(readHidden)
  const springRef = useRef(null)
  const down = useScrolledPast(DESKTOP_SCROLL_THRESHOLD - 1)
  const flash = useFlash(down)
  useScrollSpring(springRef, !hidden)
  if (hidden) return null

  const hide = () => {
    saveHidden()
    setHidden(true)
  }

  const content = (
    <>
      <span
        className="vv-bubble mb-3 whitespace-nowrap px-2.5 py-1.5 font-display text-[11px] uppercase leading-none"
        data-show={flash}
        aria-hidden="true"
      >
        {down ? t('mascot.up') : t('mascot.hello')}
      </span>
      <span className="vv-mascot-tilt block w-full">
        <span className="vv-float block">
          <img
            src={mascotSrc}
            alt=""
            width="426"
            height="426"
            loading="lazy"
            decoding="async"
            draggable="false"
            className="vv-mascot-img h-auto w-full scale-110 select-none"
          />
        </span>
      </span>
    </>
  )
  const actClass = 'vv-mascot-act flex w-full flex-col items-center'

  return (
    // Anclada por su borde derecho al borde izquierdo del Hero (contenido max-w-6xl = 1152 px, px-4):
    // el ~15 % transparente del .webp hace que el personaje apenas lo roce sin taparlo.
    <div
      data-testid="mascot-desktop"
      className="vv-mascot fixed bottom-[16vh] z-20 hidden w-44 xl:w-48 2xl:w-52 min-[1440px]:flex"
      style={{ left: 'calc(50% - 540px)', transform: 'translateX(-100%)' }}
    >
      <div ref={springRef} className="relative w-full">
        {down ? (
          <button type="button" onClick={scrollToTop} aria-label={t('mascot.backToTop')} className={actClass}>
            {content}
          </button>
        ) : (
          <a href={waLink(generalMessage(lang))} target="_blank" rel="noopener noreferrer" aria-label={t('mascot.helloAria')} className={actClass}>
            {content}
          </a>
        )}
        <button
          type="button"
          onClick={hide}
          aria-label={t('mascot.hide')}
          title={t('mascot.hide')}
          className="vv-mascot-close vv-press absolute right-4 top-12 flex h-8 w-8 items-center justify-center rounded-brand bg-card text-navy shadow-hard-sm"
          style={{ border: 'var(--border-hard)' }}
        >
          <IconClose width="14" height="14" />
        </button>
      </div>
    </div>
  )
}

function MiniMascot() {
  const { t } = useLocale()
  const mascotSrc = useMascotSrc()
  const { pathname } = useLocation()
  const shown = useScrolledPast(MINI_SCROLL_THRESHOLD)
  if (!shown) return null
  // En la ficha de producto el celular tiene la barra de compra fija abajo: el botón sube por encima.
  const bottom = pathname.startsWith('/p/') ? 'bottom-[92px] lg:bottom-5' : 'bottom-5'

  return (
    <button
      type="button"
      data-testid="mascot-top"
      onClick={scrollToTop}
      aria-label={t('mascot.backToTop')}
      title={t('mascot.backToTop')}
      className={`vv-pop vv-fab fixed right-4 z-20 h-14 w-14 rounded-full min-[1440px]:hidden ${bottom}`}
    >
      {/* Más grande que el círculo y alineada abajo: el gorro y la carita sobresalen por arriba */}
      <img
        src={mascotSrc}
        alt=""
        width="84"
        height="84"
        decoding="async"
        draggable="false"
        className="vv-mascot-img pointer-events-none absolute -bottom-[7px] left-1/2 h-[84px] w-[84px] max-w-none -translate-x-1/2 select-none"
      />
      <span
        aria-hidden="true"
        className="vv-fab-badge absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-[4px] font-mono text-sm font-bold leading-none"
      >
        ↑
      </span>
    </button>
  )
}

export default function FloatingMascot() {
  return (
    <>
      <DesktopMascot />
      <MiniMascot />
    </>
  )
}
