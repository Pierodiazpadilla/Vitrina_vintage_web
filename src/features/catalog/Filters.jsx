import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { availableYears, filterProducts } from '../../shared/search.js'
import { categoryLabel, tagLabel } from '../../shared/labels.js'
import { translator } from '../../shared/i18n/index.js'
import { fromDisplayAmount, toDisplayAmount, toUsd } from '../../shared/currency.js'
import { useLocale } from '../../lib/locale.jsx'
import { useCategoryList } from '../../lib/categories.js'
import { licenseName, publicLicenseOptions, taxonName } from '../../shared/taxonomy.js'
import { promoTitle } from '../../shared/promo.js'
import { useSettings } from '../../lib/storeSettings.js'
import { useLicenseFilters } from '../../lib/licenseFilters.js'
import { LICENSE_FILTER_KEYS } from '../../shared/license.js'
import { IconClose, IconFilter } from '../layout/icons.jsx'

const STATE_TAGS = ['sellado', 'completo', 'set-a-pegar', 'tapa-dura', 'tapa-blanda', 'combo', 'sobres']

export const SORT_IDS = ['new', 'price-asc', 'price-desc', 'discount']

/** Los límites de precio viven en soles (URL); se muestran en la moneda elegida. */
const filterPrice = (pen, { currency, rate }) => (currency === 'USD' ? `$ ${toUsd(pen, rate)} USD` : `S/ ${pen}`)

const toggle = (list = [], value) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value])

/**
 * Chips de filtros activos (cada uno se quita con un toque).
 * @param {{ lang?, currency?, rate? }} [locale]  idioma y moneda de las etiquetas (por defecto español y soles)
 * @param {string} [promoLabel]  nombre de la campaña ("Ofertas")
 * @param {object[]} [licenses]  licencias del gestor de filtros
 */
export function activeChips(filters, { lang = 'es', currency = 'PEN', rate } = {}, categories = [], promoLabel, licenses = []) {
  const t = translator(lang)
  const price = (pen) => filterPrice(pen, { currency, rate })
  const chips = []
  if (filters.q) chips.push({ key: 'q', label: `“${filters.q}”`, clear: (f) => ({ ...f, q: undefined }) })
  for (const c of filters.cat ?? []) {
    chips.push({ key: `cat-${c}`, label: categoryLabel(t, c, categories, lang), clear: (f) => ({ ...f, cat: toggle(f.cat, c) }) })
  }
  for (const s of filters.sub ?? []) {
    const sub = categories.flatMap((c) => c.subcategories ?? []).find((x) => x.slug === s)
    chips.push({ key: `sub-${s}`, label: sub ? taxonName(sub, lang) : s, clear: (f) => ({ ...f, sub: toggle(f.sub, s) }) })
  }
  if (filters.orig) {
    chips.push({ key: 'orig', label: licenseName(t, filters.orig, licenses, lang, LICENSE_FILTER_KEYS), clear: (f) => ({ ...f, orig: undefined }) })
  }
  if (filters.era) {
    chips.push({ key: 'era', label: t(filters.era === 'retro' ? 'filters.retro' : 'filters.modern'), clear: (f) => ({ ...f, era: undefined }) })
  }
  if (filters.year != null) {
    chips.push({ key: 'year', label: t('filters.yearChip', { year: filters.year }), clear: (f) => ({ ...f, year: undefined }) })
  }
  for (const tag of filters.tags ?? []) {
    chips.push({ key: `tag-${tag}`, label: tagLabel(t, tag), clear: (f) => ({ ...f, tags: toggle(f.tags, tag) }) })
  }
  if (filters.type) chips.push({ key: 'type', label: t(`type.${filters.type}`), clear: (f) => ({ ...f, type: undefined }) })
  if (filters.most) chips.push({ key: 'most', label: t('filters.mostRequested'), clear: (f) => ({ ...f, most: undefined }) })
  if (filters.preorder) chips.push({ key: 'pre', label: t('filters.preorders'), clear: (f) => ({ ...f, preorder: undefined }) })
  if (filters.discount) chips.push({ key: 'off', label: promoLabel ?? t('nav.ofertas'), clear: (f) => ({ ...f, discount: undefined }) })
  if (filters.min != null) chips.push({ key: 'min', label: t('filters.minChip', { price: price(filters.min) }), clear: (f) => ({ ...f, min: undefined }) })
  if (filters.max != null) chips.push({ key: 'max', label: t('filters.maxChip', { price: price(filters.max) }), clear: (f) => ({ ...f, max: undefined }) })
  return chips
}

