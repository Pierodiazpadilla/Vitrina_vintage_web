// Mascota flotante + WhatsApp, abajo a la derecha (el header ya no tiene "Contactar").
// · PC (≥1024 px): la mascota flota abajo a la derecha y se desfasa con un resorte al hacer scroll.
//   WhatsApp va acoplado como insignia circular (48 px, turquesa) en su esquina inferior derecha; la × arriba.
//   Clic en la mascota o en la insignia → WhatsApp de la tienda (pestaña nueva). El globito retro (hover, foco o un
//   momento al cruzar los 300 px) saluda e invita a escribir; con el footer en pantalla no sale, para no tapar sus
//   enlaces. Tras bajar 300 px aparece "↑ Subir", centrado justo
//   debajo de la mascota y sin nada más debajo.
//   La × la oculta solo en esta visita (estado de React): al recargar (F5) vuelve a aparecer. Oculta la mascota,
//   queda el botón circular de WhatsApp en la esquina (y "↑ Subir" sobre él tras bajar), para no perder el contacto.
//   El contenedor no recibe clics (pointer-events-none): nunca bloquea filtros ni tarjetas, solo la mascota,
//   la × y la pastilla son clicables.
//   Si algo marcado con data-mascot-avoid (la consola, Ver condiciones) pasa por su sitio, se hace a un lado.
// · Celular y tablet (<1024 px): WhatsApp circular abajo a la derecha y, tras bajar 280 px, encima un botón con la
//   mascota y una pastilla ↑ que vuelve arriba. La consola ocupa todo el ancho: al pasar por su sitio los empuja
//   hacia arriba, sobre su borde; si ahí tampoco caben, se esconden hasta que deje sitio.
// La imagen sigue store_settings.mascot_variant (navideña o normal).
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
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

/** true mientras el footer está en pantalla. Sin IntersectionObserver queda en false: el globito funciona como siempre. */
function useFooterInView(enabled) {
  const [inView, setInView] = useState(false)
  useEffect(() => {
    const footer = document.getElementById('pie-de-pagina')
    if (!enabled || !footer || typeof IntersectionObserver === 'undefined') return undefined
    const io = new IntersectionObserver((entries) => setInView(entries.at(-1).isIntersecting))
    io.observe(footer)
    return () => io.disconnect()
  }, [enabled])
  return inView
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

/** Aire entre la mascota y lo que esquiva. Su globito sobresale hasta 16 px por lado: quedan 12 libres. */
const DODGE_GAP = 28

/**
 * Cuánto se corre a la izquierda para no tapar nada marcado con data-mascot-avoid. 0 si no se cruzan.
 * @param {{ left: number, right: number, top: number, bottom: number }} mascot  su sitio normal
 * @param {typeof mascot[]} targets
 */
export function dodgeOffset(mascot, targets) {
  let shift = 0
  // de derecha a izquierda: al esquivar uno puede quedar sobre el siguiente
  for (const t of [...targets].sort((a, b) => b.left - a.left)) {
    const crosses = t.right > t.left
      && mascot.left - shift - DODGE_GAP < t.right && mascot.right - shift + DODGE_GAP > t.left
      && mascot.top - DODGE_GAP < t.bottom && mascot.bottom + DODGE_GAP > t.top
    if (crosses) shift = Math.ceil(mascot.right + DODGE_GAP - t.left)
  }
  return shift
}

/** La mascota se hace a un lado mientras algo marcado pasa por su sitio, y vuelve sola. */
function useDodge(ref, enabled) {
  const { pathname } = useLocation()
  useEffect(() => {
    const el = ref.current
    if (!enabled || !el) return undefined
    let frame = 0
    let shift = 0
    const place = () => {
      frame = 0
      const targets = [...document.querySelectorAll('[data-mascot-avoid]')].map((n) => n.getBoundingClientRect())
      // su sitio normal: el derecho y el alto no dependen del corrimiento en curso
      const right = document.documentElement.clientWidth - (parseFloat(getComputedStyle(el).right) || 0)
      const { top, bottom } = el.getBoundingClientRect()
      // el globito va encima, separado por su margen (mb-3)
      const bubble = el.querySelector('[data-bubble]')?.offsetHeight ?? 0
      const next = dodgeOffset({ left: right - el.offsetWidth, right, top: top - (bubble && bubble + 12), bottom }, targets)
      if (next === shift) return
      shift = next
      el.style.transform = shift ? `translateX(${-shift}px)` : ''
    }
    const later = () => { frame ||= requestAnimationFrame(place) }
    later()
    window.addEventListener('scroll', later, { passive: true })
    window.addEventListener('resize', later)
    // la barra aparece cuando llegan las cortesías: cambia el alto de la página
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(later)
    observer?.observe(document.body)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', later)
      window.removeEventListener('resize', later)
      observer?.disconnect()
      el.style.transform = ''
    }
  }, [ref, enabled, pathname])
}

