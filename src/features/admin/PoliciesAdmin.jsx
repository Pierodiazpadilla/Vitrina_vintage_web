// Láminas de /politicas (public.policy_images): agregar, reemplazar, editar, reordenar, activar y eliminar.
import { useEffect, useId, useState } from 'react'
import { useAdminApi } from './adminApi.js'
import LoadingFace from '../catalog/LoadingFace.jsx'
import { policyTabs } from '../policies/content.js'
import { changedOrder, withSortOrder } from '../../shared/banners.js'
import { moveItem } from '../../shared/imageList.js'
import { ALT_MAX, LABEL_MAX, POLICY_SECTIONS, sectionOfImage } from '../../shared/policyImages.js'
import { useLocale } from '../../lib/locale.jsx'

const EMPTY = { label: '', alt_text: '', section_key: POLICY_SECTIONS[0], is_active: true }
const small = 'vv-btn vv-btn-ghost min-h-[44px] px-3 text-sm'

/** Etiqueta, sección y texto alternativo (alta y edición). */
function Fields({ form, set }) {
  const { t, lang } = useLocale()
  const id = useId()
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="block">
        <span className="mb-1 block text-sm font-bold">{t('admin.policies.label')}</span>
        <input required maxLength={LABEL_MAX} value={form.label} onChange={(e) => set({ label: e.target.value })} className="vv-input min-h-[44px]" placeholder={t('admin.policies.labelPlaceholder')} />
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-bold">{t('admin.policies.section')}</span>
        <select value={form.section_key ?? ''} onChange={(e) => set({ section_key: e.target.value || null })} className="vv-input min-h-[44px]">
          {policyTabs(lang).map((tab) => <option key={tab.id} value={tab.id}>{tab.label}</option>)}
          <option value="">{t('admin.policies.general')}</option>
        </select>
      </label>
      <div className="sm:col-span-2">
        <label htmlFor={`${id}-alt`} className="mb-1 block text-sm font-bold">{t('admin.policies.alt')}</label>
        <textarea id={`${id}-alt`} aria-describedby={`${id}-hint`} rows={2} maxLength={ALT_MAX} value={form.alt_text ?? ''} onChange={(e) => set({ alt_text: e.target.value })} className="vv-input" />
        <p id={`${id}-hint`} className="text-xs text-muted">{t('admin.policies.altHint')}</p>
      </div>
    </div>
  )
}

function NewSheetForm({ busy, onCreate }) {
  const { t } = useLocale()
  const [form, setForm] = useState(EMPTY)
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [missing, setMissing] = useState(false)
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))

  useEffect(() => {
    if (!file || typeof URL.createObjectURL !== 'function') return setPreview(null)
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL?.(url)
  }, [file])

  async function submit(e) {
    e.preventDefault()
    setMissing(!file)
    if (file && await onCreate(form, file)) {
      setForm(EMPTY)
      setFile(null)
    }
  }

  return (
    <form onSubmit={submit} className="vv-box space-y-3 p-4" aria-label={t('admin.policies.new')}>
      <h2 className="font-title text-lg font-bold">{t('admin.policies.new')}</h2>
      <label className="vv-btn vv-btn-primary cursor-pointer focus-within:outline focus-within:outline-2">
        {file ? t('admin.policies.change') : t('admin.policies.choose')}
        <input
          data-testid="policy-file"
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(e) => {
            const picked = e.target.files?.[0]
            e.target.value = ''
            if (!picked) return
            setFile(picked)
            setMissing(false)
          }}
        />
      </label>
      <p className="text-xs text-muted">{t('admin.policies.uploadHint')}</p>
      {preview && <img src={preview} alt={t('admin.policies.preview')} className="h-auto max-h-80 max-w-full rounded-brand object-contain" style={{ border: 'var(--border-hard)' }} />}
      <Fields form={form} set={set} />
      <label className="flex min-h-[44px] items-center gap-3 font-bold">
        <input type="checkbox" checked={form.is_active} onChange={(e) => set({ is_active: e.target.checked })} className="h-5 w-5 accent-[var(--color-primary-dark)]" />
        {t('admin.policies.visible')}
      </label>
      {missing && <p role="alert" className="text-sm font-bold">{t('admin.policies.needFile')}</p>}
      <button type="submit" disabled={!!busy} className="vv-btn vv-btn-primary">{busy === 'create' ? t('admin.policies.uploading') : t('admin.policies.submit')}</button>
    </form>
  )
}

function EditForm({ sheet, busy, onSave, onCancel }) {
  const { t } = useLocale()
  const [form, setForm] = useState({ label: sheet.label, alt_text: sheet.alt_text ?? '', section_key: sectionOfImage(sheet) })
  return (
    <form
      aria-label={t('admin.policies.editAria', { label: sheet.label })}
      className="mt-3 space-y-3 pt-3"
      style={{ borderTop: 'var(--border-hard)' }}
      onSubmit={(e) => {
        e.preventDefault()
        onSave(form)
      }}
    >
      <Fields form={form} set={(patch) => setForm((f) => ({ ...f, ...patch }))} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={!!busy} className="vv-btn vv-btn-primary min-h-[44px] text-sm">{t('admin.policies.save')}</button>
        <button type="button" onClick={onCancel} className={small}>{t('admin.policies.cancel')}</button>
      </div>
    </form>
  )
}

