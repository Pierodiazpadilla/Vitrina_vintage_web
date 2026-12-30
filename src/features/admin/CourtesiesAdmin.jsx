// Cortesías: crear, editar, cambiar la foto, ordenar, activar/desactivar y eliminar (independientes o ligadas a un producto).
// Regla oficial: compra mínima (store_settings) y, por cortesía, precio por unidad adicional y máximo gratis.
import { useEffect, useId, useState } from 'react'
import { changedOrder, withSortOrder } from '../../shared/banners.js'
import { moveItem } from '../../shared/imageList.js'
import { useLocale } from '../../lib/locale.jsx'
import LoadingFace from '../catalog/LoadingFace.jsx'
import { CourtesyImage } from '../policies/CourtesyList.jsx'
import CopyCourtesyLink from '../policies/CopyCourtesyLink.jsx'
import { useAdminApi } from './adminApi.js'
import { COURTESY_MIN_DEFAULT, COURTESY_MAX_QTY, courtesyExtraPrice, courtesyMaxFree, courtesyMinPen } from '../../shared/courtesies.js'
import { formatPen } from '../../shared/currency.js'

const EMPTY = { title_es: '', title_en: '', conditions_es: '', conditions_en: '', is_active: true, extra_price_pen: '', max_free_qty: '1' }
const small = 'vv-btn vv-btn-ghost min-h-[44px] px-3 text-sm'

const toForm = (c) => ({
  title_es: c.title_es ?? '',
  title_en: c.title_en ?? '',
  conditions_es: c.conditions_es ?? '',
  conditions_en: c.conditions_en ?? '',
  is_active: !!c.is_active,
  extra_price_pen: c.extra_price_pen == null ? '' : String(Number(c.extra_price_pen).toFixed(2)),
  max_free_qty: String(courtesyMaxFree(c)),
})

/** Alta (sin `courtesy`) o edición. onSave(form, file) guarda; si falla, el formulario no se pierde. */
function CourtesyForm({ courtesy, onSave, onCancel }) {
  const { t } = useLocale()
  const [form, setForm] = useState(() => (courtesy ? toForm(courtesy) : EMPTY))
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const heading = t(courtesy ? 'admin.courtesies.edit' : 'admin.courtesies.new')
  const uid = useId()
  const image = preview ?? courtesy?.image_url ?? null

  useEffect(() => () => preview && URL.revokeObjectURL?.(preview), [preview])

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await onSave(form, file)
      if (!courtesy) {
        setForm(EMPTY)
        setFile(null)
        setPreview(null)
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const field = (key, label, multiline = false) => {
    const props = { value: form[key], onChange: (e) => setForm((f) => ({ ...f, [key]: e.target.value })) }
    return (
      <label className="block">
        <span className="mb-1 block text-sm font-bold">{label}</span>
        {multiline ? <textarea {...props} rows={3} className="vv-input py-2" /> : <input {...props} type="text" maxLength={200} className="vv-input" />}
      </label>
    )
  }

  return (
    <form onSubmit={submit} className="vv-box space-y-3 p-4" aria-label={heading}>
      <h2 className="font-title text-lg font-bold">{heading}</h2>
      <div className="flex flex-wrap items-center gap-3">
        <CourtesyImage url={image} className="h-24 w-32 shrink-0 rounded-[3px]" />
        <label className="vv-btn vv-btn-ghost cursor-pointer">
          {t(image ? 'admin.courtesies.changeImage' : 'admin.courtesies.pickImage')}
          <input
            data-testid="courtesy-file"
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => {
              const picked = e.target.files?.[0]
              if (!picked) return
              setFile(picked)
              setPreview(URL.createObjectURL?.(picked) ?? null)
            }}
          />
        </label>
      </div>
      {field('title_es', t('admin.courtesies.titleEs'))}
      {field('conditions_es', t('admin.courtesies.conditions'), true)}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="block">
            <span className="mb-1 block text-sm font-bold">{t('admin.courtesies.extraPrice')}</span>
            <input
              type="text"
              inputMode="decimal"
              placeholder={t('courtesies.extraPending')}
              aria-describedby={`${uid}-extra`}
              value={form.extra_price_pen}
              onChange={(e) => setForm((f) => ({ ...f, extra_price_pen: e.target.value }))}
              className="vv-input font-mono"
            />
          </label>
          <p id={`${uid}-extra`} className="mt-1 text-xs text-muted">{t('admin.courtesies.extraHint')}</p>
        </div>
        <div>
          <label className="block">
            <span className="mb-1 block text-sm font-bold">{t('admin.courtesies.maxFree')}</span>
            <input
              type="number"
              min={1}
              max={COURTESY_MAX_QTY}
              step={1}
              aria-describedby={`${uid}-max`}
              value={form.max_free_qty}
              onChange={(e) => setForm((f) => ({ ...f, max_free_qty: e.target.value }))}
              className="vv-input font-mono"
            />
          </label>
          <p id={`${uid}-max`} className="mt-1 text-xs text-muted">{t('admin.courtesies.maxFreeHint')}</p>
        </div>
      </div>
      <details className="rounded-brand bg-card" style={{ border: 'var(--border-hard)' }} open={!!(courtesy?.title_en || courtesy?.conditions_en) || undefined}>
        <summary className="flex min-h-[44px] cursor-pointer items-center px-3 text-sm font-bold">{t('admin.courtesies.english')}</summary>
        <div className="space-y-3 px-3 pb-3">
          {field('title_en', t('admin.courtesies.titleEn'))}
          {field('conditions_en', t('admin.courtesies.conditionsEn'), true)}
        </div>
      </details>
      <label className="flex min-h-[44px] items-center gap-3 font-bold">
        <input type="checkbox" checked={form.is_active} onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))} className="h-5 w-5 accent-[var(--color-primary-dark)]" />
        {t('admin.courtesies.show')}
      </label>
      {error && <p role="alert" className="text-sm font-bold">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy} className="vv-btn vv-btn-primary">
          {t(busy ? 'admin.courtesies.saving' : courtesy ? 'admin.courtesies.save' : 'admin.courtesies.create')}
        </button>
        {onCancel && <button type="button" disabled={busy} onClick={onCancel} className="vv-btn vv-btn-ghost">{t('admin.courtesies.cancel')}</button>}
      </div>
    </form>
  )
}

