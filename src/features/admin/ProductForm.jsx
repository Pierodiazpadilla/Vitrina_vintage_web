// Formulario de producto compartido por revisión, alta y edición.
// compact: versión apretada para la revisión rápida (campos más bajos, 3 columnas, bloques plegables).
import { createContext, useContext, useState } from 'react'
import { CATEGORIES } from '../../shared/catalogRules.js'
import { TAG_LABELS } from '../catalog/Badges.jsx'
import { LICENSE_LABEL_KEYS, LICENSE_TYPES, isOriginalFor, licenseOf } from '../../shared/license.js'
import { useLocale } from '../../lib/locale.jsx'
import ComplementarySelector from './ComplementarySelector.jsx'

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

/** span: columnas que ocupa en la grilla de 6 (2 = un tercio, 3 = mitad, 6 = toda la fila). */
function Field({ label, children, span = 3, wide = false, hint }) {
  const compact = useContext(CompactContext)
  const cols = { 2: 'sm:col-span-2', 3: 'sm:col-span-3', 6: 'sm:col-span-6' }[wide ? 6 : span]
  return (
    <label className={`block ${cols}`}>
      <span className={`block font-bold ${compact ? 'mb-0.5 text-xs' : 'mb-1 text-sm'}`}>{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  )
}

const EN_FIELDS = ['title_en', 'extras_en', 'condition_en']

/** Traducción al inglés: plegada por defecto para no estorbar el flujo rápido; abierta si ya hay algo escrito. */
function EnglishFields({ value, set }) {
  const compact = useContext(CompactContext)
  const inputClass = `vv-input ${compact ? 'vv-input-compact' : ''}`
  const [open, setOpen] = useState(() => EN_FIELDS.some((k) => String(value[k] ?? '').trim()))
  const field = (key, label, props = {}) => (
    <Field label={label} wide={props.wide} hint={props.hint}>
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
      <div className="grid gap-3 px-3 pb-3 sm:grid-cols-6">
        <p className="text-xs text-muted sm:col-span-6">Si lo dejas vacío, la tienda en inglés muestra el texto en español.</p>
        {field('title_en', 'Título (EN)', { wide: true, placeholder: value.title ? `p. ej. ${value.title}` : undefined })}
        {field('condition_en', 'Estado (EN)', { wide: true, placeholder: 'Sealed, Complete sticker set…' })}
        {field('extras_en', 'Incluye (EN)', { wide: true, multiline: true })}
      </div>
    </details>
  )
}

export default function ProductForm({ value, onChange, errors = [], compact = false }) {
  const { t } = useLocale()
  const set = (patch) => onChange({ ...value, ...patch })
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
  const variants = value.variants ?? []
  const isTemp = String(value.code ?? '').toUpperCase().startsWith('TMP-')
  const license = licenseOf(value) ?? ''

  return (
    <CompactContext.Provider value={compact}>
    <div className={compact ? 'space-y-2.5' : 'space-y-4'}>
      {(value.ocr_warnings ?? []).length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Avisos del OCR" data-testid="warnings">
          {value.ocr_warnings.map((w) => (
            <li key={w} className="vv-sticker vv-sticker-warm">{warningLabel(w)}</li>
          ))}
        </ul>
      )}

      <div className={`grid sm:grid-cols-6 ${compact ? 'gap-2.5' : 'gap-3'}`}>
        <Field label="Código" hint={isTemp ? 'Código temporal: cámbialo si el banner tiene uno' : undefined}>
          {input('code', { type: 'text', autoComplete: 'off', className: `font-mono uppercase ${isTemp ? '!bg-[var(--color-accent-tint)]' : ''}`, 'data-temp': isTemp || undefined })}
        </Field>
        <Field label="Categoría">
          <select value={value.category ?? ''} onChange={(e) => set({ category: e.target.value })} className={inputClass}>
            <option value="">Elige…</option>
            {Object.entries(CATEGORIES).map(([slug, label]) => <option key={slug} value={slug}>{label}</option>)}
          </select>
        </Field>
        <Field label="Título" wide>{input('title', { type: 'text' })}</Field>

        <Field label="Precio (S/)" span={2} hint={value.is_preorder ? 'En preventa puede quedar vacío: “Precio a consultar”' : undefined}>
          {input('price', { type: 'number', inputMode: 'decimal', min: 0, step: '0.01', className: 'font-mono' })}
        </Field>
        <Field label="Descuento (%)" span={2}>{input('discount_percent', { type: 'number', min: 0, max: 90, className: 'font-mono' })}</Field>
        <Field label="Stock" span={2}>{input('stock', { type: 'number', min: 0, className: 'font-mono' })}</Field>

        <Field label={t('admin.license.label')} span={2}>
          <select
            value={license}
            onChange={(e) => {
              const type = e.target.value || null
              set({ license_type: type, is_original: isOriginalFor(type) })
            }}
            className={inputClass}
          >
            <option value="">{t('admin.license.none')}</option>
            {LICENSE_TYPES.map((type) => <option key={type} value={type}>{t(LICENSE_LABEL_KEYS[type])}</option>)}
          </select>
        </Field>
        <Field label="Época" span={2}>
          <select value={value.era ?? ''} onChange={(e) => set({ era: e.target.value || null })} className={inputClass}>
            <option value="">Sin definir</option>
            <option value="retro">Retro</option>
            <option value="moderna">Moderna</option>
          </select>
        </Field>
        <Field label="Año" span={2}>{input('year', { type: 'number', className: 'font-mono' })}</Field>

        <Field label="Editorial">{input('editorial', { type: 'text' })}</Field>
        <Field label="Estado">{input('condition', { type: 'text', placeholder: 'Sellado, Set completo a pegar…' })}</Field>
      </div>

      <fieldset>
        <legend className={`font-bold ${compact ? 'mb-0.5 text-xs' : 'mb-1 text-sm'}`}>Etiquetas</legend>
        <div className={`flex flex-wrap ${compact ? 'gap-1.5' : 'gap-2'}`}>
          {Object.entries(TAG_LABELS).map(([tag, label]) => {
            const on = tags.includes(tag)
            return (
              <label key={tag} className={`flex cursor-pointer items-center rounded-brand font-bold ${compact ? 'min-h-[32px] px-2 text-xs' : 'min-h-[40px] px-2.5 text-sm'} ${on ? 'bg-navy text-card' : 'bg-card'}`} style={{ border: 'var(--border-hard)' }}>
                <input type="checkbox" checked={on} onChange={() => set({ tags: on ? tags.filter((t) => t !== tag) : [...tags, tag] })} className="sr-only" />
                {label}
              </label>
            )
          })}
        </div>
      </fieldset>

      <Field label="Incluye (extras)" wide>
        <textarea value={value.extras ?? ''} onChange={(e) => set({ extras: e.target.value })} rows={2} className={`${inputClass} py-2`} />
      </Field>

      <fieldset className={compact ? 'space-y-1.5' : 'space-y-2'}>
        <legend className={`font-bold ${compact ? 'text-xs' : 'text-sm'}`}>Versiones con precio propio</legend>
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
      </fieldset>

      <div className={`grid sm:grid-cols-6 ${compact ? 'gap-2.5' : 'gap-3'}`}>
        <label className={`flex items-center gap-3 font-bold sm:col-span-3 ${compact ? 'min-h-[36px] text-sm' : 'min-h-[44px]'}`}>
          <input type="checkbox" checked={!!value.is_preorder} onChange={(e) => set({ is_preorder: e.target.checked })} className="h-5 w-5 accent-[var(--color-primary-dark)]" />
          Preventa
        </label>
        {value.is_preorder && <Field label="Llega (fecha estimada)">{input('preorder_eta', { type: 'text', placeholder: 'Diciembre 2026' })}</Field>}
      </div>

      <ComplementarySelector
        productId={value.id}
        value={value.complementary_product_ids ?? []}
        onChange={(ids) => set({ complementary_product_ids: ids })}
        compact={compact}
      />

      <EnglishFields value={value} set={set} />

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
