// Frase con el nombre de quien juega en una sola línea ("¡Vamos, Ana!", "¡DIVIRTÁMONOS ANA!"): solo el nombre se corta,
// sin traducir, y el texto completo queda en title. Así un alias largo no empuja ni agranda la consola.
import { useLayoutEffect, useRef, useState } from 'react'
import { useLocale } from '../../lib/locale.jsx'

const MARK = '\u0000'
const ELLIPSIS = '…'

let canvas = null
/** Ancho del texto con la fuente real del elemento (sin tocar el DOM que maneja React). */
function measure(el, text) {
  canvas ??= document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return 0
  const style = getComputedStyle(el)
  ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
  const spacing = parseFloat(style.letterSpacing) || 0
  return ctx.measureText(text).width + spacing * Array.from(text).length
}

/**
 * El corte de `text-overflow: ellipsis` deja un hueco entre "…" y el "!" (corta por letra y le sobra ancho). Aquí se
 * busca cuántas letras caben y se escribe el "…" a mano: el nombre queda a su medida y el cierre, pegado.
 * `truncate` sigue como respaldo (sin medidas, como en las pruebas, se ve el nombre entero).
 */
function useFittedName(name, nameRef) {
  const [shown, setShown] = useState(name)
  useLayoutEffect(() => {
    const el = nameRef.current
    const box = el?.parentElement
    if (!el || !box) return undefined
    const chars = Array.from(name)
    const fit = () => {
      if (!box.clientWidth) return setShown(name)
      const others = [...box.children].filter((c) => c !== el).reduce((sum, c) => sum + c.getBoundingClientRect().width, 0)
      const room = box.clientWidth - others - 1
      if (measure(el, name) <= room) return setShown(name)
      let lo = 0
      let hi = chars.length - 1
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1
        if (measure(el, chars.slice(0, mid).join('').trimEnd() + ELLIPSIS) <= room) lo = mid
        else hi = mid - 1
      }
      return setShown(chars.slice(0, Math.max(1, lo)).join('').trimEnd() + ELLIPSIS)
    }
    fit()
    let alive = true
    document.fonts?.ready?.then(() => alive && fit()) // Roneva y DM Sans llegan después del primer pintado
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit)
    observer?.observe(box)
    return () => {
      alive = false
      observer?.disconnect()
    }
  }, [name, nameRef])
  return shown
}

/** `textKey` recibe { name }; `upper` pasa el nombre a mayúsculas (títulos en Roneva). */
export default function NamedLine({ as: Tag = 'span', textKey, name, upper = false, className = '', testId, nameTestId }) {
  const { t, lang } = useLocale()
  const nameRef = useRef(null)
  const display = upper ? name.toLocaleUpperCase(lang) : name
  const shown = useFittedName(display, nameRef)
  const [before, after = ''] = t(textKey, { name: MARK }).split(MARK)
  return (
    <Tag title={t(textKey, { name: display })} className={`flex min-w-0 ${className}`} data-testid={testId}>
      <span className="shrink-0 whitespace-pre">{before}</span>
      <span ref={nameRef} translate="no" className="notranslate min-w-0 truncate" data-testid={nameTestId}>{shown}</span>
      <span className="shrink-0">{after}</span>
    </Tag>
  )
}
