import { subtotal, surchargeFor } from '../../shared/pricing.js'
import { paymentById } from '../../shared/checkoutRules.js'
import { formatUsd } from '../../shared/currency.js'
import { paymentLabel, shippingLabel, surchargeNote } from '../../shared/labels.js'
import { useLocale } from '../../lib/locale.jsx'

/** Montos del pedido con las mismas reglas que el mensaje (pricing.js). */
export function orderTotals(items, paymentId, country) {
  const sub = subtotal(items)
  const s = surchargeFor(paymentId, sub, country)
  return { sub, surcharge: s, total: Math.round((sub + s.amount) * 100) / 100 }
}

export default function OrderSummary({ items, paymentId, country, deliveryId }) {
  const { t, money, total: totalText, currency } = useLocale()
  const { sub, surcharge, total } = orderTotals(items, paymentId, country)
  const method = paymentById(paymentId)
  const note = surchargeNote(t, paymentId, surcharge)
  const row = 'flex items-baseline justify-between gap-4'
  return (
    <div className="space-y-1.5 text-[15px]" data-testid="order-summary">
      <div className={row}>
        <span>{t('summary.subtotal')}</span>
        <span className="whitespace-nowrap font-mono">{money(sub)}</span>
      </div>
      {surcharge.percent > 0 && (
        <div className={row}>
          <span>{t('summary.surcharge', { method: method ? paymentLabel(t, method) : '', percent: surcharge.percent })}</span>
          <span className="whitespace-nowrap font-mono">{money(surcharge.amount)}</span>
        </div>
      )}
      {surcharge.fixedUsd > 0 && (
        <div className={row}>
          <span>{t('summary.paypalFixed')}</span>
          <span className="whitespace-nowrap font-mono">+ {currency === 'USD' ? formatUsd(surcharge.fixedUsd) : `$${surcharge.fixedUsd} USD`}</span>
        </div>
      )}
      {note && <p className="text-sm text-muted">{note}</p>}
      <div className={`${row} pt-1.5`} style={{ borderTop: 'var(--border-hard)' }}>
        <span className="font-bold">{t('summary.total')}</span>
        <span className="font-mono text-xl font-bold" data-testid="order-total">{currency === 'USD' ? totalText(total, surcharge.fixedUsd) : money(total)}</span>
      </div>
      {deliveryId && (
        <div className={row}>
          <span>{t('summary.shipping')}</span>
          <span className="text-right text-sm">{shippingLabel(t, deliveryId)}</span>
        </div>
      )}
    </div>
  )
}
