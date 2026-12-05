// Cupón en "Mi lista": se valida con el RPC validate_coupon y se revalida solo cuando cambia el subtotal
// (cantidades, productos) o la sesión. Mientras se revalida, el total usa el último resultado válido
// recalculado al instante con el subtotal nuevo; el envío por WhatsApp espera a que termine.
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { safeStorage } from '../../lib/storage.js'
import { useLocale } from '../../lib/locale.jsx'
import { applyValidated, couponDescription, normalizeCode } from '../../shared/coupons.js'
import { IconClose } from '../layout/icons.jsx'

export const COUPON_KEY = 'vv:coupon:v1'
/** Espera tras el último cambio de la lista antes de preguntarle al servidor. */
export const REVALIDATE_MS = 300

/**
 * @param {number} sub  subtotal en soles
 * @param {{ validateCoupon: Function, userId?: string|null, enabled?: boolean }} deps
 * @returns {{ code, status: 'idle'|'checking'|'applied'|'invalid'|'error', result, coupon: {code, discountPen}|null,
 *            apply: (input: string) => void, remove: () => void }}
 */
export function useCoupon(sub, { validateCoupon, userId = null, enabled = true }) {
  const [code, setCode] = useState(() => {
    const saved = safeStorage.get(COUPON_KEY, '')
    return typeof saved === 'string' ? normalizeCode(saved).slice(0, 32) : ''
  })
  const [nonce, setNonce] = useState(0)
  const [state, setState] = useState({ status: code ? 'checking' : 'idle', result: null, last: null })
  const seq = useRef(0)

  useEffect(() => {
    safeStorage.set(COUPON_KEY, code)
  }, [code])

  useEffect(() => {
    if (!code || !enabled) return undefined
    const mine = ++seq.current
    setState((s) => ({ ...s, status: 'checking' }))
    const timer = setTimeout(async () => {
      try {
        const result = await validateCoupon(code, sub)
        if (mine !== seq.current) return
        setState({ status: result.valid ? 'applied' : 'invalid', result, last: result.valid ? result : null })
      } catch {
        if (mine === seq.current) setState({ status: 'error', result: null, last: null })
      }
    }, REVALIDATE_MS)
    return () => clearTimeout(timer)
  }, [code, sub, userId, enabled, nonce, validateCoupon])

  const apply = useCallback((input) => {
    const next = normalizeCode(input).slice(0, 32)
    if (!next) return
    setCode(next)
    setNonce((n) => n + 1)
  }, [])

  const remove = useCallback(() => {
    seq.current += 1
    setCode('')
    setState({ status: 'idle', result: null, last: null })
  }, [])

  // descuento vigente: el último válido, recalculado con el subtotal actual (y descartado si ya no llega al mínimo)
  let coupon = null
  let status = state.status
  let result = state.result
  if (code && state.last && (status === 'applied' || status === 'checking')) {
    const now = applyValidated(state.last, sub)
    if (now.valid) coupon = { code: now.code, discountPen: now.discount_pen, description_es: now.description_es, description_en: now.description_en }
    else if (status === 'applied') {
      status = 'invalid'
      result = now
    }
  }
  return { code, status, result, coupon, apply, remove }
}

function reasonText(t, money, result) {
  const reason = result?.reason ?? 'not_found'
  if (reason === 'min_purchase') return t('coupon.reason.min_purchase', { amount: money(result.min_purchase_pen ?? 0) })
  return t(`coupon.reason.${reason}`, null, t('coupon.reason.not_found'))
}

export default function CouponBox({ state, onNavigateAway }) {
  const { t, money, lang } = useLocale()
  const id = useId()
  const [input, setInput] = useState('')
  const [empty, setEmpty] = useState(false)
  const { code, status, result, coupon, apply, remove } = state

  function onSubmit(e) {
    e.preventDefault()
    if (!normalizeCode(input)) return setEmpty(true)
    setEmpty(false)
    apply(input)
    setInput('')
  }

  return (
    <section className="rounded-brand bg-card p-3" style={{ border: 'var(--border-hard)' }} aria-labelledby={`${id}-title`} data-testid="coupon-box">
      <h3 id={`${id}-title`} className="mb-2 font-title text-base font-bold">{t('coupon.label')}</h3>

      {code ? (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span
              className={`vv-sticker vv-sticker-mono px-2 py-1.5 text-sm ${status === 'applied' || coupon ? 'vv-sticker-cyan' : ''}`}
              style={{ transform: 'rotate(-2deg)' }}
            >
              {code}
            </span>
            <span className="min-w-0 flex-1 text-sm" aria-live="polite">
              {status === 'checking' && <span className="text-muted">{t('coupon.checking')}</span>}
              {status === 'applied' && coupon && <span className="font-bold">{t('coupon.applied', { code })}</span>}
            </span>
            <button type="button" onClick={remove} className="flex h-11 w-11 shrink-0 items-center justify-center" aria-label={t('coupon.remove', { code })}>
              <IconClose />
            </button>
          </div>
          {status === 'applied' && coupon && (
            <p className="text-sm text-muted">{couponDescription(coupon, lang)}</p>
          )}
          {status === 'invalid' && (
            <div role="alert" className="text-sm font-bold">
              <p>{reasonText(t, money, result)}</p>
              {result?.reason === 'login_required' && (
                <Link to="/cuenta" onClick={onNavigateAway} className="vv-btn vv-btn-primary mt-2 w-full">{t('coupon.loginCta')}</Link>
              )}
            </div>
          )}
          {status === 'error' && <p role="alert" className="text-sm font-bold">{t('coupon.error')}</p>}
        </div>
      ) : (
        <form onSubmit={onSubmit} className="flex gap-2" noValidate>
          <label htmlFor={`${id}-code`} className="sr-only">{t('coupon.label')}</label>
          <input
            id={`${id}-code`}
            type="text"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={40}
            placeholder={t('coupon.placeholder')}
            value={input}
            onChange={(e) => {
              setInput(e.target.value.toUpperCase())
              setEmpty(false)
            }}
            className="vv-input min-w-0 flex-1 font-mono uppercase tracking-wider"
          />
          <button type="submit" className="vv-btn vv-btn-navy shrink-0">{t('coupon.apply')}</button>
        </form>
      )}
      {empty && !code && <p role="alert" className="mt-1 text-sm font-bold">{t('coupon.empty')}</p>}
    </section>
  )
}
