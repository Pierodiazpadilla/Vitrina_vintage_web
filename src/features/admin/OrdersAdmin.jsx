// Pedidos pagados en línea con Izipay: el dueño ve código, cliente, productos, entrega, monto y estado.
// Las órdenes las crean y confirman las Edge Functions (izipay-create-payment / izipay-webhook); aquí solo se
// borran las cerradas sin cobro (rechazadas, canceladas o vencidas): la RLS impide borrar pagadas o pendientes.
import { useCallback, useEffect, useId, useMemo, useState } from 'react'
import { useLocale } from '../../lib/locale.jsx'
import { copyText } from '../../lib/clipboard.js'
import { formatPen, formatUsd } from '../../shared/currency.js'
import { normalizeText } from '../../shared/text.js'
import { ORDER_STATUSES } from '../../shared/izipay.js'
import LoadingFace from '../catalog/LoadingFace.jsx'
import { CLOSED_ORDER_STATUSES, useAdminApi } from './adminApi.js'
import { deliveryRows, deliveryTitle, hasShippingAddress, shippingBlock } from './orderDelivery.js'

export const ORDER_FILTERS = ['all', 'paid', 'pending_payment', 'closed']

export const isClosedOrder = (o) => CLOSED_ORDER_STATUSES.includes(o.status)

/** Filtro de la lista: todos, pagados, pendientes o cerrados (rechazados, cancelados, vencidos). */
export function filterOrders(rows, filter) {
  if (filter === 'all') return rows
  if (filter === 'closed') return rows.filter(isClosedOrder)
  return rows.filter((o) => o.status === filter)
}

/** Búsqueda rápida por código (VV-…), cliente, correo o teléfono; sin tildes ni espacios en el teléfono. */
export function searchOrders(rows, query) {
  const q = normalizeText(query)
  if (!q) return rows
  const digits = q.replace(/\D/g, '')
  return rows.filter((o) => {
    const text = normalizeText([o.order_code, o.customer_name, o.customer_email].join(' '))
    if (text.includes(q)) return true
    return digits.length >= 3 && String(o.customer_phone ?? '').replace(/\D/g, '').includes(digits)
  })
}

/** Totales de la vista: cuántos pagados y cuánto suman en soles. */
export function paidSummary(rows) {
  const paid = rows.filter((o) => o.status === 'paid')
  return { count: paid.length, totalPen: Math.round(paid.reduce((n, o) => n + Number(o.total_pen || 0), 0) * 100) / 100 }
}

const fmtDate = (iso, lang) => (iso
  ? new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'es-PE', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Lima' }).format(new Date(iso))
  : '—')

/** "Subtotal · Envío · Descuento · Cortesías adicionales · Comisión Izipay · total" en soles; los opcionales solo si los hubo. */
export function amountBreakdown(t, order) {
  const fee = Number(order.delivery_details?.payment_fee) || 0
  const extra = Number(order.delivery_details?.courtesies_extra_pen) || 0
  return [
    t('admin.orders.breakdown', { sub: formatPen(order.subtotal_pen), shipping: formatPen(order.shipping_pen) }),
    Number(order.discount_pen) > 0 && t('admin.orders.discount', { amount: formatPen(order.discount_pen) }),
    order.coupon_code,
    extra > 0 && t('admin.orders.courtesyExtra', { amount: formatPen(extra) }),
    fee > 0 && t('admin.orders.paymentFee', { pct: Number(order.delivery_details.payment_fee_pct), amount: formatPen(fee) }),
    (fee > 0 || extra > 0) && formatPen(order.total_pen),
  ].filter(Boolean).join(' · ')
}

const STICKER = { paid: 'vv-sticker-cyan', pending_payment: 'vv-sticker-navy' }
const label = 'text-[10px] font-bold uppercase tracking-wide text-muted'