const LIFT_GAP = 8

/**
 * Celular: cuánto sube un botón flotante para no tapar la consola. null = no cabe entre el header y la consola.
 * @param {{ top: number, bottom: number, left: number, right: number }} box  su sitio normal
 * @param {typeof box} target
 * @param {number} ceiling  borde inferior del header
 * @param {number} [atLeast]  lo que ya subió el botón de abajo: suben juntos
 */
export function liftOffset(box, target, ceiling, atLeast = 0) {
  const crosses = (up) => target.bottom > target.top && box.left < target.right && box.right > target.left
    && box.top - up < target.bottom + LIFT_GAP && box.bottom - up > target.top - LIFT_GAP
  const up = crosses(atLeast) ? Math.ceil(box.bottom - target.top + LIFT_GAP) : atLeast
  return up && box.top - up < ceiling + LIFT_GAP ? null : up
}

/**
 * Los botones flotantes sueltos (data-mobile-fab, de abajo hacia arriba) dejan libre la consola: en celular suben; en
 * PC, donde solo queda WhatsApp si se cerró la mascota, se corre a la izquierda como ella.
 */
function useClearConsole(mini, hidden) {
  const { pathname } = useLocation()
  // Antes de pintar: un botón que acaba de aparecer (mini, hidden) ya sale en su sitio
  useLayoutEffect(() => {
    let frame = 0
    const place = () => {
      frame = 0
      const target = document.querySelector('[data-mascot-avoid="console"]')?.getBoundingClientRect()
      const ceiling = document.querySelector('.vv-header')?.getBoundingClientRect().bottom ?? 0
      let up = 0
      for (const el of document.querySelectorAll('[data-mobile-fab]')) {
        const { bottom, right } = getComputedStyle(el)
        const low = window.innerHeight - (parseFloat(bottom) || 0)
        const far = document.documentElement.clientWidth - (parseFloat(right) || 0)
        // Vin sobresale del círculo por arriba
        const box = { bottom: low, top: low - el.offsetHeight - (Number(el.dataset.mobileFab) || 0), right: far, left: far - el.offsetWidth }
        if (window.innerWidth >= 1024) {
          const shift = target ? dodgeOffset(box, [target]) : 0
          el.style.translate = shift ? `${-shift}px 0` : ''
          el.style.visibility = ''
          continue
        }
        const next = target && el.offsetHeight ? liftOffset(box, target, ceiling, up ?? 0) : 0
        el.style.translate = next ? `0 ${-next}px` : ''
        el.style.visibility = next === null ? 'hidden' : ''
        up = next
      }
    }
    const later = () => { frame ||= requestAnimationFrame(place) }
    place()
    window.addEventListener('scroll', later, { passive: true })
    window.addEventListener('resize', later)
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(later)
    observer?.observe(document.body)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', later)
      window.removeEventListener('resize', later)
      observer?.disconnect()
    }
  }, [pathname, mini, hidden])
}

