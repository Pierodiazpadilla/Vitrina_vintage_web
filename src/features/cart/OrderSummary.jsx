import { orderTotals } from '../../shared/orderTotals.js'
import { paymentById } from '../../shared/checkoutRules.js'
import { formatPen, formatUsd, toUsd } from '../../shared/currency.js'
import { formatKg } from '../../shared/dhl.js'
import { shippingCountry } from '../../shared/whatsapp.js'
import { paymentLabel, shippingLabel, surchargeNote } from '../../shared/labels.js'
import { useLocale } from '../../lib/locale.jsx'
import { courtesyText } from '../../shared/courtesies.js'
import { courtesyLineText } from './CourtesyPicker.jsx'

/** Montos del pedido: mismas reglas que el mensaje y que el cobro con Izipay (shared/orderTotals.js). */
export { orderTotals }

export default function OrderSummary({ items, paymentId, country, deliveryId, coupon = null, shipping = null, courtesy = null }) {
  const { t, money, total: totalText, currency, rate, lang } = useLocale()
  const courtesyLines = courtesy?.ok ? courtesy.lines : []
  const { sub, discount, courtesyExtra, base, surcharge, paymentFee, paymentFeePct, total } = orderTotals(items, paymentId, country, coupon, shipping?.pricePen, courtesy?.ok ? courtesy.extraTotalPen : 0)
  const priced = shipping?.pricePen != null && !shipping.exceedsMaxWeight
  const method = paymentById(paymentId)
  const note = surchargeNote(t, paymentId, surcharge)
  const row = 'flex items-baseline justify-between gap-4'
  return (
    <div className="space-y-1.5 text-[15px]" data-testid="order-summary">
      <div className={row}>
        <span>{t('summary.subtotal')}</span>
        <span className="notranslate whitespace-nowrap font-mono" translate="no">{money(sub)}</span>
      </div>
      {discount > 0 && (
        <div className={row} data-testid="summary-coupon">
          <span>{t('summary.coupon', { code: coupon.code })}</span>
          {/* descuento en las dos monedas: la elegida arriba y la otra como referencia */}
          <span className="text-right font-mono font-bold">
            <span className="block whitespace-nowrap">-{currency === 'USD' ? formatUsd(toUsd(discount, rate)) : formatPen(discount)}</span>
            <span className="block whitespace-nowrap text-xs font-medium text-muted">≈ -{currency === 'USD' ? formatPen(discount) : formatUsd(toUsd(discount, rate))}</span>
          </span>
        </div>
      )}
      {courtesyLines.length > 0 && (
        <div data-testid="summary-courtesy">
          <div className={row}>
            <span>{t(courtesyExtra > 0 ? 'summary.courtesyExtra' : 'summary.courtesyFree')}</span>
            <span className="notranslate whitespace-nowrap font-mono" translate="no">{courtesyExtra > 0 ? money(courtesyExtra) : t('courtesies.free')}</span>
          </div>
          <ul className="font-mono text-xs text-muted">
            {courtesyLines.map((l) => (
              <li key={l.id}>{courtesyText(l, 'title', lang)}: {courtesyLineText(t, money, l)}</li>
            ))}
          </ul>
        </div>
      )}
      {priced && (
        <div data-testid="summary-dhl">
          <div className={row}>
            <span>{t('summary.dhl', { country: shippingCountry(shipping, lang) })}</span>
            <span className="notranslate whitespace-nowrap font-mono" translate="no">{money(shipping.pricePen)}</span>
          </div>
          <p className="font-mono text-xs text-muted" data-testid="summary-dhl-detail">
            {t('dhl.estimate', { weight: formatKg(shipping.totalWeightKg) })}
          </p>
        </div>
      )}
      {shipping?.exceedsMaxWeight && (
        <p className="text-sm font-bold" data-testid="summary-dhl-heavy">{t('dhl.heavy', { weight: `${Number(shipping.totalWeightKg).toFixed(2)} kg` })}</p>
      )}
      {surcharge.percent > 0 && (
        <div className={row}>
          <span>{t('summary.surcharge', { method: method ? paymentLabel(t, method) : '', percent: surcharge.percent })}</span>
          <span className="notranslate whitespace-nowrap font-mono" translate="no">{money(surcharge.amount)}</span>
        </div>
      )}
      {surcharge.fixedUsd > 0 && (
        <div className={row}>
          <span>{t('summary.paypalFixed')}</span>
          <span className="notranslate whitespace-nowrap font-mono" translate="no">+ {currency === 'USD' ? formatUsd(surcharge.fixedUsd) : `$${surcharge.fixedUsd} USD`}</span>
        </div>
      )}
      {paymentFee > 0 && (
        <div className={row} data-testid="summary-fee">
          <span>{t('summary.paymentFee', { pct: paymentFeePct })}</span>
          {/* en dólares, la diferencia entre los montos ya convertidos: así base + comisión = total, sin céntimos sueltos */}
          <span className="notranslate whitespace-nowrap font-mono" translate="no">
            {currency === 'USD' ? formatUsd(toUsd(total, rate) - toUsd(base, rate)) : formatPen(paymentFee)}
          </span>
        </div>
      )}
      {note && <p className="text-sm text-muted">{note}</p>}
      <div className={`${row} pt-1.5`} style={{ borderTop: 'var(--border-hard)' }}>
        <span className="font-bold">{t(priced ? 'summary.totalWithShipping' : 'summary.total')}</span>
        <span className="notranslate font-mono text-xl font-bold" translate="no" data-testid="order-total">{currency === 'USD' ? totalText(total, surcharge.fixedUsd) : money(total)}</span>
      </div>
      {deliveryId && !priced && (
        <div className={row}>
          <span>{t('summary.shipping')}</span>
          <span className="text-right text-sm">{shippingLabel(t, deliveryId)}</span>
        </div>
      )}
    </div>
  )
}