function DeliveryData({ order }) {
  const { t } = useLocale()
  const rows = deliveryRows(t, order)
  if (!rows.length) return null
  return (
    <dl className="mt-1 space-y-0.5" data-testid="order-delivery-data">
      {rows.map((r) => (
        <div key={r.key}>
          <dt className="inline text-muted">{r.label}: </dt>
          <dd className={`inline break-words ${r.mono ? 'font-mono' : ''}`}>{r.value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Copia destinatario y dirección en un clic; el propio botón confirma el resultado. */
function CopyShipping({ order }) {
  const { t } = useLocale()
  const [result, setResult] = useState(null)
  useEffect(() => {
    if (!result) return undefined
    const timer = setTimeout(() => setResult(null), 2500)
    return () => clearTimeout(timer)
  }, [result])
  return (
    <button
      type="button"
      className="vv-btn vv-btn-ghost mt-1.5 min-h-[44px] px-3 text-xs"
      onClick={async () => setResult((await copyText(shippingBlock(t, order))) ? 'copied' : 'copyError')}
    >
      <span aria-live="polite">{t(`admin.orders.${result ?? 'copyShipping'}`)}</span>
    </button>
  )
}

function OrderCard({ order, onDelete, busy }) {
  const { t, lang } = useLocale()
  const items = Array.isArray(order.items) ? order.items : []
  return (
    <li className="vv-box flex flex-col gap-2 p-3.5 text-xs" data-testid={`order-${order.order_code}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="notranslate font-mono text-base font-bold leading-tight" translate="no">{order.order_code}</p>
          <p className="font-mono text-[11px] text-muted">
            {fmtDate(order.created_at, lang)}
            {order.paid_at ? ` · ${t('admin.orders.paidAt', { date: fmtDate(order.paid_at, lang) })}` : ''}
          </p>
        </div>
        <span className={`vv-sticker shrink-0 px-1.5 py-0.5 text-[11px] ${STICKER[order.status] ?? ''}`} style={{ transform: 'rotate(-1deg)' }}>
          {t(`admin.orders.status.${order.status}`, null, order.status)}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="min-w-0">
          <p className={label}>{t('admin.orders.customer')}</p>
          <p className="truncate font-bold">{order.customer_name}</p>
          <p className="truncate"><a className="text-primary-dark underline" href={`mailto:${order.customer_email}`}>{order.customer_email}</a></p>
          <p className="font-mono">{order.customer_phone}</p>
        </div>
        <div className="min-w-0">
          <p className={label}>{t('admin.orders.delivery')}</p>
          <p className="font-bold">{deliveryTitle(t, order)}</p>
          <DeliveryData order={order} />
          {hasShippingAddress(order) && <CopyShipping order={order} />}
        </div>
      </div>

      <div>
        <p className={label}>{t('admin.orders.items')}</p>
        <ul className="font-mono text-[11px] leading-snug">
          {items.map((it, i) => (
            <li key={`${it.code}-${it.version ?? ''}-${i}`}>
              {it.qty} × <span className="notranslate" translate="no">{it.code}</span>{it.version ? ` (${it.version})` : ''} — {it.title} · {formatPen(it.unit_price_pen)}
              {it.is_preorder ? ` · ${t('cart.preorderTag')}` : ''}
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-auto space-y-1 pt-2" style={{ borderTop: 'var(--border-hard)' }}>
        <p className="text-[11px] text-muted" data-testid="order-breakdown">{amountBreakdown(t, order)}</p>
        <div className="flex items-end justify-between gap-2">
          <p className="min-w-0 break-all font-mono text-[11px] text-muted">
            Izipay: {order.izipay_raw_status || '—'}
            {order.izipay_transaction_id ? ` · ${t('admin.orders.transaction')} ${order.izipay_transaction_id}` : ''}
          </p>
          <p className="shrink-0 font-mono text-base font-bold">
            {order.currency === 'USD' ? formatUsd(order.total_charged) : formatPen(order.total_charged)}
          </p>
        </div>
        {isClosedOrder(order) && (
          <button
            type="button"
            className="vv-btn vv-btn-ghost min-h-[44px] w-full px-3 text-xs"
            onClick={() => onDelete(order)}
            disabled={busy}
            aria-label={t('admin.orders.deleteAria', { code: order.order_code })}
          >
            {t('admin.orders.delete')}
          </button>
        )}
      </div>
    </li>
  )
}

export default function OrdersAdmin() {
  const api = useAdminApi()
  const { t } = useLocale()
  const id = useId()
  const [rows, setRows] = useState(null)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)
  const [filter, setFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => {
    setBusy(true)
    return api.listOrders().then(
      (r) => { setRows(r.filter((o) => ORDER_STATUSES.includes(o.status))); setError(null) },
      (e) => setError(e.message),
    ).finally(() => setBusy(false))
  }, [api])

  useEffect(() => {
    load()
  }, [load])

  async function run(task) {
    setBusy(true)
    setNotice(null)
    try {
      await task()
      setError(null)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  function deleteOne(order) {
    if (!window.confirm(t('admin.orders.confirmDelete', { code: order.order_code }))) return
    run(async () => {
      const gone = await api.deleteOrder(order.id)
      setRows((all) => all.filter((o) => o.id !== gone))
      setNotice(t('admin.orders.deleted', { code: order.order_code }))
    })
  }

  function deleteClosed(count) {
    if (!window.confirm(t('admin.orders.confirmCleanup', { n: count }))) return
    run(async () => {
      const gone = new Set(await api.deleteClosedOrders())
      setRows((all) => all.filter((o) => !gone.has(o.id)))
      setNotice(t('admin.orders.cleaned', { n: gone.size }))
    })
  }

  const visible = useMemo(() => searchOrders(filterOrders(rows ?? [], filter), query), [rows, filter, query])
  const summary = useMemo(() => paidSummary(rows ?? []), [rows])
  const closedCount = useMemo(() => (rows ?? []).filter(isClosedOrder).length, [rows])

  if (error && !rows) return <p role="alert" className="p-6 font-bold">{t('admin.orders.loadError', { message: error })}</p>
  if (!rows) return <LoadingFace label={t('admin.orders.loading')} />

  return (
    <main className="mx-auto max-w-7xl space-y-4 px-4 py-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl">{t('admin.orders.title')}</h1>
          <p className="text-sm text-muted">{t('admin.orders.hint')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {closedCount > 0 && (
            <button type="button" className="vv-btn vv-btn-ghost min-h-[44px] px-3 text-sm" onClick={() => deleteClosed(closedCount)} disabled={busy}>
              {t('admin.orders.cleanup', { n: closedCount })}
            </button>
          )}
          <button type="button" className="vv-btn vv-btn-ghost min-h-[44px] px-3 text-sm" onClick={load} disabled={busy}>
            {busy ? t('admin.orders.refreshing') : t('admin.orders.refresh')}
          </button>
        </div>
      </div>

      <p className="font-mono text-sm" data-testid="orders-summary">
        {t('admin.orders.summary', { n: summary.count, total: formatPen(summary.totalPen) })}
      </p>

      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div role="radiogroup" aria-labelledby={`${id}-filter`} className="flex flex-wrap gap-2">
          <span id={`${id}-filter`} className="sr-only">{t('admin.orders.filter')}</span>
          {ORDER_FILTERS.map((f) => (
            <label
              key={f}
              className={`inline-flex min-h-[44px] cursor-pointer items-center rounded-brand px-3 text-sm font-bold ${filter === f ? 'bg-navy text-card' : 'bg-card'}`}
              style={{ border: 'var(--border-hard)' }}
            >
              <input type="radio" name={`${id}-f`} className="sr-only" checked={filter === f} onChange={() => setFilter(f)} />
              {t(`admin.orders.filter.${f}`)} <span className="ml-1 font-mono">({filterOrders(rows, f).length})</span>
            </label>
          ))}
        </div>
        <label className="block md:w-80">
          <span className="sr-only">{t('admin.orders.search')}</span>
          <input
            type="search"
            className="vv-input"
            placeholder={t('admin.orders.searchPlaceholder')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>

      {notice && <p role="status" className="text-sm font-bold">{notice}</p>}
      {error && <p role="alert" className="text-sm font-bold">{t('admin.orders.actionError', { message: error })}</p>}

      {visible.length === 0 ? (
        <p className="py-8 text-center text-muted">
          <span className="font-display text-2xl" aria-hidden="true">^ ^</span><br />
          {query ? t('admin.orders.noResults') : t('admin.orders.empty')}
        </p>
      ) : (
        <ul className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3" aria-label={t('admin.orders.title')}>
          {visible.map((o) => <OrderCard key={o.id} order={o} onDelete={deleteOne} busy={busy} />)}
        </ul>
      )}
    </main>
  )
}
