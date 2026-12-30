// Etiquetas bajo el precio: la automática (mostrar/ocultar y color) y las propias (cuantas se quieran),
// con vista previa al ancho de una tarjeta en celular.
import { useId, useState } from 'react'
import { PriceBadges, Tag } from '../catalog/Badges.jsx'
import { ACTIVE_BADGE_VARIANTS, BADGE_LABEL_MAX, DEFAULT_BADGE_VARIANT, autoBadge, badgeSettings, badgeVariant, priceBadges } from '../../shared/priceBadge.js'
import { useLocale } from '../../lib/locale.jsx'

/**
 * Los 3 colores vigentes (radios: se recorren con las flechas). Si la etiqueta tiene uno que ya no se ofrece, no se
 * cambia sola: se avisa cuál es y se conserva hasta elegir otro. `byDefault`: nadie lo eligió, es el de la automática.
 */
function VariantPicker({ value, onChange, label, byDefault = false }) {
  const { t } = useLocale()
  const name = useId()
  const retired = !ACTIVE_BADGE_VARIANTS.includes(value)
  return (
    <div className="min-w-0">
      <div role="radiogroup" aria-label={label} className="flex flex-wrap">
        {ACTIVE_BADGE_VARIANTS.map((v) => (
          <label key={v} title={t(`admin.badge.variant.${v}`)} className="relative flex h-11 w-11 cursor-pointer items-center justify-center">
            <input type="radio" name={name} checked={value === v} onChange={() => onChange(v)} aria-label={t(`admin.badge.variant.${v}`)} className="peer sr-only" />
            <span className="rounded-brand p-[3px] peer-checked:bg-[var(--color-primary)] peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-navy">
              <Tag variant={v} aria-hidden="true">Aa</Tag>
            </span>
          </label>
        ))}
      </div>
      {retired && (
        <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted" data-testid="retired-color">
          <Tag variant={value} aria-hidden="true">Aa</Tag>
          <span className="min-w-0 flex-1 basis-40">
            {t(byDefault ? 'admin.badge.defaultColor' : 'admin.badge.retiredColor', { color: t(`admin.badge.variant.${value}`) })}
          </span>
        </p>
      )}
    </div>
  )
}

function BadgeRow({ badge, n, first, last, inputClass, onChange, onMove, onRemove }) {
  const { t } = useLocale()
  const [english, setEnglish] = useState(() => !!String(badge.text_en ?? '').trim())
  const icon = 'vv-btn vv-btn-ghost w-11 shrink-0 px-0'
  return (
    <li className="space-y-1.5 rounded-brand bg-surface p-2" style={{ border: 'var(--border-hard)' }} data-testid="badge-edit">
      <div className="flex flex-wrap gap-2">
        <input
          type="text"
          aria-label={t('admin.badge.text', { n })}
          value={badge.text_es ?? ''}
          maxLength={BADGE_LABEL_MAX}
          placeholder={t('admin.badge.placeholder')}
          onChange={(e) => onChange({ text_es: e.target.value })}
          className={`${inputClass} min-w-[140px] flex-1 basis-0`}
        />
        <div className="flex gap-1.5">
          <button type="button" disabled={first} onClick={() => onMove(-1)} aria-label={t('admin.badge.up', { n })} className={icon}>↑</button>
          <button type="button" disabled={last} onClick={() => onMove(1)} aria-label={t('admin.badge.down', { n })} className={icon}>↓</button>
          <button type="button" onClick={onRemove} aria-label={t('admin.badge.remove', { n })} className={icon}>×</button>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <VariantPicker value={badgeVariant(badge.variant)} onChange={(variant) => onChange({ variant })} label={t('admin.badge.color', { n })} />
        <button type="button" aria-expanded={english} onClick={() => setEnglish((v) => !v)} className="min-h-[44px] text-xs font-bold text-primary-dark underline">
          {t('admin.badge.english')} {english ? '−' : '+'}
        </button>
      </div>
      {english && (
        <input
          type="text"
          aria-label={t('admin.badge.textEn', { n })}
          value={badge.text_en ?? ''}
          maxLength={BADGE_LABEL_MAX}
          placeholder={t('admin.badge.placeholderEn')}
          onChange={(e) => onChange({ text_en: e.target.value })}
          className={inputClass}
        />
      )}
    </li>
  )
}

