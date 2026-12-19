// Pestaña "Direcciones": libreta de envío (customer_addresses). El formulario usa los mismos campos y reglas
// del carrito (DeliveryFields + checkoutRules.js), así lo guardado siempre sirve para comprar.
import { useEffect, useId, useRef, useState } from 'react'
import { useLocale } from '../../lib/locale.jsx'
import { useAddresses } from '../../lib/useAddresses.js'
import { useDhlRates } from '../../lib/dhlRates.js'
import { ADDRESS_LABEL_MAX, addressToCheckout, checkoutToAddress } from '../../shared/addresses.js'
import { deliveryProblems } from '../../shared/checkoutRules.js'
import { deliveryDetails } from '../../shared/izipay.js'
import { locationLabel } from '../../shared/labels.js'
import { deliveryRows, deliveryTitle } from '../admin/orderDelivery.js'
import { DeliveryFields, INITIAL_CHECKOUT, updateCheckout } from '../cart/CheckoutForm.jsx'
import LoadingFace from '../catalog/LoadingFace.jsx'
import { Alert, EmptyState, Field } from './ui.jsx'

function AddressForm({ row, first, onSave, onCancel }) {
  const { t } = useLocale()
  const id = useId()
  const { rates } = useDhlRates()
  const titleRef = useRef(null)
  const [label, setLabel] = useState(row?.label ?? '')
  const [isDefault, setDefault] = useState(row?.is_default ?? first)
  const [form, setForm] = useState(() => (row ? updateCheckout(INITIAL_CHECKOUT, addressToCheckout(row)) : INITIAL_CHECKOUT))
  const [state, setState] = useState({ busy: false, error: null })

  useEffect(() => titleRef.current?.focus(), [])

  async function onSubmit(e) {
    e.preventDefault()
    const missing = [...(label.trim() ? [] : ['address.missingLabel']), ...deliveryProblems(form)]
    if (missing.length) return setState({ busy: false, error: t('address.missing', { list: missing.map((k) => t(k)).join(', ') }) })
    setState({ busy: true, error: null })
    try {
      await onSave({ ...checkoutToAddress(form), label: label.trim(), is_default: isDefault })
    } catch {
      setState({ busy: false, error: t('address.saveError') })
    }
  }

  return (
    <form onSubmit={onSubmit} className="vv-box space-y-6 p-4 sm:p-6" noValidate aria-labelledby={`${id}-title`} data-testid="address-form">
      <h3 id={`${id}-title`} ref={titleRef} tabIndex={-1} className="font-title text-lg font-bold outline-none">
        {t(row ? 'address.editTitle' : 'address.newTitle')}
      </h3>
      <Field
        label={t('address.label')}
        type="text"
        autoComplete="off"
        maxLength={ADDRESS_LABEL_MAX}
        placeholder={t('address.labelPlaceholder')}
        value={label}
        onChange={(e) => setLabel(e.target.value)}
      />
      <DeliveryFields value={form} onChange={setForm} rates={rates} quoted={false} />
      <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-[15px]">
        <input
          type="checkbox"
          checked={isDefault}
          onChange={(e) => setDefault(e.target.checked)}
          className="h-6 w-6 shrink-0 accent-[var(--color-primary-dark)]"
        />
        <span>{t('address.makeDefault')}</span>
      </label>
      {state.error && <Alert>{state.error}</Alert>}
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={state.busy} className="vv-btn vv-btn-primary flex-1">
          {state.busy ? t('account.busy') : t('address.save')}
        </button>
        <button type="button" onClick={onCancel} className="vv-btn vv-btn-ghost">{t('address.cancel')}</button>
      </div>
    </form>
  )
}

