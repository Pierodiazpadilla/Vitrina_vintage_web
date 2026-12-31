// "Gestionar etiquetas" y "Gestionar estados", dentro del formulario del producto: crear, renombrar y eliminar.
//   TagManager: las opciones del grupo "Estado" del Panel de filtros (catalog_filters), que en el producto son las Etiquetas.
//   ConditionManager: las opciones del selector Estado (product_conditions: Nuevo, Usado…).
// Los productos guardan el slug, que nunca cambia: renombrar llega a todos sin tocar ninguno.
// No es un <form> y sus teclas no salen de aquí: Enter en la revisión rápida aprueba y publica.
import { useEffect, useId, useState } from 'react'
import { useLocale } from '../../lib/locale.jsx'
import { notifyTaxonomyChanged } from '../../lib/taxonomyRefresh.js'
import { findCondition, newConditionSlug } from '../../shared/condition.js'
import { parseTaxonForm } from '../../shared/taxonomy.js'
import { useAdminApi } from './adminApi.js'

const button = 'vv-btn vv-btn-ghost min-h-[44px] px-3 text-sm'
const EMPTY = { name_es: '', name_en: '' }

function OptionFields({ initial = EMPTY, label, submitText, busy, onSubmit, onCancel }) {
  const { t } = useLocale()
  const id = useId()
  const [form, setForm] = useState(initial)
  const submit = async () => {
    if (!busy && await onSubmit(form)) setForm(initial)
  }
  const onKeyDown = (e) => {
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return
    e.preventDefault()
    submit()
  }
  const field = (key, text) => (
    <div className="min-w-0 flex-1 basis-36">
      <label htmlFor={`${id}-${key}`} className="mb-1 block text-xs font-bold">{text}</label>
      <input
        id={`${id}-${key}`}
        type="text"
        maxLength={80}
        autoComplete="off"
        value={form[key] ?? ''}
        onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
        className="vv-input"
      />
    </div>
  )
  return (
    <div role="group" aria-label={label} onKeyDown={onKeyDown} className="flex flex-wrap items-end gap-2">
      {field('name_es', t('admin.taxonomy.field.nameEs'))}
      {field('name_en', t('admin.taxonomy.field.nameEn'))}
      <button type="button" disabled={busy} onClick={submit} className="vv-btn vv-btn-primary min-h-[44px] px-3 text-sm">{submitText}</button>
      {onCancel && <button type="button" onClick={onCancel} className={button}>{t('admin.taxonomy.cancel')}</button>}
    </div>
  )
}

/**
 * @param {object} props
 *   kind: tipo de registro (createTaxon, updateTaxon…); texts: prefijo de sus textos; testId: prefijo de data-testid
 *   rows: las opciones, en orden; isUsed(producto, fila); blockedBy(fila): otro motivo para no eliminar, o null
 *   newFields(nombres): lo que lleva una opción nueva además del nombre y el orden
 */