let nextKey = 0

/** Móntalo con key={producto.id}: las claves de las filas son de un solo producto. */
export default function BadgeBuilder({ value, set, inputClass }) {
  const { t } = useLocale()
  const { badges, showAuto, autoVariant, forcePreorder } = badgeSettings(value)
  // Clave estable por fila: al subir o bajar, el foco y el "Inglés" abierto siguen a su etiqueta.
  const [keys, setKeys] = useState(() => badges.map(() => ++nextKey))
  const preview = { ...value, status: 'published' }
  const automatic = autoBadge({ ...preview, show_auto_badge: true })

  // Al editar, una fila vieja (badge_mode / badge_label) queda escrita en las columnas nuevas.
  const save = (patch) => set({
    custom_badges: badges,
    show_auto_badge: showAuto,
    badge_mode: forcePreorder && patch.show_auto_badge !== false ? 'preorder' : 'auto',
    badge_label: '',
    badge_label_en: '',
    ...patch,
  })
  const update = (list, nextKeys) => {
    setKeys(nextKeys)
    save({ custom_badges: list })
  }
  const move = (i, dir) => {
    const swap = (list) => {
      const copy = [...list]
      ;[copy[i], copy[i + dir]] = [copy[i + dir], copy[i]]
      return copy
    }
    update(swap(badges), swap(keys))
  }

  return (
    <section aria-label={t('admin.badge.label')} className="space-y-3 rounded-brand bg-card p-3" style={{ border: 'var(--border-hard)' }} data-testid="badge-picker">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h3 className="text-sm font-bold">{t('admin.badge.label')}</h3>
          <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-sm">
            <input
              type="checkbox"
              role="switch"
              aria-checked={showAuto}
              checked={showAuto}
              onChange={(e) => save({ show_auto_badge: e.target.checked })}
              className="h-5 w-5 shrink-0 accent-[var(--color-primary-dark)]"
            />
            {t('admin.badge.showAuto')}
          </label>
          {showAuto && (automatic
            ? <VariantPicker value={automatic.variant} byDefault={!autoVariant} onChange={(v) => save({ auto_badge_variant: v })} label={t('admin.badge.autoColor')} />
            : <p className="text-xs text-muted">{t('admin.badge.autoNone')}</p>)}
        </div>
        <div data-testid="badge-preview">
          <span className="mb-1 block text-xs text-muted">{t('admin.badge.preview')}</span>
          {/* mismo ancho útil que una tarjeta a 360 px */}
          <div className="w-[134px]">
            {priceBadges(preview).length ? <PriceBadges product={preview} /> : <span className="text-xs text-muted">{t('admin.badge.empty')}</span>}
          </div>
        </div>
      </div>

      {(value.is_preorder || forcePreorder) && (
        <label className="block max-w-xs">
          <span className="mb-1 block text-sm font-bold">{t('admin.badge.eta')}</span>
          <input type="text" value={value.preorder_eta ?? ''} placeholder="15 ene" onChange={(e) => set({ preorder_eta: e.target.value })} className={inputClass} />
          <span className="mt-1 block text-xs text-muted">{t('admin.badge.etaHint')}</span>
        </label>
      )}

      {badges.length > 0 && (
        <ol className="space-y-2">
          {badges.map((b, i) => (
            <BadgeRow
              key={keys[i] ?? `i${i}`}
              badge={b}
              n={i + 1}
              first={i === 0}
              last={i === badges.length - 1}
              inputClass={inputClass}
              onChange={(patch) => save({ custom_badges: badges.map((x, j) => (j === i ? { ...x, ...patch } : x)) })}
              onMove={(dir) => move(i, dir)}
              onRemove={() => update(badges.filter((_, j) => j !== i), keys.filter((_, j) => j !== i))}
            />
          ))}
        </ol>
      )}
      <button
        type="button"
        onClick={() => update([...badges, { text_es: '', text_en: '', variant: DEFAULT_BADGE_VARIANT }], [...keys, ++nextKey])}
        className="vv-btn vv-btn-ghost text-sm"
      >
        {t('admin.badge.add')}
      </button>
    </section>
  )
}