function DesktopMascot({ hidden, onHide }) {
  const { t, lang } = useLocale()
  const mascotSrc = useMascotSrc()
  const springRef = useRef(null)
  const boxRef = useRef(null)
  const down = useScrolledPast(DESKTOP_SCROLL_THRESHOLD - 1)
  const flash = useFlash(down)
  const footerInView = useFooterInView(!hidden)
  useScrollSpring(springRef, !hidden)
  useDodge(boxRef, !hidden)
  if (hidden) return null

  const hide = (e) => {
    e.stopPropagation()
    e.preventDefault()
    onHide()
  }
  const goUp = (e) => {
    e.stopPropagation()
    e.preventDefault()
    scrollToTop()
  }

  return (
    // Abajo a la derecha, con margen al borde para que el globito no se corte y sitio debajo para "↑ Subir".
    // El envoltorio deja pasar los clics.
    <div
      ref={boxRef}
      data-testid="mascot-desktop"
      className="vv-mascot pointer-events-none fixed bottom-14 right-6 z-20 hidden w-28 lg:flex xl:w-32 2xl:w-36"
    >
      <div ref={springRef} className="vv-mascot-body relative w-full">
        {/* Globito: decorativo y sin clics (el nombre accesible está en el enlace) */}
        <span data-bubble className="pointer-events-none absolute inset-x-0 bottom-full mb-3 flex justify-center" aria-hidden="true">
          <span
            className="vv-bubble flex flex-col items-center gap-1.5 whitespace-nowrap px-3 py-2 font-display text-[12px] uppercase leading-none tracking-wide"
            data-show={flash && !footerInView}
            data-muted={footerInView}
            data-testid="mascot-bubble"
          >
            <span>{t('mascot.hello')}</span>
            {/* "¡Escríbenos!" y el ícono de WhatsApp en la misma línea */}
            <span className="inline-flex flex-nowrap items-center gap-1.5 whitespace-nowrap font-body text-[12px] font-bold normal-case" data-testid="mascot-write">
              <span>{t('mascot.write')}</span>
              <IconWhatsApp width="15" height="15" className="shrink-0" />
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
        {/* WhatsApp acoplado: insignia circular en la esquina inferior derecha del personaje (no tapa la cara) */}
        <a
          href={waLink(generalMessage(lang))}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          aria-label={t('nav.contactAria')}
          title={t('nav.contactAria')}
          data-testid="mascot-wa-badge"
          className="vv-fab vv-wa-badge pointer-events-auto absolute -right-2 bottom-1 z-10 flex h-12 w-12 items-center justify-center rounded-full"
        >
          <IconWhatsApp width="26" height="26" />
        </a>
        {down && (
          <button
            type="button"
            onClick={goUp}
            aria-label={t('mascot.backToTop')}
            data-testid="mascot-up"
            className="vv-pop vv-up-pill pointer-events-auto absolute left-1/2 top-[calc(100%+0.5rem)] flex min-h-[32px] -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-brand px-2.5 font-mono text-xs font-bold"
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
  // En la ficha de producto el celular tiene la barra de compra fija abajo: el botón sube por encima.
  const bottom = pathname.startsWith('/p/') ? 'bottom-[164px]' : 'bottom-[88px]'

  return (
    <button
      type="button"
      data-testid="mascot-top"
      data-mobile-fab="24"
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

/**
 * WhatsApp siempre a mano (CTA de contacto), abajo a la derecha. En PC solo cuando la mascota está oculta
 * (con la mascota visible, WhatsApp va acoplado a ella).
 */
function WhatsAppButton({ desktop }) {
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
      data-mobile-fab
      className={`vv-fab vv-wa-badge fixed right-4 z-20 flex h-14 w-14 items-center justify-center rounded-full ${bottom} ${desktop ? '' : 'lg:hidden'}`}
    >
      <IconWhatsApp width="28" height="28" />
    </a>
  )
}

/** PC con la mascota oculta: "↑ Subir" sobre el botón de WhatsApp, tras bajar 300 px. */
function DesktopUpPill() {
  const { t } = useLocale()
  const down = useScrolledPast(DESKTOP_SCROLL_THRESHOLD - 1)
  if (!down) return null
  return (
    <button
      type="button"
      onClick={scrollToTop}
      aria-label={t('mascot.backToTop')}
      data-testid="mascot-up-alone"
      className="vv-pop vv-up-pill fixed bottom-[88px] right-4 z-20 hidden min-h-[32px] w-14 items-center justify-center whitespace-nowrap rounded-brand px-1 font-mono text-xs font-bold lg:flex"
    >
      {t('mascot.up')}
    </button>
  )
}

export default function FloatingMascot() {
  const [hidden, setHidden] = useState(false) // solo esta visita: sin localStorage ni sessionStorage
  const mini = useScrolledPast(MINI_SCROLL_THRESHOLD)
  useClearConsole(mini, hidden)
  return (
    <>
      <DesktopMascot hidden={hidden} onHide={() => setHidden(true)} />
      {hidden && <DesktopUpPill />}
      {/* de abajo hacia arriba en pantalla (useClearConsole) */}
      <WhatsAppButton desktop={hidden} />
      {mini && <MiniMascot />}
    </>
  )
}
