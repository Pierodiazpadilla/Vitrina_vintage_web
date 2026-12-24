// Barra de cortesías dentro de "Explora tu vitrina" (entre el título y las tarjetas): lleva a sus condiciones.
// Solo aparece con al menos una cortesía activa (el enlace del footer y la pestaña de políticas están siempre).
// El monto es la compra mínima dinámica (store_settings.courtesy_min_purchase_pen): en español, en soles;
// en inglés, en dólares enteros hacia arriba con el tipo de cambio de /admin (sin importar la moneda elegida).
// Queda fija bajo el header (position: sticky) hasta el final de su contenedor en la portada, justo antes del Catálogo:
// ahí el propio contenedor la empuja hacia arriba y sale por detrás del header, sin tapar filtros ni tarjetas.
// Fija, en celular se compacta a una línea de texto con flecha; su hueco conserva el alto para no mover la página.
// Animaciones (.vv-courtesy-* en index.css): solo con prefers-reduced-motion: no-preference y sin mover el layout.
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useCourtesies } from '../../lib/courtesies.js'
import { useLocale } from '../../lib/locale.jsx'
import { useSettings } from '../../lib/storeSettings.js'
import { courtesyMinPen } from '../../shared/courtesies.js'
import { toUsdCeil } from '../../shared/currency.js'
import { IconArrow, IconGift } from '../layout/icons.jsx'

/** 40 → "40"; 55.5 → "55.50". */
const soles = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(2))

/** Fija cuando el centinela (justo encima de la barra) pasó por debajo del header. `height`: su alto antes de fijarse. */
function useStuck(active) {
  const sentinelRef = useRef(null)
  const stripRef = useRef(null)
  const [stuck, setStuck] = useState({ on: false, height: 0 })
  useEffect(() => {
    const sentinel = sentinelRef.current
    if (!active || !sentinel || typeof IntersectionObserver === 'undefined') return undefined
    const root = document.documentElement
    let io
    let margin = null
    const watch = () => {
      const header = Math.round(parseFloat(getComputedStyle(root).getPropertyValue('--header-height'))) || 0
      if (header === margin) return
      margin = header
      io?.disconnect()
      io = new IntersectionObserver(([entry]) => {
        const on = !entry.isIntersecting && entry.boundingClientRect.top < header
        setStuck((s) => (s.on === on ? s : { on, height: on ? stripRef.current?.offsetHeight ?? 0 : 0 }))
      }, { rootMargin: `-${header}px 0px 0px 0px` })
      io.observe(sentinel)
    }
    // el alto real del header lo publica Navbar en <html style="--header-height"> y cambia con el ancho
    const mo = new MutationObserver(watch)
    mo.observe(root, { attributes: true, attributeFilter: ['style'] })
    watch()
    return () => {
      mo.disconnect()
      io?.disconnect()
    }
  }, [active])
  return { sentinelRef, stripRef, stuck }
}

export default function CourtesyStrip({ className = '' }) {
  const { t, lang, rate } = useLocale()
  const { courtesies } = useCourtesies()
  const minPen = courtesyMinPen(useSettings())
  const { sentinelRef, stripRef, stuck } = useStuck(courtesies.length > 0)
  if (!courtesies.length) return null
  const amount = lang === 'en' ? String(toUsdCeil(minPen, rate)) : soles(minPen)
  // La frase es una sola en i18n; aquí solo se resalta la palabra GRATIS / FREE que ya contiene
  const free = t('courtesies.free')
  const [before, after] = t('courtesies.strip', { amount }).split(free)
  return (
    <>
    <div ref={sentinelRef} aria-hidden="true" className="h-px -mb-px" />
    <div ref={stripRef} data-testid="courtesy-sticky" data-stuck={stuck.on} className={`vv-courtesy-sticky ${className}`} style={stuck.on ? { height: stuck.height } : undefined}>
      <Link
        to="/politicas#cortesias"
        data-testid="courtesy-strip"
        className="vv-press vv-courtesy flex w-full flex-col gap-2.5 rounded-brand px-3 py-3 sm:min-h-[56px] sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-4 sm:py-2"
      >
        <span className="flex min-w-0 items-center gap-3">
          <span aria-hidden="true" className="vv-courtesy-gift" data-testid="courtesy-gift"><IconGift width="20" height="20" /></span>
          <span className="min-w-0 font-title text-base font-bold leading-snug sm:text-lg" data-testid="courtesy-strip-text">
            {before}
            {after !== undefined && <><mark className="vv-courtesy-free">{free}</mark>{after}</>}
          </span>
        </span>
        <span className="vv-courtesy-cta" data-mascot-avoid data-testid="courtesy-strip-cta">
          <span className="vv-courtesy-cta-label">{t('courtesies.stripCta')}</span> <IconArrow dir="right" width="14" height="14" />
        </span>
      </Link>
    </div>
    </>
  )
}
