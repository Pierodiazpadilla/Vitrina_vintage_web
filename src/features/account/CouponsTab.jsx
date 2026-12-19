// Pestaña "Mis cupones": exclusivos para miembros, con botón para copiar el código.
import { useEffect, useRef, useState } from 'react'
import { useCustomer } from '../../lib/customer.jsx'
import { useLocale } from '../../lib/locale.jsx'
import { copyText } from '../../lib/clipboard.js'
import { couponDescription, couponValueLabel } from '../../shared/coupons.js'
import LoadingFace from '../catalog/LoadingFace.jsx'
import { formatDate } from './ui.jsx'

function CouponTicket({ coupon, index }) {
  const { t, lang, money } = useLocale()
  const [copied, setCopied] = useState(false)
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])

  async function onCopy() {
    if (await copyText(coupon.code)) {
      setCopied(true)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopied(false), 2000)
    }
  }

  const min = Number(coupon.min_purchase_pen) || 0
  return (
    <li className="relative rounded-brand bg-card p-4" style={{ border: 'var(--border-hard)', boxShadow: 'var(--shadow-hard-sm)' }} data-testid={`member-coupon-${coupon.code}`}>
      <span
        className="vv-sticker vv-sticker-cyan absolute -top-3 right-3 text-xs"
        style={{ transform: `rotate(${index % 2 ? 2 : -2}deg)` }}
      >
        {t('members.off', { value: couponValueLabel(coupon, money) })}
      </span>
      <p className="pr-2 text-[15px]">{couponDescription(coupon, lang)}</p>
      <p className="mt-2 space-x-3 font-mono text-xs text-muted">
        {min > 0 && <span>{t('members.min', { amount: money(min) })}</span>}
        {coupon.expires_at && <span>{t('members.expires', { date: formatDate(coupon.expires_at, lang) })}</span>}
      </p>
      <div className="mt-3 flex items-stretch gap-2">
        <code translate="no" className="notranslate flex min-h-[44px] flex-1 items-center justify-center rounded-brand border-2 border-dashed border-[var(--color-navy)] bg-[var(--color-primary-tint)] px-3 font-mono text-lg font-bold tracking-wider">
          {coupon.code}
        </code>
        <button type="button" onClick={onCopy} className="vv-btn vv-btn-primary shrink-0 px-3" aria-label={t('members.copyLabel', { code: coupon.code })}>
          <span aria-live="polite">{copied ? t('members.copied') : t('members.copy')}</span>
        </button>
      </div>
    </li>
  )
}

export default function CouponsTab() {
  const { t } = useLocale()
  const { listMemberCoupons, user } = useCustomer()
  const [state, setState] = useState({ loading: true, coupons: [], error: false })

  useEffect(() => {
    let alive = true
    listMemberCoupons().then(
      (coupons) => alive && setState({ loading: false, coupons, error: false }),
      () => alive && setState({ loading: false, coupons: [], error: true }),
    )
    return () => {
      alive = false
    }
  }, [listMemberCoupons, user?.id])

  return (
    <section className="vv-box p-4 sm:p-6" aria-labelledby="members-title">
      <h2 id="members-title" className="font-display text-lg">{t('members.title')}</h2>
      <p className="mt-1 text-sm text-muted">{t('members.subtitle')}</p>
      {state.loading ? (
        <LoadingFace label={t('layout.loading')} />
      ) : state.error ? (
        <p className="mt-4 text-sm font-bold">{t('members.loadError')}</p>
      ) : state.coupons.length === 0 ? (
        <div className="mt-4 text-center">
          <p className="font-display text-3xl" aria-hidden="true">^ ^</p>
          <p className="mt-2 text-sm text-muted">{t('members.empty')}</p>
        </div>
      ) : (
        <ul className="mt-6 space-y-5">
          {state.coupons.map((c, i) => <CouponTicket key={c.id ?? c.code} coupon={c} index={i} />)}
        </ul>
      )}
    </section>
  )
}
