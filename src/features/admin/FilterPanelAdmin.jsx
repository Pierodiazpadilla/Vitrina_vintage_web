// Panel de filtros: arma el panel lateral "Filtros" de la tienda (grupos → opciones → subfiltros).
// Crear, renombrar, ordenar con flechas, ocultar o mostrar, rangos numéricos y eliminar lo que ningún producto use.
// Los conteos son de todos los productos, en cualquier estado; la base vuelve a comprobarlo al eliminar (triggers).
import { useCallback, useEffect, useId, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLocale } from '../../lib/locale.jsx'
import { useSettings } from '../../lib/storeSettings.js'
import { buildPanel, canAddChildren, canAddOptions, isRangeGroup, matchChild, matchOption, withCategories } from '../../shared/filterPanel.js'
import { NEW_GROUP_SOURCES, parseTaxonForm, taxonName } from '../../shared/taxonomy.js'
import { useAdminApi } from './adminApi.js'

const small = 'vv-btn vv-btn-ghost min-h-[44px] px-3 text-sm'

function Field({ label, hint, children }) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-bold">{label}</label>
      {children({ id, 'aria-describedby': hint ? `${id}-hint` : undefined })}
      {hint && <span id={`${id}-hint`} className="mt-1 block text-xs text-muted">{hint}</span>}
    </div>
  )
}