export default function PoliciesAdmin() {
  const api = useAdminApi()
  const { t, lang } = useLocale()
  const [list, setList] = useState(null)
  const [busy, setBusy] = useState(null) // id de la lámina en curso | 'create'
  const [editing, setEditing] = useState(null)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)

  useEffect(() => {
    let alive = true
    api.listPolicyImages().then((rows) => alive && setList(rows), (e) => alive && setError(e.message))
    return () => {
      alive = false
    }
  }, [api])

  async function run(kind, action, message = null) {
    setBusy(kind)
    setError(null)
    setNotice(null)
    try {
      await action()
      setNotice(message)
      return true
    } catch (e) {
      setError(e.message)
      return false
    } finally {
      setBusy(null)
    }
  }

  if (!list && error) return <p role="alert" className="p-6 font-bold">{t('admin.policies.loadError', { message: error })}</p>
  if (!list) return <LoadingFace label={t('admin.policies.loading')} />

  const update = (p, form, file, message) => run(p.id, async () => {
    const saved = await api.updatePolicyImage(p, form, file)
    setList((l) => l.map((x) => (x.id === p.id ? saved : x)))
  }, message)

  const move = (i, d) => run(list[i].id, async () => {
    const next = withSortOrder(moveItem(list, i, d))
    await api.reorderPolicyImages(changedOrder(list, next))
    setList(next)
  })

  const remove = (p) => {
    if (!window.confirm(t('admin.policies.confirmDelete', { label: p.label }))) return
    run(p.id, async () => {
      await api.deletePolicyImage(p)
      setList((l) => l.filter((x) => x.id !== p.id))
    }, t('admin.policies.deleted'))
  }

  const create = (form, file) => run('create', async () => {
    const sort_order = list.reduce((m, p) => Math.max(m, (p.sort_order ?? 0) + 1), 0)
    const created = await api.createPolicyImage({ ...form, sort_order }, file)
    setList((l) => [...l, created])
  }, t('admin.policies.created'))

  const sectionLabel = (p) => policyTabs(lang).find((tab) => tab.id === sectionOfImage(p))?.label ?? t('admin.policies.general')

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">
      <div>
        <h1 className="font-display text-2xl">{t('admin.policies.title')}</h1>
        <p className="text-sm text-muted">
          {t('admin.policies.intro')} {t('admin.policies.activeCount')}: <span className="font-mono">{list.filter((p) => p.is_active).length}</span>
        </p>
      </div>

      <NewSheetForm busy={busy} onCreate={create} />

      {error && <p role="alert" className="font-bold">{error}</p>}
      {notice && <p role="status" className="font-bold text-primary-dark">{notice}</p>}

      {list.length === 0 ? (
        <div className="vv-box p-6 text-center">
          <p className="font-display text-3xl" aria-hidden="true">^ ^</p>
          <p className="mt-2 text-muted">{t('admin.policies.empty')}</p>
        </div>
      ) : (
        <ol className="space-y-3" aria-label={t('admin.policies.list')}>
          {list.map((p, i) => {
            const action = t(p.is_active ? 'admin.policies.deactivate' : 'admin.policies.activate')
            return (
              <li key={p.id} className="vv-box p-3" data-testid={`policy-row-${i}`}>
                <div className="flex items-start gap-3">
                  <img
                    src={p.image_url}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className={`h-36 w-28 shrink-0 rounded-brand bg-surface object-contain ${p.is_active ? '' : 'opacity-50 grayscale'}`}
                    style={{ border: 'var(--border-hard)' }}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-xs text-muted">
                      #{i + 1} · {t(p.is_active ? 'admin.policies.active' : 'admin.policies.inactive')}{p.is_preset && ` · ${t('admin.policies.preset')}`}
                    </p>
                    <p className="break-words font-title font-semibold leading-snug">{p.label}</p>
                    <p className="text-sm">{t('admin.policies.section')}: <strong>{sectionLabel(p)}</strong></p>
                    {p.alt_text && <p className="mt-1 break-words text-xs text-muted">{p.alt_text}</p>}
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button type="button" disabled={!!busy || i === 0} onClick={() => move(i, -1)} aria-label={t('admin.policies.up', { label: p.label })} className={small}>↑</button>
                  <button type="button" disabled={!!busy || i === list.length - 1} onClick={() => move(i, 1)} aria-label={t('admin.policies.down', { label: p.label })} className={small}>↓</button>
                  <button type="button" disabled={!!busy} aria-expanded={editing === p.id} aria-label={t('admin.policies.editAria', { label: p.label })} onClick={() => setEditing(editing === p.id ? null : p.id)} className={small}>{t('admin.policies.edit')}</button>
                  <label className={`${small} cursor-pointer focus-within:outline focus-within:outline-2`}>
                    {busy === p.id ? '…' : t('admin.policies.replaceBtn')}
                    <input
                      type="file"
                      accept="image/*"
                      disabled={!!busy}
                      aria-label={t('admin.policies.replaceAria', { label: p.label })}
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        e.target.value = ''
                        if (file) update(p, {}, file, t('admin.policies.replaced'))
                      }}
                    />
                  </label>
                  <button type="button" disabled={!!busy} aria-label={t('admin.policies.toggleAria', { label: p.label, action })} onClick={() => update(p, { is_active: !p.is_active })} className={small}>{action}</button>
                  <button type="button" disabled={!!busy} aria-label={t('admin.policies.deleteAria', { label: p.label })} onClick={() => remove(p)} className="ml-auto min-h-[44px] px-2 text-sm font-bold underline">{t('admin.policies.delete')}</button>
                </div>
                {editing === p.id && (
                  <EditForm
                    sheet={p}
                    busy={busy}
                    onCancel={() => setEditing(null)}
                    onSave={async (form) => {
                      if (await update(p, form, undefined, t('admin.policies.saved'))) setEditing(null)
                    }}
                  />
                )}
              </li>
            )
          })}
        </ol>
      )}
    </main>
  )
}