/** Compra mínima para la cortesía GRATIS (store_settings.courtesy_min_purchase_pen). */
function CourtesyMinForm() {
  const api = useAdminApi()
  const { t } = useLocale()
  const [value, setValue] = useState(null)
  const [state, setState] = useState({ busy: false, error: null, saved: false })

  useEffect(() => {
    let alive = true
    Promise.resolve(api.getSettings?.()).then(
      (row) => alive && setValue(courtesyMinPen(row).toFixed(2)),
      () => alive && setValue(COURTESY_MIN_DEFAULT.toFixed(2)),
    )
    return () => { alive = false }
  }, [api])

  async function submit(e) {
    e.preventDefault()
    setState({ busy: true, error: null, saved: false })
    try {
      const row = await api.updateCourtesyMin(value)
      setValue(courtesyMinPen(row).toFixed(2))
      setState({ busy: false, error: null, saved: true })
    } catch (err) {
      setState({ busy: false, error: err.message, saved: false })
    }
  }

  return (
    <form onSubmit={submit} className="vv-box space-y-2 p-4" aria-label={t('admin.courtesies.minLabel')}>
      <label htmlFor="courtesy-min" className="mb-1 block font-title font-bold">{t('admin.courtesies.minLabel')}</label>
      <div className="flex flex-wrap gap-2">
        <input
          id="courtesy-min"
          type="text"
          inputMode="decimal"
          value={value ?? ''}
          disabled={value == null}
          onChange={(e) => { setValue(e.target.value); setState((s) => ({ ...s, saved: false })) }}
          className="vv-input w-32 font-mono"
        />
        <button type="submit" disabled={state.busy || value == null} className="vv-btn vv-btn-primary">{t('admin.courtesies.minSave')}</button>
      </div>
      <p className="text-xs text-muted">{t('admin.courtesies.minHint')}</p>
      {state.error && <p role="alert" className="text-sm font-bold">{state.error}</p>}
      {state.saved && <p role="status" className="text-sm font-bold">{t('admin.courtesies.minSaved')}</p>}
    </form>
  )
}