function OptionManager({ kind, texts, testId, rows, isUsed, blockedBy, newFields, reload, onDeleted }) {
  const api = useAdminApi()
  const { t } = useLocale()
  const [usage, setUsage] = useState(null)
  const [editing, setEditing] = useState(null)
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState([])
  const [notice, setNotice] = useState(null)

  useEffect(() => {
    let live = true
    api.listFilterUsage().then((list) => live && setUsage(list), (e) => live && setErrors([e.message]))
    return () => { live = false }
  }, [api])

  /** @returns {Promise<boolean>} true si se guardó */
  async function run(action, done) {
    setBusy(true)
    setErrors([])
    setNotice(null)
    try {
      await action()
      await reload()
      notifyTaxonomyChanged()
      setNotice(done)
      return true
    } catch (e) {
      setErrors(e.errors ?? [e.message])
      return false
    } finally {
      setBusy(false)
    }
  }

  const save = (form, action, done) => {
    const parsed = parseTaxonForm(kind, form)
    if (!parsed.ok) {
      setNotice(null)
      setErrors(parsed.errors)
      return false
    }
    return run(action, done)
  }

  const create = (names) => {
    const form = {
      ...names,
      ...newFields?.(names),
      sort_order: Math.max(0, ...rows.map((r) => Number(r.sort_order) || 0)) + 10,
    }
    return save(form, () => api.createTaxon(kind, form), t('admin.taxonomy.created', { name: names.name_es.trim() }))
  }

  const rename = async (row, names) => {
    const form = { ...row, ...names }
    const ok = await save(form, () => api.updateTaxon(kind, row.id, form), t('admin.taxonomy.saved', { name: names.name_es.trim() }))
    if (ok) setEditing(null)
    return ok
  }

  const remove = (row) => {
    if (!window.confirm(t('admin.taxonomy.confirmDelete', { name: row.name_es }))) return
    run(async () => {
      await api.deleteTaxon(kind, row.id)
      onDeleted(row.slug)
    }, t('admin.taxonomy.deleted', { name: row.name_es }))
  }

  return (
    <section
      aria-label={t(`${texts}.manage`)}
      onKeyDown={(e) => e.stopPropagation()}
      className="space-y-3 rounded-brand bg-surface p-3"
      style={{ border: 'var(--border-hard)' }}
      data-testid={`${testId}-manager`}
    >
      <p className="text-xs text-muted">{t(`${texts}.hint`)}</p>
      <ul className="space-y-2">
        {rows.map((row) => {
          const used = usage?.filter((p) => isUsed(p, row)).length
          const blocked = used > 0 ? t(`${texts}.inUse`, { n: used }) : blockedBy?.(row) ?? null
          return (
            <li key={row.id} data-testid={`${testId}-row-${row.slug}`} className="space-y-1 pb-2" style={{ borderBottom: 'var(--border-hard)' }}>
              {editing === row.id ? (
                <OptionFields
                  initial={{ name_es: row.name_es, name_en: row.name_en ?? '' }}
                  label={`${t('admin.tags.rename')} ${row.name_es}`}
                  submitText={t('admin.taxonomy.save')}
                  busy={busy}
                  onSubmit={(names) => rename(row, names)}
                  onCancel={() => setEditing(null)}
                />
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <p className="min-w-0 flex-1 basis-full break-words sm:basis-32 text-sm font-bold">
                    {row.name_es}
                    {row.name_en && row.name_en !== row.name_es && <span className="font-normal text-muted"> · {row.name_en}</span>}
                    {used != null && <span className="block font-mono text-xs font-normal text-muted">{t('admin.panel.count', { n: used })}</span>}
                  </p>
                  <button type="button" disabled={busy} onClick={() => { setEditing(row.id); setErrors([]) }} aria-label={`${t('admin.tags.rename')} ${row.name_es}`} className={button}>
                    {t('admin.tags.rename')}
                  </button>
                  <button
                    type="button"
                    disabled={busy || used == null || !!blocked}
                    onClick={() => remove(row)}
                    aria-label={`${t('admin.taxonomy.delete')} ${row.name_es}`}
                    aria-describedby={blocked ? `${testId}-blocked-${row.id}` : undefined}
                    className={button}
                  >
                    {t('admin.taxonomy.delete')}
                  </button>
                </div>
              )}
              {blocked && <p id={`${testId}-blocked-${row.id}`} className="text-xs text-muted">{blocked}</p>}
            </li>
          )
        })}
      </ul>
      <OptionFields label={t(`${texts}.new`)} submitText={t(`${texts}.create`)} busy={busy} onSubmit={create} />
      {errors.length > 0 && (
        <ul role="alert" className="rounded-brand bg-[var(--color-accent-tint)] p-2 text-sm font-bold" style={{ border: 'var(--border-hard)' }}>
          {errors.map((e) => <li key={e}>{t(e, null, e)}</li>)}
        </ul>
      )}
      <p role="status" className="text-sm font-bold empty:hidden">{notice}</p>
    </section>
  )
}

/** filters: todos los del gestor; rows: las etiquetas (opciones principales de "estado"), en orden. */
export function TagManager({ filters, ...props }) {
  const { t } = useLocale()
  return (
    <OptionManager
      {...props}
      kind="filter"
      texts="admin.tags"
      testId="tag"
      isUsed={(p, row) => (p.tags ?? []).includes(row.slug) || (p.filter_ids ?? []).includes(row.id)}
      blockedBy={(row) => (filters.some((f) => f.parent_id === row.id) ? t('admin.tags.hasChildren') : null)}
      newFields={() => ({ filter_group: 'estado', parent_id: null, in_panel: true })}
    />
  )
}

/** rows: las opciones de Estado. "NUEVO" y los demás textos equivalentes a una opción cuentan como uso. */
export function ConditionManager(props) {
  return (
    <OptionManager
      {...props}
      kind="condition"
      texts="admin.conditions"
      testId="condition"
      isUsed={(p, row) => findCondition(p.condition, props.rows)?.slug === row.slug}
      newFields={({ name_es }) => ({ slug: newConditionSlug(name_es, props.rows) })}
    />
  )
}
