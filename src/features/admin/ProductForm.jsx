// Formulario de producto compartido por revisión, alta y edición.
// Arriba, en 4 filas, lo que se revisa siempre; abajo, barras plegables (cerradas por defecto) con un resumen.
// compact: versión apretada para la revisión rápida (campos más bajos).
// Etiquetas, licencia y época sincronizan en segundo plano sus filtros de catalog_filters (grupos estado,
// licencia y epoca); en "Filtros adicionales" solo se eligen los de grupos propios. Al elegir una opción con subfiltros
// (Licenciado → Navarrete…) aparece debajo su selector; al quitarla, sus subfiltros se limpian solos.
import { createContext, useContext, useEffect, useId, useRef, useState } from 'react'
import { TAG_LABELS, tagLabel } from '../../shared/labels.js'
import { isOriginalFor, licenseOf } from '../../shared/license.js'
import { useLocale } from '../../lib/locale.jsx'
import ComplementarySelector from './ComplementarySelector.jsx'
import { useTaxonomy } from './taxonomy.jsx'
import BadgeBuilder from './BadgeBuilder.jsx'
import { ConditionManager, TagManager } from './OptionManager.jsx'
import { DEFAULT_CONDITIONS, conditionName, conditionValue, isLegacyCondition } from '../../shared/condition.js'
import { FREQUENT_ORIGINS, originCode, originCountries, originName } from '../../shared/originCountries.js'
import { PUBLISHER_LABELS, publisherLabel, publisherLabelKey } from '../../shared/publisherLabel.js'
import { isBadVideoUrl } from '../../shared/video.js'
import { isProductCode } from '../../shared/productCode.js'
import {
  DEFAULT_PRODUCT_TYPE, PRODUCT_TYPES, PRODUCT_TYPE_KEYS, categoryOptions, childFilters, groupFilters, isExtraFilter,
  licenseFilters, licenseName, licenseOptions, subcategoryOptions, syncBuiltinFilters, taxonName,
} from '../../shared/taxonomy.js'

const WARNING_LABELS = {
  price_missing: 'No se leyó el precio',
  code_missing: 'No se leyó el código',
  title_missing: 'No se leyó el título',
  low_confidence: 'Lectura OCR dudosa',
  multiple_prices: 'Varios precios: revisa las versiones',
  license_unknown: 'No se sabe si es original',
  category_missing: 'Sin categoría por carpeta',
  duplicate_code: 'Código repetido: otro producto ya lo usa (se agregó un sufijo)',
  code_suspicious: 'Código dudoso',
}
export const warningLabel = (w) => WARNING_LABELS[w] ?? w

const CompactContext = createContext(false)

// Clases completas (Tailwind no ve clases armadas con plantillas).
const SPAN = { 2: 'sm:col-span-2', 3: 'sm:col-span-3', 4: 'sm:col-span-4', 6: 'sm:col-span-6', 7: 'sm:col-span-7', 8: 'sm:col-span-8', 12: 'sm:col-span-12' }

