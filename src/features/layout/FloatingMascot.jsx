// Mascota flotante + WhatsApp, juntos abajo a la derecha (el header ya no tiene "Contactar").
// · WhatsApp: botón circular siempre visible (celular y PC), en cian con el ícono.
// · PC (≥1024 px): la mascota flota sobre el botón de WhatsApp y se desfasa con un resorte al hacer scroll.
//   Clic en la mascota → WhatsApp de la tienda (pestaña nueva). El globito retro (hover, foco o un momento al
//   cruzar los 300 px) saluda e invita a escribir. Tras bajar 300 px aparece la pastilla "↑ Subir".
//   La × la oculta solo en esta visita (estado de React): al recargar (F5) vuelve a aparecer.
//   El contenedor no recibe clics (pointer-events-none): nunca bloquea filtros ni tarjetas, solo la mascota,
//   la × y la pastilla son clicables.
// · Celular: tras bajar 280 px aparece sobre WhatsApp un botón con la mascota y una pastilla ↑ que vuelve arriba.
// La imagen sigue store_settings.mascot_variant (navideña o normal).
import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { BRAND } from '../../shared/brand.js'
import { generalMessage, waLink } from '../../shared/whatsapp.js'
import { useLocale } from '../../lib/locale.jsx'
import { useSettings } from '../../lib/storeSettings.js'
import { IconClose, IconWhatsApp } from './icons.jsx'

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
  const [hidden, setHidden] = useState(false) // solo esta visita: sin localStorage ni sessionStorage
  const springRef = useRef(null)
  const down = useScrolledPast(DESKTOP_SCROLL_THRESHOLD - 1)
  const flash = useFlash(down)
  useScrollSpring(springRef, !hidden)
  if (hidden) return null

  const hide = (e) => {
    e.stopPropagation()
    e.preventDefault()
    setHidden(true)
  }
  const goUp = (e) => {
    e.stopPropagation()
    e.preventDefault()
    scrollToTop()
  }

  return (
    // Sobre el botón de WhatsApp, pegada al borde derecho. El envoltorio deja pasar los clics.
    <div
      data-testid="mascot-desktop"
      className="vv-mascot pointer-events-none fixed bottom-[84px] right-1 z-20 hidden w-28 lg:flex xl:w-32 2xl:w-36"
    >
      <div ref={springRef} className="vv-mascot-body relative w-full">
        {/* Globito: decorativo y sin clics (el nombre accesible está en el enlace) */}
        <span className="pointer-events-none absolute inset-x-0 bottom-full mb-3 flex justify-center" aria-hidden="true">
          <span
            className="vv-bubble flex flex-col items-center gap-1 whitespace-nowrap px-2.5 py-1.5 font-display text-[11px] uppercase leading-none"
            data-show={flash}
            data-testid="mascot-bubble"
          >
            <span>{t('mascot.hello')}</span>
            <span className="flex items-center gap-1 font-body text-[12px] font-bold normal-case">
              {t('mascot.write')} <IconWhatsApp width="14" height="14" />
            </span>
          </span>
        </span>
        <a
          href={waLink(generalMessage(lang))}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={t('mascot.helloAria')}
          data-testid="mascot-whatsapp"
          className="vv-mascot-act pointer-events-auto block w-full"
        >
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
        </a>
        {down && (
          <button
            type="button"
            onClick={goUp}
            aria-label={t('mascot.backToTop')}
            className="vv-pop vv-up-pill pointer-events-auto absolute -bottom-1 left-1/2 flex min-h-[32px] -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-brand px-2.5 font-mono text-xs font-bold"
          >
            {t('mascot.up')}
          </button>
        )}
        <button
          type="button"
          onClick={hide}
          aria-label={t('mascot.hide')}
          title={t('mascot.hide')}
          className="vv-mascot-close vv-press pointer-events-auto absolute right-3 top-2 flex h-8 w-8 items-center justify-center rounded-brand bg-card text-navy shadow-hard-sm"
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
  const bottom = pathname.startsWith('/p/') ? 'bottom-[164px]' : 'bottom-[88px]'

  return (
    <button
      type="button"
      data-testid="mascot-top"
      onClick={scrollToTop}
      aria-label={t('mascot.backToTop')}
      title={t('mascot.backToTop')}
      className={`vv-pop vv-fab fixed right-4 z-20 h-14 w-14 rounded-full lg:hidden ${bottom}`}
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

/** WhatsApp siempre a mano (CTA de contacto): abajo a la derecha, bajo la mascota. */
function WhatsAppButton() {
  const { t, lang } = useLocale()
  const { pathname } = useLocation()
  // En la ficha de producto el celular tiene la barra de compra fija abajo: el botón sube por encima.
  const bottom = pathname.startsWith('/p/') ? 'bottom-[92px] lg:bottom-5' : 'bottom-5'
  return (
    <a
      href={waLink(generalMessage(lang))}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t('nav.contactAria')}
      title={t('nav.contactAria')}
      data-testid="whatsapp-fab"
      className={`vv-fab vv-fab-wa fixed right-4 z-20 flex h-14 w-14 items-center justify-center rounded-full ${bottom}`}
    >
      <IconWhatsApp width="28" height="28" />
    </a>
  )
}

export default function FloatingMascot() {
  return (
    <>
      <DesktopMascot />
      <MiniMascot />
      <WhatsAppButton />
    </>
  )
}