function AddressCard({ row, busy, onEdit, onDelete, onDefault }) {
  const { t } = useLocale()
  const [confirming, setConfirming] = useState(false)
  // misma presentación que la entrega de un pedido
  const checkout = addressToCheckout(row)
  const order = { delivery_method: row.courier, delivery_details: deliveryDetails(checkout, null) }
  return (
    <li className="vv-box space-y-3 p-4 text-sm" data-testid={`address-${row.id}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="break-words font-title text-base font-bold">{row.label}</h3>
          <p className="text-muted">{[locationLabel(t, checkout.location), deliveryTitle(t, order)].filter(Boolean).join(' · ')}</p>
        </div>
        {row.is_default && (
          <span className="vv-sticker vv-sticker-cyan shrink-0 px-2 py-0.5 text-xs" style={{ transform: 'rotate(2deg)' }}>{t('address.default')}</span>
        )}
      </div>
      <dl>
        {deliveryRows(t, order).map((r) => (
          <div key={r.key}>
            <dt className="inline text-muted">{r.label}: </dt>
            <dd className={`inline break-words ${r.mono ? 'font-mono' : ''}`}>{r.value}</dd>
          </div>
        ))}
      </dl>
      {confirming ? (
        <div className="space-y-2" role="group" aria-label={t('address.confirmDelete', { label: row.label })}>
          <p className="font-bold">{t('address.confirmDelete', { label: row.label })}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => onDelete(row)} className="vv-btn vv-btn-navy px-3 text-sm">{t('address.confirmYes')}</button>
            <button type="button" autoFocus onClick={() => setConfirming(false)} className="vv-btn vv-btn-ghost px-3 text-sm">{t('address.cancel')}</button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => onEdit(row)} className="vv-btn vv-btn-ghost px-3 text-sm" aria-label={t('address.editOf', { label: row.label })}>{t('address.edit')}</button>
          <button type="button" disabled={busy} onClick={() => setConfirming(true)} className="vv-btn vv-btn-ghost px-3 text-sm" aria-label={t('address.deleteOf', { label: row.label })}>{t('address.delete')}</button>
          {!row.is_default && (
            <button type="button" disabled={busy} onClick={() => onDefault(row)} className="vv-btn vv-btn-ghost px-3 text-sm" aria-label={t('address.makeDefaultOf', { label: row.label })}>{t('address.makeDefault')}</button>
          )}
        </div>
      )}
    </li>
  )
}

export default function AddressesTab() {
  const { t } = useLocale()
  const { loading, rows, error, save, remove, makeDefault } = useAddresses()
  const [editing, setEditing] = useState(null) // null | 'new' | dirección
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState(null)

  const open = (target) => {
    setNotice(null)
    setEditing(target)
  }
  async function run(task, done) {
    setBusy(true)
    setNotice(null)
    try {
      await task()
      setNotice(done ? { tone: 'info', text: t(done) } : null)
    } catch {
      setNotice({ tone: 'error', text: t('account.err.generic') })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="addresses-title" className="space-y-4">
      <div>
        <h2 id="addresses-title" className="font-display text-lg">{t('address.title')}</h2>
        <p className="mt-1 text-sm text-muted">{t('address.subtitle')}</p>
      </div>
      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
      {editing ? (
        <AddressForm
          key={editing === 'new' ? 'new' : editing.id}
          row={editing === 'new' ? null : editing}
          first={rows.length === 0}
          onCancel={() => setEditing(null)}
          onSave={async (data) => {
            await save(data, editing === 'new' ? null : editing.id)
            setEditing(null)
            setNotice({ tone: 'info', text: t('address.saved') })
          }}
        />
      ) : loading ? (
        <LoadingFace label={t('address.loading')} />
      ) : error ? (
        <p role="alert" className="vv-box p-4 text-sm font-bold">{t('address.loadError')}</p>
      ) : rows.length === 0 ? (
        <div className="vv-box p-4">
          <EmptyState title={t('address.emptyTitle')}>
            <p>{t('address.emptyText')}</p>
            <button type="button" onClick={() => open('new')} className="vv-btn vv-btn-primary">{t('address.add')}</button>
          </EmptyState>
        </div>
      ) : (
        <>
          <ul className="space-y-4">
            {rows.map((row) => (
              <AddressCard
                key={row.id}
                row={row}
                busy={busy}
                onEdit={open}
                onDelete={(r) => run(() => remove(r.id), 'address.deleted')}
                onDefault={(r) => run(() => makeDefault(r.id))}
              />
            ))}
          </ul>
          <button type="button" onClick={() => open('new')} className="vv-btn vv-btn-primary w-full sm:w-auto">{t('address.add')}</button>
        </>
      )}
    </section>
  )
}
