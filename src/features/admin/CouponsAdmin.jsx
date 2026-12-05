// Cupones y clientes registrados: crear/activar/eliminar cupones y ver, buscar, copiar o exportar la lista de correos.
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { couponStatus, couponValueLabel, parseCouponForm } from '../../shared/coupons.js'
import { customersToCsv, filterCustomers, limaDate, marketingEmails } from '../../shared/customers.js'
import { formatPen } from '../../shared/currency.js'
import LoadingFace from '../catalog/LoadingFace.jsx'
import { copyText } from '../../lib/clipboard.js'
import { useAdminApi } from './adminApi.js'

const small = 'vv-btn vv-btn-ghost min-h-[44px] px-3 text-sm'

const EMPTY = {
  code: '',
  description_es: '',
  description_en: '',
  discount_type: 'percentage',
  discount_value: '',
  min_purchase_pen: '',
  max_uses: '',
  expires_at: '',
  requires_login: true,
  show_to_members: true,
}

const STATUS_LABEL = {
  active: { text: 'Activo', cls: 'vv-sticker-cyan' },
  inactive: { text: 'Inactivo', cls: '' },
  expired: { text: 'Vencido', cls: 'vv-sticker-navy' },
  exhausted: { text: 'Agotado', cls: 'vv-sticker-navy' },
}

function fmtDate(iso) {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleDateString('es-PE', { dateStyle: 'medium', timeZone: 'America/Lima' })
  } catch {
    return iso
  }
}