export default function CourtesiesAdmin() {
  const api = useAdminApi()
  const { t } = useLocale()
  const [list, setList] = useState(null)
  const [editing, setEditing] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api.listCourtesies().then(setList, (e) => setError(e.message))
  }, [api])

  const run = async (fn) => {
    setBusy(true)
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  const replace = (saved) => setList((l) => l.map((x) => (x.id === saved.id ? saved : x)))

  const move = (i, d) => run(async () => {
    const next = withSortOrder(moveItem(list, i, d))
    await api.reorderCourtesies(changedOrder(list, next))
    setList(next)
  })

  const remove = (c) => {
    if (!window.confirm(t('admin.courtesies.confirmDelete', { title: c.title_es }))) return
    run(async () => {
      await api.deleteCourtesy(c)
      setList((l) => l.filter((x) => x.id !== c.id))
    })
  }

  if (!list && error) return <p role="alert" className="p-6 font-bold">{t('admin.courtesies.loadError', { message: error })}</p>
  if (!list) return <LoadingFace label={t('admin.courtesies.loading')} />

  const nextOrder = list.reduce((m, c) => Math.max(m, (c.sort_order ?? 0) + 1), 0)

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">
      <div>
        <h1 className="font-display text-2xl">{t('admin.courtesies.title')}</h1>
        <p className="text-sm text-muted">{t('admin.courtesies.activeCount', { n: list.filter((c) => c.is_active).length })}</p>
      </div>

      <CourtesyMinForm />

      <CourtesyForm
        onSave={async (form, file) => {
          const created = await api.createCourtesy({ ...form, sort_order: nextOrder }, file)
          setList((l) => [...l, created])
        }}
      />

      {error && <p role="alert" className="font-bold">{error}</p>}

      {list.length === 0 ? (
        <div className="vv-box p-6 text-center">
          <p className="font-display text-3xl" aria-hidden="true">^ ^</p>
          <p className="mt-2 text-muted">{t('admin.courtesies.empty')}</p>
        </div>
      ) : (
        <ol className="space-y-3" aria-label={t('admin.courtesies.listLabel')}>
          {list.map((c, i) => (
            <li key={c.id} data-testid={`courtesy-row-${i}`}>
              {editing === c.id ? (
                <CourtesyForm
                  courtesy={c}
                  onCancel={() => setEditing(null)}
                  onSave={async (form, file) => {
                    replace(await api.updateCourtesy(c, form, file))
                    setEditing(null)
                  }}
                />
              ) : (
                <div className="vv-box p-3">
                  <div className="flex items-start gap-3">
                    <CourtesyImage url={c.image_url} className={`h-20 w-20 shrink-0 rounded-[3px] ${c.is_active ? '' : 'opacity-50 grayscale'}`} />
                    <div className="min-w-0 flex-1">
                      <p className="font-mono text-xs text-muted">
                        #{i + 1} · {c.code && `${c.code} · `}{t(c.is_active ? 'admin.courtesies.active' : 'admin.courtesies.inactive')} · {c.product ? t('admin.courtesies.linked', { code: c.product.code }) : t('admin.courtesies.independent')}
                      </p>
                      <p className="font-mono text-xs" data-testid={`courtesy-rule-${i}`}>
                        {courtesyExtraPrice(c) != null ? t('admin.courtesies.extraShort', { amount: formatPen(courtesyExtraPrice(c)) }) : t('courtesies.extraPending')}
                        {' · '}{t('admin.courtesies.maxFreeShort', { n: courtesyMaxFree(c) })}
                      </p>
                      <p className="break-words font-title font-semibold leading-snug">{c.title_es}</p>
                      <p className="whitespace-pre-line break-words text-sm text-muted">{c.conditions_es || t('admin.courtesies.noConditions')}</p>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" disabled={busy || i === 0} onClick={() => move(i, -1)} aria-label={t('admin.courtesies.up', { title: c.title_es })} className={small}>↑</button>
                    <button type="button" disabled={busy || i === list.length - 1} onClick={() => move(i, 1)} aria-label={t('admin.courtesies.down', { title: c.title_es })} className={small}>↓</button>
                    <button type="button" disabled={busy} onClick={() => run(async () => replace(await api.updateCourtesy(c, { is_active: !c.is_active })))} className={small}>
                      {t(c.is_active ? 'admin.courtesies.deactivate' : 'admin.courtesies.activate')}
                    </button>
                    <button type="button" disabled={busy} onClick={() => setEditing(c.id)} className={small}>{t('admin.courtesies.editShort')}</button>
                    <CopyCourtesyLink courtesy={c} title={c.title_es} buttonClass={small} />
                    <button type="button" disabled={busy} onClick={() => remove(c)} className="ml-auto min-h-[44px] px-2 text-sm font-bold underline">{t('admin.courtesies.delete')}</button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
    </main>
  )
}