/** Alta o edición de un grupo, una opción, un rango o un subfiltro. */
function PanelForm({ kind, existing = false, ranged = false, initial, label, onSubmit, onCancel }) {
  const { t } = useLocale()
  const [form, setForm] = useState({ name_es: '', name_en: '', slug: '', range_min: '', range_max: '', source: 'custom', ...initial, ranged })
  const [errors, setErrors] = useState([])
  const [busy, setBusy] = useState(false)
  const bind = (key) => ({
    value: form[key] ?? '',
    onChange: (e) => { setForm((f) => ({ ...f, [key]: e.target.value })); setErrors([]) },
  })

  async function submit(e) {
    e.preventDefault()
    const parsed = parseTaxonForm(kind, form)
    if (!parsed.ok) return setErrors(parsed.errors)
    setBusy(true)
    try {
      await onSubmit(form)
    } catch (err) {
      setErrors(err.errors ?? [err.message])
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} aria-label={label} className="vv-box mt-2 space-y-3 p-3" noValidate>
      <p className="font-title font-bold">{label}</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Field label={t('admin.taxonomy.field.nameEs')}>{(a) => <input {...a} className="vv-input" maxLength={80} {...bind('name_es')} />}</Field>
        <Field label={t('admin.taxonomy.field.nameEn')}>{(a) => <input {...a} className="vv-input" maxLength={80} {...bind('name_en')} />}</Field>
        <Field label={t('admin.taxonomy.field.slug')} hint={t(existing ? 'admin.taxonomy.field.slugLocked' : 'admin.taxonomy.field.slugHint')}>
          {(a) => <input {...a} readOnly={existing} autoComplete="off" maxLength={80} className={`vv-input font-mono ${existing ? 'cursor-default !bg-[var(--color-navy-tint)]' : ''}`} {...bind('slug')} />}
        </Field>
        {ranged && ['range_min', 'range_max'].map((key) => (
          <Field key={key} label={t(key === 'range_min' ? 'admin.panel.from' : 'admin.panel.to')} hint={t('admin.panel.openEnd')}>
            {(a) => <input {...a} type="number" inputMode="numeric" min="0" step="1" className="vv-input font-mono" {...bind(key)} />}
          </Field>
        ))}
        {kind === 'group' && !existing && (
          <Field label={t('admin.panel.type')}>
            {(a) => (
              <select {...a} className="vv-input" {...bind('source')}>
                {NEW_GROUP_SOURCES.map((s) => <option key={s} value={s}>{t(`admin.panel.type.${s}`)}</option>)}
              </select>
            )}
          </Field>
        )}
      </div>
      {existing && <p className="text-sm text-muted">{t('admin.taxonomy.renameHint')}</p>}
      {errors.length > 0 && (
        <ul role="alert" className="rounded-brand bg-[var(--color-accent-tint)] p-3 text-sm font-bold" style={{ border: 'var(--border-hard)' }}>
          {errors.map((e) => <li key={e}>{t(e, null, e)}</li>)}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy} className="vv-btn vv-btn-primary">
          {t(busy ? 'admin.taxonomy.saving' : existing ? 'admin.taxonomy.save' : 'admin.taxonomy.create')}
        </button>
        <button type="button" onClick={onCancel} className={small}>{t('admin.taxonomy.cancel')}</button>
      </div>
    </form>
  )
}

/** Subir y bajar dentro de su nivel. */
function Arrows({ name, index, last, busy, onMove }) {
  const { t } = useLocale()
  const button = (step, key, glyph, off) => (
    <button type="button" className="vv-btn vv-btn-ghost h-11 w-11 p-0" disabled={busy || off} aria-label={t(key, { name })} onClick={() => onMove(index, step)}>
      <span aria-hidden="true">{glyph}</span>
    </button>
  )
  return (
    <div className="flex shrink-0 gap-1">
      {button(-1, 'admin.panel.up', '▲', index === 0)}
      {button(1, 'admin.panel.down', '▼', index === last)}
    </div>
  )
}

/** Fila de un grupo, opción o subfiltro: flechas, nombre, estado y acciones. `used`: productos que lo usan (null = sin contar). */
function Row({ kind, row, index, last, used, countable = true, meta, removable = true, editable = true, note, actions, ctx, onMove, children, title: Title = 'p' }) {
  const { t } = useLocale()
  const [editing, setEditing] = useState(false)
  const visible = row.in_panel !== false && row.is_active !== false
  const ranged = kind === 'filter' && isRangeGroup(ctx.sourceOf(row))
  const blocked = used == null || used > 0

  const remove = () => {
    if (!window.confirm(t('admin.taxonomy.confirmDelete', { name: row.name_es }))) return
    ctx.run(() => ctx.api.deleteTaxon(kind, row.id), t('admin.taxonomy.deleted', { name: row.name_es }))
  }
  // Mostrar también reactiva los que se apagaron con el gestor anterior (is_active)
  const toggle = () => ctx.run(
    () => ctx.api.setTaxonFields(kind, row.id, visible ? { in_panel: false } : { in_panel: true, ...(row.is_active === false ? { is_active: true } : {}) }),
    t('admin.taxonomy.saved', { name: row.name_es }),
  )

  return (
    <div data-testid={`panel-${kind}-${row.slug}`}>
      <div className="flex flex-wrap items-center gap-2 py-1.5">
        <Arrows name={row.name_es} index={index} last={last} busy={ctx.busy} onMove={onMove} />
        <div className={`min-w-0 flex-1 basis-40 ${visible ? '' : 'opacity-70'}`}>
          <Title className="break-words font-title font-bold">
            {row.name_es}{row.name_en && row.name_en !== row.name_es && <span className="font-normal text-muted"> · {row.name_en}</span>}
          </Title>
          <p className="break-words font-mono text-xs text-muted">
            {[row.slug, meta, countable && used != null && t('admin.panel.count', { n: used })].filter(Boolean).join(' · ')}
          </p>
        </div>
        {!visible && <span className="vv-sticker">{t('admin.panel.hidden')}</span>}
        <div className="flex flex-wrap gap-2">
          {actions}
          {editable && (
            <button type="button" className={small} aria-expanded={editing} aria-label={`${t('admin.taxonomy.edit')} ${row.name_es}`} onClick={() => setEditing((v) => !v)}>
              {t('admin.taxonomy.edit')}
            </button>
          )}
          <button type="button" className={small} disabled={ctx.busy} aria-label={`${t(visible ? 'admin.panel.hide' : 'admin.panel.show')} ${row.name_es}`} onClick={toggle}>
            {t(visible ? 'admin.panel.hide' : 'admin.panel.show')}
          </button>
          {removable && (
            <button
              type="button"
              className={small}
              disabled={ctx.busy || blocked}
              title={used > 0 ? t('admin.panel.inUse', { n: used }) : undefined}
              aria-label={`${t('admin.taxonomy.delete')} ${row.name_es}`}
              onClick={remove}
            >
              {t('admin.taxonomy.delete')}
            </button>
          )}
        </div>
      </div>
      {note && <p className="pb-1 text-xs text-muted">{note}</p>}
      {editing && (
        <PanelForm
          kind={kind}
          existing
          ranged={ranged}
          initial={{ ...row, is_active: row.is_active !== false }}
          label={`${t('admin.taxonomy.edit')} ${row.name_es}`}
          onCancel={() => setEditing(false)}
          onSubmit={async (form) => {
            const saved = await ctx.api.updateTaxon(kind, row.id, form)
            setEditing(false)
            await ctx.done(t('admin.taxonomy.saved', { name: saved?.name_es ?? form.name_es }))
          }}
        />
      )}
      {children}
    </div>
  )
}

const nextOrder = (rows) => Math.max(0, ...rows.map((r) => Number(r.sort_order) || 0)) + 10

/** Botón que abre el formulario de alta de una opción o subfiltro. */
function useCreator(ctx, group, parent) {
  const { t } = useLocale()
  const [open, setOpen] = useState(false)
  const ranged = isRangeGroup(group)
  const key = parent ? 'Child' : ranged ? 'Range' : 'Option'
  const label = t(`admin.panel.new${key}`, { name: (parent ?? group).name_es })
  return {
    button: (
      <button type="button" className={small} aria-expanded={open} aria-label={label} onClick={() => setOpen((v) => !v)}>
        {t(`admin.panel.add${key}`)}
      </button>
    ),
    form: open && (
      <PanelForm
        kind="filter"
        ranged={ranged}
        label={label}
        initial={{
          filter_group: group.slug,
          parent_id: parent?.id ?? null,
          parent_slug: parent?.slug,
          in_panel: true,
          sort_order: nextOrder(parent ? parent.children : group.options),
        }}
        onCancel={() => setOpen(false)}
        onSubmit={async (form) => {
          const created = await ctx.api.createTaxon('filter', form)
          setOpen(false)
          await ctx.done(t('admin.taxonomy.created', { name: created?.name_es ?? form.name_es }))
        }}
      />
    ),
  }
}

function OptionRow({ group, option, index, last, ctx, onMove }) {
  const { t, lang } = useLocale()
  const creator = useCreator(ctx, group, option)
  const children = option.children ?? []
  const fixed = ['era', 'purchase'].includes(group.source)
  const isPromo = group.source === 'purchase' && option.slug === 'ofertas'
  const derived = isRangeGroup(group)
  const used = ctx.count((p) => matchOption(group.source, option, p, ctx.settings))
  return (
    <li>
      <Row
        kind="filter"
        row={option}
        index={index}
        last={last}
        // un rango no se guarda en los productos: el conteo informa, pero no impide eliminarlo
        used={derived ? 0 : used}
        countable={!derived}
        meta={derived ? [t('admin.panel.range', { min: option.range_min, max: option.range_max }), used != null && t('admin.panel.count', { n: used })].filter(Boolean).join(' · ') : null}
        removable={!fixed}
        editable={!isPromo}
        note={isPromo && <>{t('admin.panel.promoNote')}<Link to="/admin/promos/ofertas" className="font-bold text-primary-dark underline">{ctx.promoName(lang)}</Link>.</>}
        actions={canAddChildren(group) && creator.button}
        ctx={ctx}
        onMove={onMove}
      >
        {creator.form}
        {children.length > 0 && (
          <ul className="mb-1 ml-2.5 pl-4" style={{ borderLeft: 'var(--border-hard)' }} aria-label={t('admin.form.subfilters', { name: option.name_es })}>
            {children.map((c, i) => (
              <li key={c.id}>
                <Row
                  kind="filter"
                  row={c}
                  index={i}
                  last={children.length - 1}
                  used={ctx.count((p) => (p.filter_ids ?? []).includes(c.id))}
                  ctx={ctx}
                  onMove={ctx.mover('filter', children)}
                />
              </li>
            ))}
          </ul>
        )}
      </Row>
    </li>
  )
}

const NOTES = { category: 'admin.panel.categoryNote', price: 'admin.panel.priceNote', era: 'admin.panel.eraNote' }

function GroupCard({ group, index, last, ctx, onMove }) {
  const { t } = useLocale()
  const creator = useCreator(ctx, group)
  const { options } = group
  const isCategory = group.source === 'category'
  const used = isRangeGroup(group) ? 0 : ctx.count((p) => options.some((o) => matchOption(group.source, o, p, ctx.settings)))
  return (
    <li className="vv-box p-3">
      <Row
        kind="group"
        row={group}
        index={index}
        last={last}
        used={used}
        countable={!isRangeGroup(group)}
        meta={group.is_system ? t('admin.panel.system') : t(`admin.panel.type.${group.source}`)}
        removable={!group.is_system}
        note={group.is_system && NOTES[group.source] && t(NOTES[group.source])}
        actions={canAddOptions(group) && creator.button}
        ctx={ctx}
        onMove={onMove}
        title="h2"
      >
        {creator.form}
        {!options.length && !group.is_system && <p className="pt-2 text-sm text-muted">{t('admin.panel.emptyGroup')}</p>}
        {options.length > 0 && (
          <ul className="mt-2 pt-1 sm:pl-4" style={{ borderTop: 'var(--border-hard)' }} aria-label={group.name_es}>
            {isCategory
              ? options.map((c) => (
                <li key={c.id} className="flex flex-wrap items-baseline gap-x-3 py-1.5">
                  <span className="font-title font-bold">{c.name_es}</span>
                  <span className="text-sm text-muted">{c.children.map((s) => s.name_es).join(' · ')}</span>
                  <span className="ml-auto font-mono text-xs text-muted">{ctx.usage && t('admin.panel.count', { n: ctx.count((p) => matchOption('category', c, p)) })}</span>
                </li>
              ))
              : options.map((o, i) => (
                <OptionRow key={o.id} group={group} option={o} index={i} last={options.length - 1} ctx={ctx} onMove={ctx.mover('filter', options)} />
              ))}
          </ul>
        )}
      </Row>
    </li>
  )
}

export default function FilterPanelAdmin({ taxonomy, reload, onNotice }) {
  const api = useAdminApi()
  const { t } = useLocale()
  const settings = useSettings()
  const [usage, setUsage] = useState(null)
  const [usageError, setUsageError] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [creating, setCreating] = useState(false)

  const loadUsage = useCallback(() => api.listFilterUsage().then(
    (rows) => { setUsage(rows); setUsageError(null) },
    (e) => { setUsage(null); setUsageError(e.message) },
  ), [api])
  useEffect(() => { loadUsage() }, [loadUsage])

  // Aquí se ve todo, también lo que se apagó con el gestor anterior (is_active = false)
  const panel = useMemo(() => {
    const off = new Set(taxonomy.filters.filter((f) => f.is_active === false).map((f) => f.id))
    const all = buildPanel(taxonomy.groups ?? [], taxonomy.filters.map((f) => ({ ...f, is_active: true }))).filter((g) => g.id)
    const mark = (o) => ({ ...o, is_active: !off.has(o.id), children: (o.children ?? []).map(mark) })
    const categories = taxonomy.categories.map((c) => ({ ...c, subcategories: taxonomy.subcategories.filter((s) => s.category_id === c.id) }))
    return withCategories(all.map((g) => ({ ...g, options: g.options.map(mark) })), categories)
  }, [taxonomy.groups, taxonomy.filters, taxonomy.categories, taxonomy.subcategories])

  async function done(notice) {
    await Promise.all([reload(), loadUsage()])
    onNotice(notice)
  }
  async function run(action, notice) {
    setBusy(true)
    setError(null)
    onNotice(null)
    try {
      await action()
      await done(notice)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  /** Intercambia con el vecino y renumera su nivel (10, 20, 30…); solo se guardan las filas que cambian. */
  const mover = (kind, rows) => (index, step) => {
    const next = [...rows]
    const [row] = next.splice(index, 1)
    next.splice(index + step, 0, row)
    run(async () => {
      for (const [i, r] of next.entries()) {
        const sort_order = (i + 1) * 10
        if (r.sort_order !== sort_order) await api.setTaxonFields(kind, r.id, { sort_order })
      }
    }, t('admin.panel.reordered'))
  }
  const ctx = {
    api, busy, run, done, mover, settings, usage,
    count: (test) => (usage ? usage.filter(test).length : null),
    sourceOf: (row) => panel.find((g) => g.slug === row.filter_group) ?? {},
    promoName: (lang) => taxonName({ name_es: settings.promo_section_title_es, name_en: settings.promo_section_title_en }, lang),
  }

  return (
    <section className="space-y-4" aria-label={t('admin.taxonomy.tab.panel')}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 flex-1 basis-60 text-sm text-muted">{t('admin.panel.intro')}</p>
        <button type="button" className="vv-btn vv-btn-primary" aria-expanded={creating} onClick={() => setCreating((v) => !v)}>{t('admin.panel.addGroup')}</button>
      </div>
      {creating && (
        <PanelForm
          kind="group"
          label={t('admin.panel.newGroup')}
          initial={{ sort_order: nextOrder(panel), in_panel: true }}
          onCancel={() => setCreating(false)}
          onSubmit={async (form) => {
            const created = await api.createTaxon('group', form)
            setCreating(false)
            await done(t('admin.taxonomy.created', { name: created?.name_es ?? form.name_es }))
          }}
        />
      )}
      {error && <p role="alert" className="rounded-brand bg-[var(--color-accent-tint)] p-3 text-sm font-bold" style={{ border: 'var(--border-hard)' }}>{error}</p>}
      {usageError && <p role="alert" className="text-sm font-bold">{t('admin.panel.usageError', { message: usageError })}</p>}
      <ul className="space-y-3" aria-label={t('admin.panel.preview')}>
        {panel.map((group, i) => (
          <GroupCard key={group.id} group={group} index={i} last={panel.length - 1} ctx={ctx} onMove={mover('group', panel)} />
        ))}
      </ul>
    </section>
  )
}
