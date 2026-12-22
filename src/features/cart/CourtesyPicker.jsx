// Cortesía en el carrito (regla oficial): bajo el mínimo, cuánto falta; desde el mínimo, elegir hasta 1 cortesía GRATIS
// en total y, si el modelo tiene precio, unidades adicionales pagadas. Lo gratis y los montos salen de courtesyQuote
// (src/shared/courtesies.js), la misma función con la que cobra izipay-create-payment.
import { useCallback, useEffect, useState } from 'react'
import { safeStorage } from '../../lib/storage.js'
import { useLocale } from '../../lib/locale.jsx'
import { canAddCourtesy, courtesyExtraPrice, courtesyText, sanitizeCourtesyPicks } from '../../shared/courtesies.js'
import { CourtesyImage } from '../policies/CourtesyList.jsx'

export const COURTESY_PICKS_KEY = 'vv:cart:courtesies:v1'

/** Elecciones [{ id, qty }] guardadas junto al carrito. */
export function useCourtesyPicks() {
  const [picks, setPicks] = useState(() => sanitizeCourtesyPicks(safeStorage.get(COURTESY_PICKS_KEY, [])))
  useEffect(() => { safeStorage.set(COURTESY_PICKS_KEY, picks) }, [picks])
  const setQty = useCallback((id, qty) => setPicks((list) => {
    const n = Math.max(0, Math.floor(Number(qty) || 0))
    if (!n) return list.filter((p) => p.id !== id)
    return list.some((p) => p.id === id) ? list.map((p) => (p.id === id ? { ...p, qty: n } : p)) : [...list, { id, qty: n }]
  }), [])
  const reset = useCallback(() => setPicks([]), [])
  return { picks, setPicks, setQty, reset }
}

/** "1 × GRATIS + 2 × adicional S/ 15.00" de una línea de courtesyQuote (un adicional sin precio no se muestra). */
export function courtesyLineText(t, money, line) {
  const parts = []
  if (line.freeQty > 0) parts.push(t('cart.courtesy.freeQty', { n: line.freeQty }))
  if (line.paidQty > 0 && line.unitExtraPen != null) {
    parts.push(t('cart.courtesy.extraQty', { n: line.paidQty, amount: money(line.unitExtraPen) }))
  }
  return parts.join(' + ')
}

/**
 * @param {{ courtesies: object[], picks: Array<{id, qty}>, onQty: (id, qty) => void, quote: object,
 *           productsPen: number, minPen: number, notice?: string|null }} props
 */
export default function CourtesyPicker({ courtesies, picks, onQty, quote, productsPen, minPen, notice = null }) {
  const { t, lang, money } = useLocale()
  if (!courtesies.length) return null
  const opts = { productsPen, minPen }

  if (!quote.eligible) {
    return (
      <div className="space-y-1" data-testid="courtesy-missing">
        {notice && <p role="status" className="text-sm font-bold" data-testid="courtesy-removed">{notice}</p>}
        <p className="flex items-center gap-2 rounded-brand bg-[var(--color-primary-tint)] px-3 py-2 text-sm" style={{ border: 'var(--border-hard)' }}>
          <span aria-hidden="true" className="font-display">^ ^</span>
          <span>{t('cart.courtesy.missing', { amount: money(quote.missingPen) })}</span>
        </p>
      </div>
    )
  }

  const byId = new Map(quote.lines.map((l) => [l.id, l]))
  return (
    <section className="vv-box p-4" aria-labelledby="courtesy-title" data-testid="courtesy-picker">
      <div className="flex flex-wrap items-center gap-2">
        <h3 id="courtesy-title" className="font-title text-base font-bold">{t('cart.courtesy.title')}</h3>
        <span className="vv-sticker vv-sticker-cyan px-1.5 py-0.5 text-xs" style={{ transform: 'rotate(-2deg)' }}>{t('courtesies.free')}</span>
      </div>
      <p className="mt-1 text-sm text-muted">{t('cart.courtesy.hint')}</p>
      <ul className="mt-3 max-h-80 space-y-2 overflow-y-auto pr-1" aria-label={t('cart.courtesy.list')}>
        {courtesies.map((c) => {
          const title = courtesyText(c, 'title', lang)
          const qty = picks.find((p) => p.id === c.id)?.qty ?? 0
          const line = byId.get(c.id)
          const extra = courtesyExtraPrice(c)
          // con precio, el + sigue sumando adicionales pagados; sin precio, se bloquea al llegar al cupo gratis
          const canAdd = canAddCourtesy(picks, courtesies, c.id, opts)
          const btn = 'flex h-11 w-11 items-center justify-center font-mono text-lg font-bold disabled:opacity-40'
          return (
            <li key={c.id} className="flex items-center gap-2" data-testid={`courtesy-option-${c.id}`}>
              <CourtesyImage url={c.image_url} className="h-12 w-12 shrink-0 rounded-[3px]" />
              <div className="min-w-0 flex-1">
                <p className="break-words text-sm font-semibold leading-snug">{title}</p>
                {extra != null && <p className="font-mono text-xs text-muted" data-testid="courtesy-rate">{t('courtesies.extraNote', { amount: money(extra) })}</p>}
                {line && courtesyLineText(t, money, line) && (
                  <p className="font-mono text-xs font-bold" data-testid="courtesy-line">{courtesyLineText(t, money, line)}</p>
                )}
              </div>
              <div className="inline-flex shrink-0 items-center rounded-brand bg-card" style={{ border: 'var(--border-hard)' }} role="group" aria-label={t('cart.courtesy.qtyOf', { title })}>
                <button type="button" className={btn} disabled={qty === 0} onClick={() => onQty(c.id, qty - 1)} aria-label={t('cart.courtesy.less', { title })}>−</button>
                <span className="min-w-[2ch] text-center font-mono font-bold" aria-live="polite">{qty}</span>
                <button
                  type="button"
                  className={btn}
                  disabled={!canAdd}
                  onClick={() => onQty(c.id, qty + 1)}
                  aria-label={t('cart.courtesy.add', { title })}
                >+</button>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