function Check({ checked, onChange, children, count, className = '' }) {
  return (
    <label className={`flex min-h-[44px] cursor-pointer items-center gap-3 text-[15px] ${className}`}>
      <input type="checkbox" checked={checked} onChange={onChange} className="h-5 w-5 accent-[var(--color-primary-dark)]" />
      <span className="flex-1">{children}</span>
      {count != null && <span className="font-mono text-xs text-muted">{count}</span>}
    </label>
  )
}

function Radio({ name, checked, onChange, children }) {
  return (
    <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-[15px]">
      <input type="radio" name={name} checked={checked} onChange={onChange} className="h-5 w-5 accent-[var(--color-primary-dark)]" />
      {children}
    </label>
  )
}

function Group({ title, children }) {
  return (
    <fieldset className="py-3" style={{ borderTop: 'var(--border-hard)' }}>
      <legend className="float-left mb-1 w-full font-title text-base font-bold">{title}</legend>
      <div className="clear-both">{children}</div>
    </fieldset>
  )
}

/** `value` y `onCommit` en soles; el campo muestra y acepta la moneda elegida. */
function PriceInput({ label, value, onCommit }) {
  const { currency, rate } = useLocale()
  const shown = value == null ? '' : toDisplayAmount(value, { currency, rate })
  const [draft, setDraft] = useState(shown)
  useEffect(() => setDraft(shown), [shown])
  const commit = () => {
    const n = draft === '' ? undefined : Number(draft)
    if (n === undefined) onCommit(undefined)
    else if (Number.isFinite(n) && n >= 0) onCommit(fromDisplayAmount(n, { currency, rate }))
  }
  return (
    <label className="flex-1 text-sm">
      <span className="mb-1 block text-muted">{label}</span>
      <input
        type="number"
        inputMode="numeric"
        min="0"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && commit()}
        className="vv-input font-mono"
      />
    </label>
  )
}

