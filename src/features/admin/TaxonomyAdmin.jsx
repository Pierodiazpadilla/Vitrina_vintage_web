// Gestor de taxonomía: categorías, subcategorías (por categoría padre) y filtros de búsqueda.
// Crear, editar (ES/EN, slug y orden), activar/desactivar y eliminar. Cada cambio recarga la taxonomía del panel.
// Categorías: imagen de portada WebP (agregar, reemplazar, quitar) con la especificación de "Explora tu vitrina".
import { useId, useState } from 'react'
import { useLocale } from '../../lib/locale.jsx'
import LoadingFace from '../catalog/LoadingFace.jsx'
import { useAdminApi } from './adminApi.js'
import { useTaxonomy } from './taxonomy.jsx'
import { notifyTaxonomyChanged } from '../../lib/taxonomyRefresh.js'
import { parseTaxonForm, taxonName } from '../../shared/taxonomy.js'
import CategoryImageField from './CategoryImageField.jsx'

const NO_IMAGE = { file: null, error: null, warnings: [] }

const KINDS = ['category', 'subcategory', 'filter']
const small = 'vv-btn vv-btn-ghost min-h-[44px] px-3 text-sm'

const emptyForm = (kind, extra = {}) => ({
  name_es: '', name_en: '', slug: '', sort_order: '', is_active: true,
  ...(kind === 'category' ? { image_url: '' } : {}),
  ...(kind === 'subcategory' ? { category_id: '' } : {}),
  ...(kind === 'filter' ? { filter_group: '' } : {}),
  ...extra,
})

const formOf = (kind, row) => emptyForm(kind, {
  ...row,
  name_en: row.name_en ?? '',
  image_url: row.image_url ?? '',
  sort_order: String(row.sort_order ?? 0),
})

function Field({ label, hint, children, className = '' }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-sm font-bold">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  )
}

/** Formulario de alta o edición (mismo para los tres tipos; cambian los campos extra). */
function TaxonForm({ kind, existing = false, initial, categories, groups, onSubmit, onCancel, submitLabel, label, onRemoveImage }) {
  const { t } = useLocale()
  const listId = useId()
  const [form, setForm] = useState(initial)
  const [image, setImage] = useState(NO_IMAGE)
  const [errors, setErrors] = useState([])
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => {
    const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value
    setForm((f) => ({ ...f, [k]: v }))
    setErrors([])
  }

  async function submit(e) {
    e.preventDefault()
    const parsed = parseTaxonForm(kind, form)
    if (!parsed.ok) return setErrors(parsed.errors)
    if (image.error) return setErrors([image.error])
    setBusy(true)
    try {
      await onSubmit(form, image.file)
      setImage(NO_IMAGE)
    } catch (err) {
      setErrors(err.errors ?? [err.message])
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} aria-label={label} className="space-y-3" noValidate>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {kind === 'subcategory' && (
          <Field label={t('admin.taxonomy.field.parent')} className="sm:col-span-2 lg:col-span-4">
            <select className="vv-input" value={form.category_id} onChange={set('category_id')}>
              <option value="">{t('admin.category.choose')}</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{taxonName(c)}</option>)}
            </select>
          </Field>
        )}
        <Field label={t('admin.taxonomy.field.nameEs')}>
          <input className="vv-input" maxLength={80} value={form.name_es} onChange={set('name_es')} />
        </Field>
        <Field label={t('admin.taxonomy.field.nameEn')}>
          <input className="vv-input" maxLength={80} value={form.name_en} onChange={set('name_en')} />
        </Field>
        <Field label={t('admin.taxonomy.field.slug')} hint={t(existing ? 'admin.taxonomy.field.slugLocked' : 'admin.taxonomy.field.slugHint')}>
          <input readOnly={existing} className={`vv-input font-mono ${existing ? 'cursor-default !bg-[var(--color-navy-tint)]' : ''}`} maxLength={80} autoComplete="off" value={form.slug} onChange={set('slug')} />
        </Field>
        <Field label={t('admin.taxonomy.field.order')}>
          <input className="vv-input font-mono" type="number" min="0" inputMode="numeric" value={form.sort_order} onChange={set('sort_order')} />
        </Field>
        {kind === 'filter' && (
          <Field label={t('admin.taxonomy.field.group')} hint={t('admin.taxonomy.field.groupHint')} className="sm:col-span-2">
            <input className="vv-input font-mono" list={listId} maxLength={40} autoComplete="off" value={form.filter_group} onChange={set('filter_group')} />
            <datalist id={listId}>{groups.map((g) => <option key={g} value={g} />)}</datalist>
          </Field>
        )}
        <label className="flex min-h-[44px] items-center gap-3 self-end font-bold">
          <input type="checkbox" checked={!!form.is_active} onChange={set('is_active')} className="h-5 w-5 accent-[var(--color-primary-dark)]" />
          {t('admin.taxonomy.field.active')}
        </label>
      </div>
      {existing && <p className="text-sm text-muted">{t('admin.taxonomy.renameHint')}</p>}
      {kind === 'category' && (
        <CategoryImageField
          slug={form.slug}
          name={form.name_es || form.slug}
          currentUrl={initial.image_url || null}
          value={image}
          onChange={setImage}
          onRemove={onRemoveImage}
        />
      )}
      {errors.length > 0 && (
        <ul role="alert" className="rounded-brand bg-[var(--color-accent-tint)] p-3 text-sm font-bold" style={{ border: 'var(--border-hard)' }}>
          {errors.map((e) => <li key={e}>{t(e, null, e)}</li>)}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy} className="vv-btn vv-btn-primary">{busy ? t('admin.taxonomy.saving') : submitLabel}</button>
        {onCancel && <button type="button" onClick={onCancel} className={small}>{t('admin.taxonomy.cancel')}</button>}
      </div>
    </form>
  )
}