/** span: columnas que ocupa en la grilla de 12 (3 = un cuarto, 4 = un tercio, 6 = mitad, 12 = toda la fila). */
function Field({ label, children, span = 6, wide = false, hint, className = '' }) {
  const compact = useContext(CompactContext)
  return (
    <label className={`block ${SPAN[wide ? 12 : span]} ${className}`}>
      <span className={`block font-bold ${compact ? 'mb-0.5 text-xs' : 'mb-1 text-sm'}`}>{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  )
}

/** Barra plegable: cerrada muestra el título y un resumen corto; abierta, el contenido. */
function Accordion({ title, summary, children, testId, defaultOpen = false }) {
  const compact = useContext(CompactContext)
  const [open, setOpen] = useState(defaultOpen)
  return (
    <details
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
      className="rounded-brand bg-card"
      style={{ border: 'var(--border-hard)' }}
      data-testid={testId}
    >
      <summary className={`flex cursor-pointer list-none items-center gap-2 px-3 text-sm font-bold ${compact ? 'min-h-[40px]' : 'min-h-[44px]'}`}>
        <span aria-hidden="true" className="font-mono">{open ? '▾' : '▸'}</span>
        <span className="shrink-0">{title}</span>
        {!open && summary && <span className="min-w-0 flex-1 truncate text-right text-xs font-normal text-muted" data-testid={testId && `${testId}-summary`}>{summary}</span>}
      </summary>
      <div className={`space-y-3 px-3 pb-3 ${compact ? 'pt-0.5' : 'pt-1'}`}>{children}</div>
    </details>
  )
}

const EN_FIELDS = ['title_en', 'extras_en', 'condition_en']
const hasEnglish = (value, conditions) => EN_FIELDS.some((k) => (k !== 'condition_en' || isLegacyCondition(value.condition, conditions)) && String(value[k] ?? '').trim())

/** Traducción al inglés: plegada por defecto; abierta si ya hay algo escrito. */
function EnglishFields({ value, set, conditions }) {
  const compact = useContext(CompactContext)
  const inputClass = `vv-input ${compact ? 'vv-input-compact' : ''}`
  const [open, setOpen] = useState(() => hasEnglish(value, conditions))
  // Las opciones de Estado llevan su propia traducción: esta solo hace falta con un texto anterior
  const legacyCondition = isLegacyCondition(value.condition, conditions)
  const field = (key, label, props = {}) => (
    <Field label={label} wide hint={props.hint}>
      {props.multiline ? (
        <textarea value={value[key] ?? ''} onChange={(e) => set({ [key]: e.target.value })} rows={2} className={`${inputClass} py-2`} />
      ) : (
        <input type="text" value={value[key] ?? ''} onChange={(e) => set({ [key]: e.target.value })} placeholder={props.placeholder} className={inputClass} />
      )}
    </Field>
  )
  return (
    <details
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
      className="rounded-brand bg-card"
      style={{ border: 'var(--border-hard)' }}
      data-testid="english-fields"
    >
      <summary className={`flex cursor-pointer list-none items-center justify-between gap-2 px-3 text-sm font-bold ${compact ? 'min-h-[38px]' : 'min-h-[44px]'}`}>
        Traducción al inglés (opcional)
        <span aria-hidden="true" className="font-mono text-lg">{open ? '−' : '+'}</span>
      </summary>
      <div className="grid gap-3 px-3 pb-3 sm:grid-cols-12">
        <p className="text-xs text-muted sm:col-span-12">Si lo dejas vacío, la tienda en inglés muestra el texto en español.</p>
        {field('title_en', 'Título (EN)', { placeholder: value.title ? `p. ej. ${value.title}` : undefined })}
        {legacyCondition && field('condition_en', 'Estado (EN)', { placeholder: 'Sealed, Complete sticker set…' })}
        {field('extras_en', 'Incluye (EN)', { multiline: true })}
      </div>
    </details>
  )
}

/**
 * Estado: Sin especificar y las opciones de "Gestionar estados". Un texto libre de antes sigue elegido, marcado
 * "(anterior)", y la opción queda en la lista mientras se edita: se puede volver a él. Móntalo con key={producto.id}.
 */
function ConditionSelect({ value, rows, onChange, className }) {
  const { t, lang } = useLocale()
  const current = conditionValue(value, rows)
  const [previous, setPrevious] = useState(null)
  if (isLegacyCondition(current, rows) && previous !== current) setPrevious(current)
  return (
    <select value={current} onChange={(e) => onChange(e.target.value)} className={className}>
      <option value="">{t('admin.condition.none')}</option>
      {rows.map((r) => <option key={r.slug} value={r.slug}>{taxonName(r, lang)}</option>)}
      {previous && isLegacyCondition(previous, rows) && <option value={previous}>{t('admin.condition.previous', { value: previous })}</option>}
    </select>
  )
}

/** Procedencia: los países más usados arriba y luego todos, en orden alfabético. Guarda el código ISO ("PE"). */
function OriginSelect({ value, onChange, className }) {
  const { t, lang } = useLocale()
  const option = (code, name) => <option key={code} value={code}>{name}</option>
  return (
    <select value={originCode(value) ?? ''} onChange={(e) => onChange(e.target.value || null)} className={className}>
      <option value="">{t('admin.origin.none')}</option>
      <optgroup label={t('admin.origin.frequent')}>{FREQUENT_ORIGINS.map((code) => option(code, originName(code, lang)))}</optgroup>
      <optgroup label={t('admin.origin.all')}>{originCountries(lang).map((c) => option(c.code, c.name))}</optgroup>
    </select>
  )
}

/** Editorial o Marca: el selector cambia el nombre del dato en la ficha pública; el valor es el mismo campo. */
function PublisherField({ label, value, onLabel, onValue, inputClass }) {
  const { t } = useLocale()
  const compact = useContext(CompactContext)
  const id = useId()
  return (
    <div className="block sm:col-span-5">
      <label htmlFor={id} className={`block font-bold ${compact ? 'mb-0.5 text-xs' : 'mb-1 text-sm'}`}>{t(publisherLabelKey(label))}</label>
      <div className="flex gap-2">
        <select aria-label={t('admin.publisher.type')} value={publisherLabel(label)} onChange={(e) => onLabel(e.target.value)} className={`${inputClass} !w-[112px] shrink-0`}>
          {PUBLISHER_LABELS.map((v) => <option key={v} value={v}>{t(publisherLabelKey(v))}</option>)}
        </select>
        <input id={id} type="text" value={value ?? ''} onChange={(e) => onValue(e.target.value)} className={`${inputClass} min-w-0 flex-1`} />
      </div>
    </div>
  )
}

/** "Gestionar etiquetas +" / "Gestionar estados +": abre o cierra su panel. */
function ManageToggle({ open, onToggle, children }) {
  return (
    <button type="button" aria-expanded={open} onClick={onToggle} className="block min-h-[44px] text-sm font-bold text-primary-dark underline">
      {children} {open ? '−' : '+'}
    </button>
  )
}

/** Chips de selección múltiple (etiquetas o filtros). */
function Chip({ on, onToggle, children, dim = false }) {
  const compact = useContext(CompactContext)
  return (
    <label
      className={`flex cursor-pointer items-center rounded-brand font-bold ${compact ? 'min-h-[32px] px-2 text-xs' : 'min-h-[40px] px-2.5 text-sm'} ${on ? 'bg-navy text-card' : 'bg-card'} ${dim ? 'opacity-60' : ''}`}
      style={{ border: 'var(--border-hard)' }}
    >
      <input type="checkbox" checked={on} onChange={onToggle} className="sr-only" />
      {children}
    </label>
  )
}

/** Subfiltros de una opción elegida ("Licenciado" → Navarrete, Panini…). Sin subfiltros no ocupa lugar. */
function SubfilterPicker({ parent, filters, value = [], onChange }) {
  const { t } = useLocale()
  const children = childFilters(filters, parent?.id, value)
  if (!children.length) return null
  const toggle = (id) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id])
  return (
    <fieldset className="w-full pl-3" style={{ borderLeft: 'var(--border-hard)' }} data-testid={`subfilters-${parent.slug}`}>
      <legend className="float-left mb-1 w-full text-xs font-bold">{t('admin.form.subfilters', { name: parent.name_es })}</legend>
      <div className="clear-both flex flex-wrap gap-1.5">
        {children.map((c) => <Chip key={c.id} on={value.includes(c.id)} onToggle={() => toggle(c.id)}>{hiddenMark(t, c)}</Chip>)}
      </div>
    </fieldset>
  )
}

