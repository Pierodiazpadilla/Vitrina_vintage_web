// Cortesías: crear, editar, cambiar la foto, ordenar, activar/desactivar y eliminar (independientes o ligadas a un producto).
import { useEffect, useState } from 'react'
import { changedOrder, withSortOrder } from '../../shared/banners.js'
import { moveItem } from '../../shared/imageList.js'
import { useLocale } from '../../lib/locale.jsx'
import LoadingFace from '../catalog/LoadingFace.jsx'
import { CourtesyImage } from '../policies/CourtesyList.jsx'
import { useAdminApi } from './adminApi.js'

const EMPTY = { title_es: '', title_en: '', conditions_es: '', conditions_en: '', is_active: true }
const small = 'vv-btn vv-btn-ghost min-h-[44px] px-3 text-sm'

const toForm = (c) => ({
  title_es: c.title_es ?? '',
  title_en: c.title_en ?? '',
  conditions_es: c.conditions_es ?? '',
  conditions_en: c.conditions_en ?? '',
  is_active: !!c.is_active,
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
                        #{i + 1} · {t(c.is_active ? 'admin.courtesies.active' : 'admin.courtesies.inactive')} · {c.product ? t('admin.courtesies.linked', { code: c.product.code }) : t('admin.courtesies.independent')}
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
