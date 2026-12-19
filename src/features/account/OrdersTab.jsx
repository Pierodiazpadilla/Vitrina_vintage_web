// Pestaña "Mis pedidos": pagos en línea vinculados a la cuenta (orders.user_id), del más nuevo al más antiguo.
import { useEffect, useState } from 'react'
import { useCustomer } from '../../lib/customer.jsx'
import { useLocale } from '../../lib/locale.jsx'
import { WHATSAPP_DISPLAY } from '../../shared/contact.js'
import { formatPen, formatUsd } from '../../shared/currency.js'
import { waLink } from '../../shared/whatsapp.js'
import { deliveryRows, deliveryTitle } from '../admin/orderDelivery.js'
import LoadingFace from '../catalog/LoadingFace.jsx'
import { IconWhatsApp } from '../layout/icons.jsx'
import { EmptyState, formatDate } from './ui.jsx'

/** Para el cliente hay tres estados: rechazado, vencido y cancelado son lo mismo (no se cobró). */
const STATUS = {
  paid: { key: 'paid', sticker: 'vv-sticker-cyan' },
  pending_payment: { key: 'pending', sticker: 'vv-sticker-navy' },
}
const CLOSED = { key: 'cancelled', sticker: '' }

const caption = 'text-xs font-bold uppercase tracking-wide text-muted'

function Amount({ label, value }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className="shrink-0 font-mono">{value}</dd>
    </div>
  )
}

function OrderCard({ order }) {
  const { t, lang } = useLocale()
  const status = STATUS[order.status] ?? CLOSED
  const items = Array.isArray(order.items) ? order.items : []
  const fee = Number(order.delivery_details?.payment_fee) || 0
  const extras = [
    Number(order.discount_pen) > 0 && { label: t('orders.discount', { code: order.coupon_code }), value: `-${formatPen(order.discount_pen)}` },
    Number(order.shipping_pen) > 0 && { label: t('orders.shipping'), value: formatPen(order.shipping_pen) },
    fee > 0 && { label: t('orders.fee', { pct: Number(order.delivery_details.payment_fee_pct) }), value: formatPen(fee) },
  ].filter(Boolean)
  return (
    <li className="vv-box space-y-3 p-4 text-sm" data-testid={`my-order-${order.order_code}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="notranslate font-mono text-base font-bold" translate="no">{order.order_code}</p>
          <p className="text-xs text-muted">{formatDate(order.created_at, lang)}</p>
        </div>
        <span className={`vv-sticker shrink-0 px-2 py-0.5 text-xs ${status.sticker}`} style={{ transform: 'rotate(-1deg)' }}>
          {t(`orders.status.${status.key}`)}
        </span>
      </div>

      <div>
        <p className={caption}>{t('orders.items')}</p>
        <ul className="mt-1 space-y-1">
          {items.map((it, i) => (
            <li key={`${it.code}-${it.version ?? ''}-${i}`} className="flex justify-between gap-3">
              <span className="min-w-0 break-words">
                <span className="font-mono">{it.qty} ×</span> {it.title}{it.version ? ` (${it.version})` : ''}
                {it.is_preorder ? ` · ${t('cart.preorderTag')}` : ''}
              </span>
              <span className="shrink-0 font-mono">{formatPen(Number(it.unit_price_pen) * Number(it.qty))}</span>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <p className={caption}>{t('orders.delivery')}</p>
        <p className="mt-1 font-bold">{deliveryTitle(t, order)}</p>
        <dl>
          {deliveryRows(t, order).map((r) => (
            <div key={r.key}>
              <dt className="inline text-muted">{r.label}: </dt>
              <dd className={`inline break-words ${r.mono ? 'font-mono' : ''}`}>{r.value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <dl className="space-y-1 pt-3" style={{ borderTop: 'var(--border-hard)' }}>
        {extras.length > 0 && <Amount label={t('orders.subtotal')} value={formatPen(order.subtotal_pen)} />}
        {extras.map((x) => <Amount key={x.label} {...x} />)}
        <div className="flex items-baseline justify-between gap-3">
          <dt className="font-bold">{t('orders.total')}</dt>
          <dd className="font-mono text-lg font-bold">
            {order.currency === 'USD' ? formatUsd(order.total_charged) : formatPen(order.total_charged)}
          </dd>
        </div>
      </dl>
    </li>
  )
}

function AskLink() {
  const { t } = useLocale()
  return (
    <a href={waLink(t('orders.askMessage'))} target="_blank" rel="noopener noreferrer" className="vv-btn vv-btn-ghost">
      <IconWhatsApp /> {t('orders.ask', { phone: WHATSAPP_DISPLAY })}
    </a>
  )
}

export default function OrdersTab() {
  const { t } = useLocale()
  const { user, listOrders } = useCustomer()
  const userId = user?.id
  const [state, setState] = useState({ loading: true, rows: [], error: false })

  useEffect(() => {
    let alive = true
    listOrders(userId).then(
      (rows) => alive && setState({ loading: false, rows, error: false }),
      () => alive && setState({ loading: false, rows: [], error: true }),
    )
    return () => {
      alive = false
    }
  }, [listOrders, userId])

  return (
    <section aria-labelledby="orders-title" className="space-y-4">
      <div>
        <h2 id="orders-title" className="font-display text-lg">{t('orders.title')}</h2>
        <p className="mt-1 text-sm text-muted">{t('orders.subtitle')}</p>
      </div>
      {state.loading ? (
        <LoadingFace label={t('orders.loading')} />
      ) : state.error ? (
        <p role="alert" className="vv-box p-4 text-sm font-bold">{t('orders.loadError')}</p>
      ) : state.rows.length === 0 ? (
        <div className="vv-box p-4">
          <EmptyState title={t('orders.emptyTitle')}>
            <p>{t('orders.emptyText')}</p>
            <AskLink />
          </EmptyState>
        </div>
      ) : (
        <>
          <ul className="space-y-4">
            {state.rows.map((o) => <OrderCard key={o.id} order={o} />)}
          </ul>
          <div className="space-y-2 text-sm text-muted">
            <p>{t('orders.missing')}</p>
            <AskLink />
          </div>
        </>
      )}
    </section>
  )
}