/** Nombre del gestor; si la opción está oculta en la tienda, se avisa. */
const hiddenMark = (t, f) => `${f.name_es}${f.in_panel === false ? ` ${t('admin.panel.hiddenMark')}` : ''}`

/** Filtros adicionales (los de grupos propios), agrupados; sin los que reflejan etiquetas/licencia/época. */
function FilterPicker({ value = [], onChange, extra, groupNames }) {
  const { t } = useLocale()
  const groups = groupFilters(extra.filter((f) => !f.parent_id), value)
  const toggle = (id) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id])
  if (groups.length === 0) return <p className="text-xs text-muted">{t('admin.filters.empty')}</p>
  return (
    <fieldset data-testid="filter-picker" className="space-y-1.5">
      <legend className="sr-only">{t('admin.form.extraFilters')}</legend>
      {groups.map(({ group, filters: list }) => (
        <div key={group} className="flex flex-wrap items-center gap-1.5">
          <span className="w-full text-xs font-bold text-muted sm:w-20">{groupNames.get(group) ?? group}</span>
          {list.map((f) => (
            <Chip key={f.id} on={value.includes(f.id)} onToggle={() => toggle(f.id)} dim={f.is_active === false}>{hiddenMark(t, f)}</Chip>
          ))}
          {list.filter((f) => value.includes(f.id)).map((f) => (
            <SubfilterPicker key={f.id} parent={f} filters={extra} value={value} onChange={onChange} />
          ))}
        </div>
      ))}
    </fieldset>
  )
}