function TaxonRow({ kind, row, parentName, categories, groups, onSaved, onNotice }) {
  const api = useAdminApi()
  const { t } = useLocale()
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function run(action, notice) {
    setBusy(true)
    setError(null)
    try {
      await action()
      await onSaved()
      onNotice(notice)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const remove = () => {
    if (!window.confirm(t('admin.taxonomy.confirmDelete', { name: row.name_es }))) return
    run(() => api.deleteTaxon(kind, row.id), t('admin.taxonomy.deleted', { name: row.name_es }))
  }
  const toggleActive = () => run(() => api.setTaxonFields(kind, row.id, { is_active: !row.is_active }), t('admin.taxonomy.saved', { name: row.name_es }))

  return (
    <li className="vv-box p-3" data-testid={`taxon-${row.slug}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-xs text-muted">#{row.sort_order ?? 0}</span>
        <div className="min-w-0 flex-1">
          <p className="font-title font-bold">
            {row.name_es}
            {row.name_en && <span className="font-normal text-muted"> · {row.name_en}</span>}
          </p>
          <p className="font-mono text-xs text-muted">
            {row.slug}
            {kind === 'subcategory' && parentName && <> · {parentName}</>}
            {kind === 'filter' && <> · {t(`admin.filterGroup.${row.filter_group}`, null, row.filter_group)}</>}
          </p>
        </div>
        {!row.is_active && <span className="vv-sticker">{t('admin.taxonomy.inactive')}</span>}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={small} onClick={() => setEditing((v) => !v)} aria-expanded={editing}>
            {t('admin.taxonomy.edit')}
          </button>
          <button type="button" className={small} disabled={busy} onClick={toggleActive}>
            {row.is_active ? t('admin.taxonomy.deactivate') : t('admin.taxonomy.activate')}
          </button>
          <button type="button" className={small} disabled={busy} onClick={remove} aria-label={`${t('admin.taxonomy.delete')} ${row.name_es}`}>
            {t('admin.taxonomy.delete')}
          </button>
        </div>
      </div>
      {error && <p role="alert" className="mt-2 text-sm font-bold">{error}</p>}
      {editing && (
        <div className="mt-3 pt-3" style={{ borderTop: 'var(--border-hard)' }}>
          <TaxonForm
            kind={kind}
            existing
            initial={formOf(kind, row)}
            categories={categories}
            groups={groups}
            label={`${t('admin.taxonomy.edit')} ${row.name_es}`}
            submitLabel={t('admin.taxonomy.save')}
            onCancel={() => setEditing(false)}
            onRemoveImage={kind === 'category' && row.image_url ? async () => {
              await api.removeCategoryImage(row)
              await onSaved()
              onNotice(t('admin.categories.image.removed', { name: row.name_es }))
            } : undefined}
            onSubmit={async (form, file) => {
              const saved = await api.updateTaxon(kind, row.id, form)
              if (file) await api.uploadCategoryImage({ ...row, ...saved }, file)
              await onSaved()
              setEditing(false)
              onNotice(t('admin.taxonomy.saved', { name: saved?.name_es ?? form.name_es }))
            }}
          />
        </div>
      )}
    </li>
  )
}

export default function TaxonomyAdmin() {
  const api = useAdminApi()
  const { t } = useLocale()
  const taxonomy = useTaxonomy()
  // el panel y la tienda (menú, filtros, tarjetas) vuelven a leer la base tras cada cambio
  const reload = async () => {
    await taxonomy.reload()
    notifyTaxonomyChanged()
  }
  const [kind, setKind] = useState('category')
  const [parent, setParent] = useState('')
  const [notice, setNotice] = useState(null)
  const [formKey, setFormKey] = useState(0)

  if (taxonomy.loading) return <LoadingFace label={t('admin.taxonomy.loading')} />
  if (taxonomy.error && !taxonomy.live) {
    return <p role="alert" className="p-6 font-bold">{t('admin.taxonomy.loadError', { message: taxonomy.error })}</p>
  }

  const { categories, subcategories, filters } = taxonomy
  const groups = [...new Set(filters.map((f) => f.filter_group))].sort()
  const nameOfCategory = (id) => taxonName(categories.find((c) => c.id === id) ?? {})
  const rows = {
    category: categories,
    subcategory: parent ? subcategories.filter((s) => s.category_id === parent) : subcategories,
    filter: [...filters].sort((a, b) => a.filter_group.localeCompare(b.filter_group) || a.sort_order - b.sort_order),
  }[kind]

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">
      <div>
        <h1 className="font-display text-2xl">{t('admin.taxonomy.title')}</h1>
        <p className="text-sm text-muted">{t('admin.taxonomy.intro')}</p>
      </div>

      <div role="group" aria-label={t('admin.taxonomy.tabs')} className="flex flex-wrap gap-2">
        {KINDS.map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={kind === k}
            onClick={() => { setKind(k); setNotice(null) }}
            className={`inline-flex min-h-[44px] items-center rounded-brand px-3 text-sm font-bold ${kind === k ? 'bg-navy text-card' : 'bg-card'}`}
            style={{ border: 'var(--border-hard)' }}
          >
            {t(`admin.taxonomy.tab.${k}`)}
          </button>
        ))}
      </div>

      {notice && <p role="status" className="text-sm font-bold text-primary-dark">{notice}</p>}

      <section className="vv-box space-y-3 p-4" aria-label={t(`admin.taxonomy.new.${kind}`)}>
        <h2 className="font-title text-lg font-bold">{t(`admin.taxonomy.new.${kind}`)}</h2>
        <TaxonForm
          key={`${kind}-${kind === 'subcategory' ? parent : ''}-${formKey}`}
          kind={kind}
          initial={emptyForm(kind, kind === 'subcategory' ? { category_id: parent } : {})}
          categories={categories}
          groups={groups}
          label={t(`admin.taxonomy.new.${kind}`)}
          submitLabel={t('admin.taxonomy.create')}
          onSubmit={async (form, file) => {
            const created = await api.createTaxon(kind, form)
            if (file) {
              try {
                await api.uploadCategoryImage(created, file)
              } catch (err) {
                // la categoría ya existe: se avisa y la imagen se puede subir al editarla
                await reload()
                setFormKey((n) => n + 1)
                throw new Error(t('admin.categories.image.createdWithoutImage', { name: created?.name_es ?? form.name_es, message: t(err.message, null, err.message) }))
              }
            }
            await reload()
            setFormKey((n) => n + 1)
            setNotice(t('admin.taxonomy.created', { name: created?.name_es ?? form.name_es }))
          }}
        />
      </section>

      {kind === 'subcategory' && (
        <label className="block max-w-sm">
          <span className="mb-1 block text-sm font-bold">{t('admin.taxonomy.filterByParent')}</span>
          <select className="vv-input" value={parent} onChange={(e) => setParent(e.target.value)}>
            <option value="">{t('admin.taxonomy.allParents')}</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{taxonName(c)}</option>)}
          </select>
        </label>
      )}

      {rows.length === 0 ? (
        <div className="vv-box p-6 text-center">
          <p className="font-display text-3xl" aria-hidden="true">^ ^</p>
          <p className="mt-2 text-muted">{t('admin.taxonomy.empty')}</p>
        </div>
      ) : (
        <ul className="space-y-2" aria-label={t(`admin.taxonomy.tab.${kind}`)}>
          {rows.map((row) => (
            <TaxonRow
              key={row.id}
              kind={kind}
              row={row}
              parentName={kind === 'subcategory' ? nameOfCategory(row.category_id) : null}
              categories={categories}
              groups={groups}
              onSaved={reload}
              onNotice={setNotice}
            />
          ))}
        </ul>
      )}
    </main>
  )
}