function Field({ label, hint, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-bold">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  )
}

function NewCouponForm({ api, onCreated }) {
  const [form, setForm] = useState(EMPTY)
  const [errors, setErrors] = useState([])
  const [busy, setBusy] = useState(false)
  const set = (patch) => {
    setForm((f) => ({ ...f, ...patch }))
    setErrors([])
  }
  const percent = form.discount_type === 'percentage'

  async function submit(e) {
    e.preventDefault()
    const parsed = parseCouponForm(form)
    if (!parsed.ok) return setErrors(parsed.errors)
    setBusy(true)
    try {
      onCreated(await api.createCoupon(form))
      setForm(EMPTY)
    } catch (err) {
      setErrors(err.errors ?? [err.message])
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="vv-box space-y-4 p-4" aria-label="Nuevo cupón" noValidate>
      <h2 className="font-title text-lg font-bold">Nuevo cupón</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Código" hint="Se guarda en MAYÚSCULAS y sin espacios.">
          <input
            className="vv-input font-mono uppercase tracking-wider"
            value={form.code}
            maxLength={40}
            autoComplete="off"
            onChange={(e) => set({ code: e.target.value.toUpperCase().replace(/\s+/g, '') })}
          />
        </Field>
        <fieldset>
          <legend className="mb-1 block text-sm font-bold">Tipo de descuento</legend>
          <div className="grid grid-cols-2 gap-2">
            {[['percentage', '% Porcentaje'], ['fixed_pen', 'S/ Monto fijo']].map(([value, label]) => (
              <label
                key={value}
                className={`flex min-h-[44px] cursor-pointer items-center justify-center rounded-brand px-2 text-sm font-bold ${form.discount_type === value ? 'bg-navy text-card' : 'bg-card'}`}
                style={{ border: 'var(--border-hard)' }}
              >
                <input type="radio" name="discount_type" className="sr-only" checked={form.discount_type === value} onChange={() => set({ discount_type: value })} />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <Field label={percent ? 'Descuento (%)' : 'Descuento (S/)'}>
          <input className="vv-input font-mono" inputMode="decimal" value={form.discount_value} onChange={(e) => set({ discount_value: e.target.value })} />
        </Field>
        <Field label="Compra mínima (S/)" hint="Vacío o 0 = sin mínimo.">
          <input className="vv-input font-mono" inputMode="decimal" value={form.min_purchase_pen} onChange={(e) => set({ min_purchase_pen: e.target.value })} />
        </Field>
        <Field label="Límite de usos" hint="Vacío = ilimitado.">
          <input className="vv-input font-mono" inputMode="numeric" value={form.max_uses} onChange={(e) => set({ max_uses: e.target.value })} />
        </Field>
        <Field label="Vence (opcional)" hint="Vale hasta el final de ese día (hora de Lima).">
          <input type="date" className="vv-input font-mono" value={form.expires_at} onChange={(e) => set({ expires_at: e.target.value })} />
        </Field>
        <Field label="Descripción (español)">
          <input className="vv-input" maxLength={200} value={form.description_es} onChange={(e) => set({ description_es: e.target.value })} placeholder="10 % en tu primera compra" />
        </Field>
        <Field label="Descripción (inglés, opcional)">
          <input className="vv-input" maxLength={200} value={form.description_en} onChange={(e) => set({ description_en: e.target.value })} placeholder="10% off your first order" />
        </Field>
      </div>
      <div className="space-y-2">
        <label className="flex cursor-pointer items-start gap-3 text-[15px]">
          <input type="checkbox" className="mt-0.5 h-6 w-6 shrink-0 accent-[var(--color-primary-dark)]" checked={form.requires_login} onChange={(e) => set({ requires_login: e.target.checked })} />
          <span>Solo para clientes registrados</span>
        </label>
        <label className="flex cursor-pointer items-start gap-3 text-[15px]">
          <input type="checkbox" className="mt-0.5 h-6 w-6 shrink-0 accent-[var(--color-primary-dark)]" checked={form.show_to_members} onChange={(e) => set({ show_to_members: e.target.checked })} />
          <span>Visible en el panel de miembro (/cuenta)</span>
        </label>
      </div>
      {errors.length > 0 && (
        <ul role="alert" className="list-disc space-y-1 pl-5 text-sm font-bold">
          {errors.map((e) => <li key={e}>{e}</li>)}
        </ul>
      )}
      <button type="submit" disabled={busy} className="vv-btn vv-btn-primary">{busy ? 'Creando…' : 'Crear cupón'}</button>
    </form>
  )
}

function CouponRow({ coupon, api, onChange, onDelete }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const status = couponStatus(coupon)
  const label = STATUS_LABEL[status]

  async function run(fn) {
    setBusy(true)
    setError(null)
    try {
      await fn()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="vv-box p-3" data-testid={`coupon-${coupon.code}`}>
      <div className="flex flex-wrap items-center gap-2">
        <code className="font-mono text-lg font-bold tracking-wider">{coupon.code}</code>
        <span className={`vv-sticker ${label.cls}`}>{label.text}</span>
        <span className="vv-sticker vv-sticker-mono">{couponValueLabel(coupon, formatPen)}</span>
        {coupon.requires_login && <span className="vv-sticker">Solo registrados</span>}
        {coupon.show_to_members && <span className="vv-sticker">Visible a miembros</span>}
      </div>
      <p className="mt-1 text-sm">{coupon.description_es}</p>
      <p className="mt-1 font-mono text-xs text-muted">
        Mín. {formatPen(coupon.min_purchase_pen)} · Usos {coupon.used_count}{coupon.max_uses != null ? `/${coupon.max_uses}` : ''} · Vence {fmtDate(coupon.expires_at)}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          className={small}
          onClick={() => run(async () => onChange(await api.updateCoupon(coupon.id, { is_active: !coupon.is_active })))}
        >
          {coupon.is_active ? 'Desactivar' : 'Activar'}
        </button>
        <button
          type="button"
          disabled={busy}
          className={small}
          title="Súmalo cuando confirmes por WhatsApp un pedido que usó este cupón"
          onClick={() => run(async () => onChange(await api.updateCoupon(coupon.id, { used_count: Number(coupon.used_count) + 1 })))}
        >
          +1 uso
        </button>
        <button
          type="button"
          disabled={busy}
          className={small}
          onClick={() => {
            if (!globalThis.confirm?.(`¿Eliminar el cupón ${coupon.code}? No se puede deshacer.`)) return
            run(async () => {
              await api.deleteCoupon(coupon.id)
              onDelete(coupon.id)
            })
          }}
        >
          Eliminar
        </button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm font-bold">{error}</p>}
    </li>
  )
}

function CouponsPanel({ api }) {
  const [rows, setRows] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    let alive = true
    api.listCoupons().then((r) => alive && setRows(r), (e) => alive && setError(e.message))
    return () => {
      alive = false
    }
  }, [api])

  if (error && !rows) return <p role="alert" className="font-bold">No se pudieron cargar los cupones: {error}</p>
  if (!rows) return <LoadingFace label="Cargando cupones" />

  return (
    <div className="space-y-6">
      <NewCouponForm api={api} onCreated={(c) => setRows((r) => [c, ...r])} />
      <section aria-label="Cupones creados" className="space-y-3">
        <h2 className="font-title text-lg font-bold">Cupones creados <span className="font-mono text-base">({rows.length})</span></h2>
        {rows.length === 0 ? (
          <p className="text-muted">Aún no hay cupones. Crea el primero arriba.</p>
        ) : (
          <ul className="space-y-3">
            {rows.map((c) => (
              <CouponRow
                key={c.id}
                coupon={c}
                api={api}
                onChange={(next) => setRows((r) => r.map((x) => (x.id === next.id ? next : x)))}
                onDelete={(id) => setRows((r) => r.filter((x) => x.id !== id))}
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

/** Descarga un archivo generado en el navegador. */
function download(filename, text, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function CustomersPanel({ api }) {
  const id = useId()
  const [rows, setRows] = useState(null)
  const [error, setError] = useState(null)
  const [query, setQuery] = useState('')
  const [notice, setNotice] = useState(null)
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])

  useEffect(() => {
    let alive = true
    api.listCustomers().then((r) => alive && setRows(r), (e) => alive && setError(e.message))
    return () => {
      alive = false
    }
  }, [api])

  const visible = useMemo(() => filterCustomers(rows ?? [], query), [rows, query])

  if (error && !rows) return <p role="alert" className="font-bold">No se pudieron cargar los clientes: {error}</p>
  if (!rows) return <LoadingFace label="Cargando clientes" />

  const emails = marketingEmails(visible)
  const flash = (text) => {
    setNotice(text)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setNotice(null), 3000)
  }

  return (
    <section aria-label="Clientes registrados" className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[220px] flex-1">
          <label htmlFor={`${id}-q`} className="mb-1 block text-sm font-bold">Buscar cliente</label>
          <input id={`${id}-q`} type="search" className="vv-input" placeholder="Nombre, correo o teléfono" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <button
          type="button"
          className="vv-btn vv-btn-primary"
          disabled={emails.length === 0}
          onClick={async () => flash((await copyText(emails.join(', '))) ? `${emails.length} correos copiados (solo quienes aceptan novedades).` : 'No se pudo copiar.')}
        >
          Copiar correos ({emails.length})
        </button>
        <button
          type="button"
          className="vv-btn vv-btn-ghost"
          disabled={visible.length === 0}
          onClick={() => download(`clientes-vitrina-vintage-${limaDate(new Date().toISOString())}.csv`, customersToCsv(visible))}
        >
          Exportar CSV
        </button>
      </div>
      {notice && <p role="status" className="text-sm font-bold text-primary-dark">{notice}</p>}
      <p className="text-sm text-muted">
        <span className="font-mono">{visible.length}</span> de <span className="font-mono">{rows.length}</span> clientes ·{' '}
        <span className="font-mono">{marketingEmails(rows).length}</span> aceptan novedades
      </p>
      {visible.length === 0 ? (
        <p className="py-6 text-center text-muted"><span className="font-display text-2xl" aria-hidden="true">^ ^</span><br />{rows.length ? 'Sin resultados para esa búsqueda.' : 'Aún no hay clientes registrados.'}</p>
      ) : (
        <div className="vv-scroll-x overflow-x-auto rounded-brand bg-card" style={{ border: 'var(--border-hard)' }}>
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-navy text-card">
              <tr>
                <th scope="col" className="px-3 py-2">Nombre</th>
                <th scope="col" className="px-3 py-2">Correo</th>
                <th scope="col" className="px-3 py-2">Teléfono</th>
                <th scope="col" className="px-3 py-2">Novedades</th>
                <th scope="col" className="px-3 py-2">Registro</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={r.user_id} className="border-t-2 border-[var(--color-navy)]" data-testid={`customer-${r.email}`}>
                  <td className="px-3 py-2 font-bold">{r.full_name}</td>
                  <td className="break-all px-3 py-2 font-mono text-xs">{r.email}</td>
                  <td className="whitespace-nowrap px-3 py-2 font-mono text-xs">{r.phone || '—'}</td>
                  <td className="px-3 py-2">
                    <span className={`vv-sticker ${r.accepts_marketing ? 'vv-sticker-cyan' : ''}`}>{r.accepts_marketing ? 'Suscrito' : 'No'}</span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 font-mono text-xs">{fmtDate(r.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

export default function CouponsAdmin() {
  const api = useAdminApi()
  const id = useId()
  const [tab, setTab] = useState('coupons')
  const tabs = [['coupons', 'Cupones'], ['customers', 'Clientes registrados']]

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">
      <div>
        <h1 className="font-display text-2xl">CUPONES Y CLIENTES</h1>
        <p className="text-sm text-muted">Descuentos para la lista de pedido y la lista de correos de tus coleccionistas registrados.</p>
      </div>
      <div role="tablist" aria-label="Cupones y clientes" className="flex gap-2">
        {tabs.map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            id={`${id}-${k}`}
            aria-selected={tab === k}
            aria-controls={`${id}-panel`}
            onClick={() => setTab(k)}
            className={`min-h-[44px] rounded-brand px-4 text-sm font-bold ${tab === k ? 'bg-navy text-card' : 'bg-card'}`}
            style={{ border: 'var(--border-hard)' }}
          >
            {label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${tab}`}>
        {tab === 'coupons' ? <CouponsPanel api={api} /> : <CustomersPanel api={api} />}
      </div>
    </main>
  )
}