/** "Más solicitado": casilla compacta en la fila del título. */
function MostRequestedToggle({ checked, onChange }) {
  const compact = useContext(CompactContext)
  const { t } = useLocale()
  return (
    <label
      className={`flex cursor-pointer items-center gap-2 self-end rounded-brand px-2.5 font-bold sm:col-span-3 ${compact ? 'min-h-[38px] text-xs' : 'min-h-[44px] text-sm'} ${checked ? 'bg-[var(--color-primary-tint)]' : 'bg-card'}`}
      style={{ border: 'var(--border-hard)' }}
      title={t('admin.mostRequested.hint')}
      data-testid="most-requested"
    >
      <input
        type="checkbox"
        role="switch"
        aria-checked={!!checked}
        aria-label={t('admin.mostRequested.label')}
        checked={!!checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-5 w-5 accent-[var(--color-primary-dark)]"
      />
      <span aria-hidden="true">{t('admin.mostRequested.short')}</span>
    </label>
  )
}

/** "Mostrar en Cortesías": crea o reactiva la cortesía ligada al guardar; apagarla solo la oculta. */
function CourtesyToggle({ value, onChange, inputClass }) {
  const { t } = useLocale()
  const compact = useContext(CompactContext)
  const on = !!value.enabled
  const area = (key, label) => (
    <Field label={label} span={6}>
      <textarea value={value[key] ?? ''} onChange={(e) => onChange({ ...value, [key]: e.target.value })} rows={2} className={`${inputClass} py-2`} />
    </Field>
  )
  return (
    <div className="rounded-brand bg-card px-3 py-1" style={{ border: 'var(--border-hard)' }} data-testid="courtesy-toggle">
      <label className={`flex cursor-pointer items-center gap-3 font-bold ${compact ? 'min-h-[36px] text-sm' : 'min-h-[44px]'}`}>
        <input
          type="checkbox"
          role="switch"
          aria-checked={on}
          checked={on}
          onChange={(e) => onChange({ ...value, enabled: e.target.checked })}
          className="h-5 w-5 accent-[var(--color-primary-dark)]"
        />
        {t('admin.courtesies.toggle')}
      </label>
      {on && (
        <div className="grid gap-3 pb-2 sm:grid-cols-12">
          <p className="text-xs text-muted sm:col-span-12">{t('admin.courtesies.toggleHint')}</p>
          {area('conditions_es', t('admin.courtesies.conditionsOptional'))}
          {area('conditions_en', t('admin.courtesies.conditionsEn'))}
        </div>
      )}
    </div>
  )
}

/**
 * Código del producto. Al crear (`onChange`) llega generado y se puede cambiar por otro de 8 dígitos.
 * En un producto que ya existe es de solo lectura: el trigger products_lock_code de la base no deja cambiarlo.
 */
export function CodeField({ value, isNew = false, savedCode, onChange }) {
  const { t } = useLocale()
  const compact = useContext(CompactContext)
  const invalid = !!onChange && value != null && value !== savedCode && !isProductCode(value)
  const hint = invalid
    ? <span role="alert" className="font-bold text-navy">{t('admin.code.invalid')}</span>
    : t(isNew ? 'admin.code.auto' : 'admin.code.edit')
  return (
    <Field label={t('admin.code.label')} span={4} hint={hint}>
      <input
        type="text"
        readOnly={!onChange}
        onChange={onChange && ((e) => onChange(e.target.value.toUpperCase()))}
        autoCapitalize="characters"
        autoComplete="off"
        aria-invalid={invalid || undefined}
        value={value ?? ''}
        placeholder={isNew ? t('admin.code.pending') : undefined}
        className={`vv-input ${compact ? 'vv-input-compact' : ''} ${onChange ? '' : 'cursor-default !bg-[var(--color-navy-tint)]'} font-mono`}
      />
    </Field>
  )
}

export default function ProductForm({ value, onChange, errors = [], compact = false, onCodeChange, savedCode }) {
  const { t, lang } = useLocale()
  const taxonomy = useTaxonomy()
  const filters = taxonomy.filters ?? []
  // Todo cambio pasa por aquí: etiquetas, licencia y época arrastran sus filtros incorporados.
  const set = (patch) => {
    const next = { ...value, ...patch }
    onChange({ ...next, filter_ids: syncBuiltinFilters(next, filters) })
  }

  // Al abrir un producto (o al llegar la taxonomía), los filtros incorporados se alinean con sus campos.
  useEffect(() => {
    const synced = syncBuiltinFilters(value, filters)
    if (synced !== (value.filter_ids ?? [])) onChange({ ...value, filter_ids: synced })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value.id, filters])

  // Lo último escrito, para cuando termina una operación del gestor de etiquetas (el dueño puede seguir escribiendo)
  const latest = useRef(null)
  latest.current = { value, set }
  const [managingTags, setManagingTags] = useState(false)
  const dropTag = (slug) => {
    const { value: now, set: setNow } = latest.current
    if ((now.tags ?? []).includes(slug)) setNow({ tags: now.tags.filter((x) => x !== slug) })
  }

  const conditions = taxonomy.conditions ?? DEFAULT_CONDITIONS
  const [managingConditions, setManagingConditions] = useState(false)
  // Solo se puede eliminar una opción sin productos: aquí únicamente puede quedar elegida sin guardar
  const dropCondition = (slug) => {
    const { value: now, set: setNow } = latest.current
    if (conditionValue(now.condition, conditions) === slug) setNow({ condition: '' })
  }

  const categories = categoryOptions(taxonomy.categories, value.category)
  const subcategories = subcategoryOptions(taxonomy.categories, taxonomy.subcategories, value.category, value.subcategory_id)
  const extraFilters = filters.filter(isExtraFilter)
  const groupNames = new Map((taxonomy.groups ?? []).map((g) => [g.slug, taxonName(g, lang)]))
  const filterIds = value.filter_ids ?? []
  const chosenExtra = extraFilters.filter((f) => filterIds.includes(f.id))

  const inputClass = `vv-input ${compact ? 'vv-input-compact' : ''}`
  const input = (key, props = {}) => (
    <input
      {...props}
      value={value[key] ?? ''}
      onChange={(e) => set({ [key]: e.target.value })}
      className={`${inputClass} ${props.className ?? ''}`}
    />
  )
  const tags = value.tags ?? []
  // Etiquetas de Estado: las del gestor, en su orden, más las que el producto ya tenga (sin gestor, las de siempre)
  const tagRows = filters.filter((f) => f.filter_group === 'estado' && !f.parent_id).sort((a, b) => a.sort_order - b.sort_order)
  const activeTags = tagRows.filter((f) => f.is_active !== false).map((f) => f.slug)
  const tagOptions = [...new Set([...(activeTags.length ? activeTags : Object.keys(TAG_LABELS)), ...tags])]
  const tagText = (tag) => tagLabel(t, tag, tagRows, lang)
  const variants = value.variants ?? []
  const badVideo = isBadVideoUrl(value.video_url)
  const license = licenseOf(value) ?? ''
  const licenseRow = filters.find((f) => f.filter_group === 'licencia' && !f.parent_id && f.slug === license)
  const eraName = (slug, fallback) => taxonName(filters.find((f) => f.filter_group === 'epoca' && f.slug === slug), lang) || fallback
  const activeLicenses = licenseFilters(filters)
  const retiredLicense = activeLicenses.length && !activeLicenses.some((f) => f.slug === license) ? license : null
  const gap = compact ? 'gap-2' : 'gap-3'

  const tagSummary = [conditionName(value.condition, conditions, lang), ...tags.map(tagText)].filter(Boolean).join(' · ')
  const moreSummary = [
    String(value.extras ?? '').trim() && t('admin.form.hasExtras'),
    (value.complementary_product_ids ?? []).length > 0 && t('admin.form.complementsCount', { n: value.complementary_product_ids.length }),
    hasEnglish(value, conditions) && 'EN',
  ].filter(Boolean).join(' · ')

  return (
    <CompactContext.Provider value={compact}>
    <div className={compact ? 'space-y-2' : 'space-y-3'}>
      {(value.ocr_warnings ?? []).length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Avisos del OCR" data-testid="warnings">
          {value.ocr_warnings.map((w) => (
            <li key={w} className="vv-sticker vv-sticker-warm">{warningLabel(w)}</li>
          ))}
        </ul>
      )}

      <div className={`grid sm:grid-cols-12 ${gap}`}>
        {/* Fila 1: código, categoría, subcategoría */}
        <CodeField value={value.code} isNew={!value.id} savedCode={savedCode} onChange={onCodeChange} />
        <Field label={t('admin.category.label')} span={4}>
          {/* Cambiar de categoría limpia la subcategoría (pertenece a la anterior) */}
          <select value={value.category ?? ''} onChange={(e) => set({ category: e.target.value, subcategory_id: null })} className={inputClass}>
            <option value="">{t('admin.category.choose')}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>{taxonName(c)}{c.is_active === false ? ` ${t('admin.category.inactive')}` : ''}</option>
            ))}
            {value.category && !categories.some((c) => c.slug === value.category) && <option value={value.category}>{value.category}</option>}
          </select>
        </Field>
        <Field label={t('admin.subcategory.label')} span={4}>
          <select
            value={value.subcategory_id ?? ''}
            onChange={(e) => set({ subcategory_id: e.target.value || null })}
            disabled={subcategories.length === 0}
            title={value.category && subcategories.length === 0 ? t('admin.subcategory.empty') : undefined}
            className={inputClass}
          >
            <option value="">{t('admin.subcategory.none')}</option>
            {subcategories.map((s) => <option key={s.id} value={s.id}>{taxonName(s)}</option>)}
          </select>
        </Field>

        {/* Fila 2: título, tipo, más solicitado */}
        <Field label="Título" span={6}>{input('title', { type: 'text' })}</Field>
        <Field label={t('admin.productType.label')} span={3}>
          <select value={value.product_type ?? DEFAULT_PRODUCT_TYPE} onChange={(e) => set({ product_type: e.target.value })} className={inputClass}>
            {PRODUCT_TYPES.map((type) => <option key={type} value={type}>{t(PRODUCT_TYPE_KEYS[type])}</option>)}
          </select>
        </Field>
        <MostRequestedToggle checked={value.is_most_requested} onChange={(on) => set({ is_most_requested: on })} />

        {/* Fila 3: precio, descuento, stock, año y peso */}
        <Field label="Precio (S/)" span={3} hint={value.is_preorder ? 'En preventa puede quedar vacío' : undefined}>
          {input('price', { type: 'number', inputMode: 'decimal', min: 0, step: '0.01', className: 'font-mono' })}
        </Field>
        <Field label="Descuento (%)" span={2}>{input('discount_percent', { type: 'number', min: 0, max: 90, className: 'font-mono' })}</Field>
        <Field label="Stock" span={2}>{input('stock', { type: 'number', min: 0, className: 'font-mono' })}</Field>
        <Field label="Año" span={2}>{input('year', { type: 'number', className: 'font-mono' })}</Field>
        <Field label="Peso" span={3}>{input('weight', { type: 'text', placeholder: '350 g', className: 'font-mono' })}</Field>

        {/* Fila 4: licencia, época, procedencia; luego los subfiltros de la licencia; fila 5: editorial y video */}
        <Field label={groupNames.get('licencia') ?? t('admin.license.label')} span={4}>
          <select
            value={license}
            onChange={(e) => {
              const type = e.target.value || null
              set({ license_type: type, is_original: isOriginalFor(type) })
            }}
            className={inputClass}
          >
            <option value="">{t('admin.license.none')}</option>
            {/* Las del gestor de filtros; un valor que ya no está ahí se conserva, marcado, hasta que se elija otro */}
            {licenseOptions(filters, license).map((slug) => (
              <option key={slug} value={slug}>
                {licenseName(t, slug, filters, lang)}{retiredLicense === slug ? ` ${t('admin.license.retired')}` : ''}
              </option>
            ))}
          </select>
        </Field>
        <Field label={groupNames.get('epoca') ?? 'Época'} span={4}>
          <select value={value.era ?? ''} onChange={(e) => set({ era: e.target.value || null })} className={inputClass}>
            <option value="">Sin definir</option>
            <option value="retro">{eraName('retro', 'Retro')}</option>
            <option value="moderna">{eraName('moderna', 'Moderna')}</option>
          </select>
        </Field>
        <Field label={t('fact.origin')} span={4}>
          <OriginSelect value={value.origin_country} onChange={(origin_country) => set({ origin_country })} className={inputClass} />
        </Field>
        <div className="empty:hidden sm:col-span-12">
          <SubfilterPicker parent={licenseRow} filters={filters} value={filterIds} onChange={(ids) => set({ filter_ids: ids })} />
        </div>
        <PublisherField
          label={value.publisher_label}
          value={value.editorial}
          onLabel={(publisher_label) => set({ publisher_label })}
          onValue={(editorial) => set({ editorial })}
          inputClass={inputClass}
        />
        <Field
          label={t('admin.video.label')}
          span={7}
          hint={badVideo ? <span role="alert" className="font-bold text-navy">{t('admin.video.invalid')}</span> : t('admin.video.hint')}
        >
          {input('video_url', { type: 'text', inputMode: 'url', autoComplete: 'off', placeholder: t('admin.video.placeholder'), 'aria-invalid': badVideo || undefined })}
        </Field>

        {/* Preventa: casilla en línea; la fecha de llegada va con la etiqueta, justo debajo */}
        <label className={`flex items-center gap-3 font-bold sm:col-span-4 ${compact ? 'min-h-[36px] text-sm' : 'min-h-[44px]'}`}>
          <input type="checkbox" checked={!!value.is_preorder} onChange={(e) => set({ is_preorder: e.target.checked })} className="h-5 w-5 accent-[var(--color-primary-dark)]" />
          Preventa
        </label>
        <label className={`flex items-center gap-3 font-bold sm:col-span-8 ${compact ? 'min-h-[36px] text-sm' : 'min-h-[44px]'}`} title={t('admin.promo.toggleHint')}>
          <input type="checkbox" role="switch" aria-checked={!!value.is_in_promo} checked={!!value.is_in_promo} onChange={(e) => set({ is_in_promo: e.target.checked })} className="h-5 w-5 accent-[var(--color-primary-dark)]" />
          {t('admin.promo.toggle')}
        </label>
      </div>

      <BadgeBuilder key={value.id ?? 'new'} value={value} set={set} inputClass={inputClass} />
      {value.courtesy && <CourtesyToggle value={value.courtesy} onChange={(courtesy) => set({ courtesy })} inputClass={inputClass} />}

      <Accordion title={t('admin.form.tagsState')} summary={tagSummary || t('admin.form.none')} testId="tags-accordion">
        <Field label="Estado" wide>
          <ConditionSelect key={value.id ?? 'new'} value={value.condition} rows={conditions} onChange={(condition) => set({ condition })} className={inputClass} />
        </Field>
        {taxonomy.live && taxonomy.conditions && (
          <ManageToggle open={managingConditions} onToggle={() => setManagingConditions((v) => !v)}>{t('admin.conditions.manage')}</ManageToggle>
        )}
        {managingConditions && <ConditionManager rows={conditions} reload={taxonomy.reload} onDeleted={dropCondition} />}
        <fieldset>
          <legend className="mb-1 text-xs font-bold">Etiquetas</legend>
          <div className="flex flex-wrap gap-1.5">
            {tagOptions.map((tag) => {
              const on = tags.includes(tag)
              return (
                <Chip key={tag} on={on} onToggle={() => set({ tags: on ? tags.filter((x) => x !== tag) : [...tags, tag] })}>{tagText(tag)}</Chip>
              )
            })}
          </div>
        </fieldset>
        {taxonomy.live && (
          <ManageToggle open={managingTags} onToggle={() => setManagingTags((v) => !v)}>{t('admin.tags.manage')}</ManageToggle>
        )}
        {managingTags && <TagManager filters={filters} rows={tagRows} reload={taxonomy.reload} onDeleted={dropTag} />}
        {tagRows.filter((f) => tags.includes(f.slug)).map((f) => (
          <SubfilterPicker key={f.id} parent={f} filters={filters} value={filterIds} onChange={(ids) => set({ filter_ids: ids })} />
        ))}
      </Accordion>

      <Accordion
        title={t('admin.form.extraFilters')}
        summary={chosenExtra.length ? t('admin.filters.count', { n: chosenExtra.length }) : t('admin.form.none')}
        testId="filters-accordion"
      >
        <FilterPicker value={filterIds} extra={extraFilters} groupNames={groupNames} onChange={(ids) => set({ filter_ids: ids })} />
      </Accordion>

      <Accordion
        title={t('admin.form.variants')}
        summary={variants.length ? t('admin.form.variantsCount', { n: variants.length }) : t('admin.form.none')}
        testId="variants-accordion"
        defaultOpen={variants.length > 0}
      >
        {variants.map((v, i) => (
          <div key={i} className="flex gap-2">
            <input aria-label={`Versión ${i + 1}`} value={v.label} onChange={(e) => set({ variants: variants.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} className={`${inputClass} flex-1`} />
            <input aria-label={`Precio versión ${i + 1}`} type="number" value={v.price ?? ''} onChange={(e) => set({ variants: variants.map((x, j) => (j === i ? { ...x, price: e.target.value } : x)) })} className={`${inputClass} w-28 font-mono`} />
            <button type="button" onClick={() => set({ variants: variants.filter((_, j) => j !== i) })} className="vv-btn vv-btn-ghost px-3" aria-label={`Quitar versión ${i + 1}`}>×</button>
          </div>
        ))}
        <button type="button" onClick={() => set({ variants: [...variants, { label: '', price: '' }] })} className="text-sm font-bold text-primary-dark underline">
          + Agregar versión
        </button>
      </Accordion>

      <Accordion title={t('admin.form.more')} summary={moreSummary || t('admin.form.none')} testId="more-accordion">
        <Field label="Incluye (extras)" wide>
          <textarea value={value.extras ?? ''} onChange={(e) => set({ extras: e.target.value })} rows={2} className={`${inputClass} py-2`} />
        </Field>
        <ComplementarySelector
          productId={value.id}
          value={value.complementary_product_ids ?? []}
          onChange={(ids) => set({ complementary_product_ids: ids })}
          compact={compact}
        />
        <EnglishFields value={value} set={set} conditions={conditions} />
      </Accordion>

      {errors.length > 0 && (
        <div role="alert" className="rounded-brand bg-[var(--color-accent-tint)] p-3 text-sm" style={{ border: 'var(--border-hard)' }}>
          <p className="font-bold">Para publicar falta:</p>
          <ul className="list-disc pl-5">{errors.map((e) => <li key={e}>{e}</li>)}</ul>
        </div>
      )}
    </div>
    </CompactContext.Provider>
  )
}