/** Campos de filtro (iguales en la columna de escritorio y en el panel móvil). */
export function FilterFields({ filters, onChange, products }) {
  const base = products.filter((p) => p.status !== 'sold')
  const count = (f) => filterProducts(base, f).length
  const categories = useCategoryList()
  const cats = categories.map((c) => c.slug).filter((c) => count({ cat: [c] }) > 0)
  const tags = STATE_TAGS.filter((t) => count({ tags: [t] }) > 0)
  const name = useId()
  const years = availableYears(products)
  const { t, currency, lang } = useLocale()
  const settings = useSettings()
  const licenses = useLicenseFilters()
  const set = (patch) => onChange({ ...filters, ...patch })
  const subsOf = Object.fromEntries(categories.map((c) => [c.slug, c.subcategories ?? []]))
  // La categoría entera y sus subcategorías se excluyen: marcar una subcategoría desmarca la categoría y viceversa.
  const toggleCat = (c) => {
    const own = subsOf[c]?.map((s) => s.slug) ?? []
    set({ cat: toggle(filters.cat, c), sub: (filters.sub ?? []).filter((s) => !own.includes(s)) })
  }
  const toggleSub = (c, s) => set({ sub: toggle(filters.sub, s), cat: (filters.cat ?? []).filter((x) => x !== c) })

  return (
    <div>
      {cats.length > 0 && (
        <Group title={t('filters.category')}>
          {cats.map((c) => (
            <div key={c}>
              <Check checked={(filters.cat ?? []).includes(c)} onChange={() => toggleCat(c)} count={count({ cat: [c] })}>
                {categoryLabel(t, c, categories, lang)}
              </Check>
              {subsOf[c]?.length > 0 && (
                <ul className="mb-1 ml-2.5 pl-4" style={{ borderLeft: 'var(--border-hard)' }} aria-label={t('filters.subcategoriesOf', { name: categoryLabel(t, c, categories, lang) })} data-testid={`subcats-${c}`}>
                  {subsOf[c].map((s) => (
                    <li key={s.slug}>
                      <Check className="text-[14px]" checked={(filters.sub ?? []).includes(s.slug)} onChange={() => toggleSub(c, s.slug)} count={count({ sub: [s.slug] })}>
                        {taxonName(s, lang)}
                      </Check>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </Group>
      )}
      <Group title={t('filters.license')}>
        <Radio name={`${name}-orig`} checked={!filters.orig} onChange={() => set({ orig: undefined })}>{t('filters.all')}</Radio>
        {publicLicenseOptions(licenses).map((type) => (
          <Radio key={type} name={`${name}-orig`} checked={filters.orig === type} onChange={() => set({ orig: type })}>{licenseName(t, type, licenses, lang, LICENSE_FILTER_KEYS)}</Radio>
        ))}
      </Group>
      <Group title={t('filters.era')}>
        <Radio name={`${name}-era`} checked={!filters.era} onChange={() => set({ era: undefined })}>{t('filters.allEras')}</Radio>
        <Radio name={`${name}-era`} checked={filters.era === 'retro'} onChange={() => set({ era: 'retro' })}>{t('filters.retro')}</Radio>
        <Radio name={`${name}-era`} checked={filters.era === 'moderna'} onChange={() => set({ era: 'moderna' })}>{t('filters.modern')}</Radio>
      </Group>
      {years.length > 0 && (
        <Group title={t('filters.year')}>
          <label htmlFor={`${name}-year`} className="sr-only">{t('filters.year')}</label>
          <select
            id={`${name}-year`}
            value={filters.year ?? ''}
            onChange={(e) => set({ year: e.target.value ? Number(e.target.value) : undefined })}
            className="vv-input min-h-[44px] font-mono"
          >
            <option value="">{t('filters.allYears')}</option>
            {years.map((y) => <option key={y} value={y}>{y} ({count({ year: y })})</option>)}
          </select>
        </Group>
      )}
      {tags.length > 0 && (
        <Group title={t('filters.state')}>
          {tags.map((tag) => (
            <Check key={tag} checked={(filters.tags ?? []).includes(tag)} onChange={() => set({ tags: toggle(filters.tags, tag) })}>
              {tagLabel(t, tag)}
            </Check>
          ))}
        </Group>
      )}
      <Group title={t('filters.purchase')}>
        <Check checked={!!filters.preorder} onChange={() => set({ preorder: filters.preorder ? undefined : true })}>{t('filters.onlyPreorders')}</Check>
        {settings.promo_section_enabled && (
          <Check checked={!!filters.discount} onChange={() => set({ discount: filters.discount ? undefined : true })}>{promoTitle(settings, lang)}</Check>
        )}
      </Group>
      <Group title={t('filters.price', { symbol: currency === 'USD' ? 'USD' : 'S/' })}>
        <div className="flex gap-3">
          <PriceInput label={t('filters.minLabel')} value={filters.min} onCommit={(min) => set({ min })} />
          <PriceInput label={t('filters.maxLabel')} value={filters.max} onCommit={(max) => set({ max })} />
        </div>
      </Group>
    </div>
  )
}

/** Panel inferior en móvil. En <body>: dentro de <main> (isolate) su z-index no supera al header ni a los botones flotantes. */
export function FilterSheet({ open, onClose, resultCount, ...fieldProps }) {
  const closeRef = useRef(null)
  const { t } = useLocale()
  useEffect(() => {
    if (!open) return
    closeRef.current?.focus()
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])
  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label={t('filters.dialog')}>
      <button type="button" className="absolute inset-0 h-full w-full bg-[var(--color-scrim)]" aria-label={t('filters.close')} tabIndex={-1} onClick={onClose} />
      <div className="vv-sheet absolute inset-x-0 bottom-0 flex max-h-[88vh] flex-col rounded-t-[10px] bg-surface" style={{ borderTop: 'var(--divider)' }}>
        <div className="flex items-center justify-between px-4 py-3">
          <h2 className="font-display text-lg">{t('filters.heading')}</h2>
          <button ref={closeRef} type="button" onClick={onClose} className="vv-btn vv-btn-ghost h-11 w-11 p-0" aria-label={t('filters.close')}>
            <IconClose />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-4">
          <FilterFields {...fieldProps} />
        </div>
        <div className="p-4" style={{ borderTop: 'var(--border-hard)' }}>
          <button type="button" onClick={onClose} className="vv-btn vv-btn-primary w-full">
            {t('filters.seeResults', { n: resultCount })}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

/** Cabecera de la columna de filtros de PC: título y botón para ocultarla. */
export function FilterAsideHeader({ buttonId, asideId, onHide }) {
  const { t } = useLocale()
  return (
    <div className="flex items-center justify-between gap-2 pb-3">
      <h3 className="font-title text-lg font-bold">{t('filters.button')}</h3>
      <button
        id={buttonId}
        type="button"
        onClick={onHide}
        aria-expanded="true"
        aria-controls={asideId}
        aria-label={t('filters.hide')}
        title={t('filters.hide')}
        className="vv-btn vv-btn-ghost gap-1.5 px-3 text-sm"
      >
        <span aria-hidden="true">«</span> {t('filters.hideShort')}
      </button>
    </div>
  )
}

/**
 * Barra superior del catálogo: "Mostrar filtros" (PC, solo con la columna oculta), contador, filtros (móvil),
 * orden y vendidos.
 */
export function FilterToolbar({ filters, onChange, resultCount, onOpenSheet, asideOpen, onShowAside, showButtonId }) {
  const { t, options } = useLocale()
  const chips = activeChips(filters, options, useCategoryList(), promoTitle(useSettings(), options.lang), useLicenseFilters())
  const sortId = useId()
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {!asideOpen && (
          <button
            id={showButtonId}
            type="button"
            onClick={onShowAside}
            aria-expanded="false"
            className="vv-btn vv-btn-ghost mr-2 hidden px-3 text-sm lg:inline-flex"
          >
            <IconFilter /> {t('filters.show')}{chips.length > 0 && <span className="font-mono">({chips.length})</span>}
          </button>
        )}
        <p className="mr-auto font-mono text-sm text-muted" aria-live="polite">
          {t('count.products', { n: resultCount })}
        </p>
        <button type="button" onClick={onOpenSheet} className="vv-btn vv-btn-ghost lg:hidden">
          <IconFilter /> {t('filters.button')}{chips.length > 0 && <span className="font-mono">({chips.length})</span>}
        </button>
        <label htmlFor={sortId} className="sr-only">{t('filters.sort')}</label>
        <select
          id={sortId}
          value={filters.sort ?? 'new'}
          onChange={(e) => onChange({ ...filters, sort: e.target.value === 'new' ? undefined : e.target.value })}
          className="vv-input w-auto pr-8 text-sm"
        >
          {SORT_IDS.map((id) => <option key={id} value={id}>{t(`sort.${id}`)}</option>)}
        </select>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="mr-2 flex min-h-[44px] cursor-pointer items-center gap-2 text-sm font-bold">
          <input
            type="checkbox"
            checked={!!filters.sold}
            onChange={() => onChange({ ...filters, sold: filters.sold ? undefined : true })}
            className="h-5 w-5 accent-[var(--color-primary-dark)]"
          />
          {t('filters.showSold')}
        </label>
        {chips.map((chip) => (
          <button
            key={chip.key}
            type="button"
            onClick={() => onChange(chip.clear(filters))}
            className="inline-flex min-h-[44px] items-center gap-1 rounded-brand bg-navy px-2 text-sm font-bold text-card"
            aria-label={t('filters.remove', { label: chip.label })}
          >
            {chip.label} <IconClose width="14" height="14" />
          </button>
        ))}
        {chips.length > 0 && (
          <button
            type="button"
            onClick={() => onChange({ sort: filters.sort, sold: filters.sold })}
            className="min-h-[44px] px-2 text-sm font-bold text-primary-dark underline underline-offset-4"
          >
            {t('filters.clear')}
          </button>
        )}
      </div>
    </div>
  )
}
