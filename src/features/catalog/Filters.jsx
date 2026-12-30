import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { DEFAULT_PANEL, clearOption, matchChild, matchOption, selectionOf, toggleChild, toggleOption } from '../../shared/filterPanel.js'
import { isSearching, sortOptions } from '../../shared/search.js'
import { categoryLabel, tagLabel } from '../../shared/labels.js'
import { translator } from '../../shared/i18n/index.js'
import { fromDisplayAmount, toDisplayAmount, toUsd } from '../../shared/currency.js'
import { useLocale } from '../../lib/locale.jsx'
import { useFilterPanel } from '../../lib/filterPanel.js'
import { licenseName, taxonName } from '../../shared/taxonomy.js'
import { customPromoTitle } from '../../shared/promo.js'
import { useSettings } from '../../lib/storeSettings.js'
import { IconClose, IconFilter } from '../layout/icons.jsx'

/** Los límites de precio viven en soles (URL); se muestran en la moneda elegida. */
const filterPrice = (pen, { currency, rate }) => (currency === 'USD' ? `$ ${toUsd(pen, rate)} USD` : `S/ ${pen}`)

/** Nombre visible de una opción del panel. "OFERTAS" lleva el de la campaña si tiene uno propio (se edita en Promos). */
const optionLabel = (group, option, lang, promoLabel) =>
  (group.source === 'purchase' && option.slug === 'ofertas' && promoLabel ? promoLabel : taxonName(option, lang))

/** Una opción de un enlace antiguo que el panel no trae: el mejor nombre disponible. */
function unknownLabel(t, group, slug, lang) {
  if (group.source === 'category') return categoryLabel(t, slug, [], lang)
  if (group.source === 'license') return licenseName(t, slug, [], lang)
  if (group.source === 'tags') return tagLabel(t, slug)
  return slug
}

/**
 * Chips de filtros activos (cada uno se quita con un toque).
 * @param {{ lang?, currency?, rate? }} [locale]  idioma y moneda de las etiquetas (por defecto español y soles)
 * @param {object[]} [panel]  grupos del panel (useFilterPanel), con las categorías
 * @param {string} [promoLabel]  nombre propio de la campaña ("Ofertas de Navidad"), si lo tiene
 */
export function activeChips(filters, { lang = 'es', currency = 'PEN', rate } = {}, panel = DEFAULT_PANEL, promoLabel) {
  const t = translator(lang)
  const price = (pen) => filterPrice(pen, { currency, rate })
  const chips = []
  if (filters.q) chips.push({ key: 'q', label: `“${filters.q}”`, clear: (f) => ({ ...f, q: undefined }) })
  for (const group of panel) {
    const { tops, subs } = selectionOf(group, filters)
    for (const slug of tops) {
      const option = group.options.find((o) => o.slug === slug)
      const label = option ? optionLabel(group, option, lang, promoLabel) : unknownLabel(t, group, slug, lang)
      chips.push({ key: `${group.slug}-${slug}`, label, clear: (f) => clearOption(f, group, slug) })
    }
    for (const slug of subs) {
      const child = group.options.flatMap((o) => o.children ?? []).find((c) => c.slug === slug)
      chips.push({ key: `${group.slug}-sub-${slug}`, label: child ? taxonName(child, lang) : slug, clear: (f) => clearOption(f, group, slug, true) })
    }
  }
  if (filters.year != null) {
    chips.push({ key: 'year', label: t('filters.yearChip', { year: filters.year }), clear: (f) => ({ ...f, year: undefined }) })
  }
  if (filters.type) chips.push({ key: 'type', label: t(`type.${filters.type}`), clear: (f) => ({ ...f, type: undefined }) })
  if (filters.most) chips.push({ key: 'most', label: t('filters.mostRequested'), clear: (f) => ({ ...f, most: undefined }) })
  if (filters.min != null) chips.push({ key: 'min', label: t('filters.minChip', { price: price(filters.min) }), clear: (f) => ({ ...f, min: undefined }) })
  if (filters.max != null) chips.push({ key: 'max', label: t('filters.maxChip', { price: price(filters.max) }), clear: (f) => ({ ...f, max: undefined }) })
  return chips
}

function Check({ checked, onChange, children, count, className = '' }) {
  return (
    <label className={`flex min-h-[44px] cursor-pointer items-center gap-3 text-[15px] ${className}`}>
      <input type="checkbox" checked={checked} onChange={onChange} className="h-5 w-5 accent-[var(--color-primary-dark)]" />
      <span className="flex-1">{children}</span>
      {count != null && <span data-testid="filter-count" className="font-mono text-[13px] font-bold tabular-nums text-navy">{count}</span>}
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

/** Una opción con sus subopciones anidadas (como VARIADOS). */
function OptionItem({ group, option, filters, onChange, products, promo, label }) {
  const { t, lang } = useLocale()
  const { tops, subs } = selectionOf(group, filters)
  const children = (option.children ?? []).filter((c) => c.in_panel)
  const count = (test) => products.filter(test).length
  return (
    <div>
      <Check
        checked={tops.includes(option.slug)}
        onChange={() => onChange(toggleOption(filters, group, option))}
        count={count((p) => matchOption(group.source, option, p, promo))}
      >
        {label}
      </Check>
      {children.length > 0 && (
        <ul className="mb-1 ml-2.5 pl-4" style={{ borderLeft: 'var(--border-hard)' }} aria-label={t(group.source === 'category' ? 'filters.subcategoriesOf' : 'filters.subfiltersOf', { name: label })} data-testid={`subcats-${option.slug}`}>
          {children.map((c) => (
            <li key={c.slug}>
              <Check
                className="text-[14px]"
                checked={subs.includes(c.slug)}
                onChange={() => onChange(toggleChild(filters, group, option, c))}
                count={count((p) => matchChild(group.source, option, c, p, promo))}
              >
                {taxonName(c, lang)}
              </Check>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Campos de filtro (iguales en la columna de escritorio y en el panel móvil): los grupos visibles, en el orden de /admin. */
export function FilterFields({ filters, onChange, products }) {
  const panel = useFilterPanel()
  const settings = useSettings()
  const { currency, lang, t } = useLocale()
  const set = (patch) => onChange({ ...filters, ...patch })
  const listed = products.filter((p) => p.status === 'published')
  const promoLabel = customPromoTitle(settings, lang)

  /** Categorías y estados sin productos no se ofrecen; con la campaña apagada, tampoco "OFERTAS". */
  const shown = (group, option) => {
    if (!option.in_panel) return false
    if (group.source === 'purchase' && option.slug === 'ofertas') return !!settings.promo_section_enabled
    return !['category', 'tags'].includes(group.source) || listed.some((p) => matchOption(group.source, option, p, settings))
  }

  return (
    <div>
      {panel.filter((g) => g.in_panel).map((group) => {
        const options = group.options.filter((o) => shown(group, o))
        const priceBox = group.source === 'price' && group.is_system
        if (!options.length && !priceBox) return null
        const name = taxonName(group, lang)
        return (
          <Group key={group.slug} title={priceBox ? `${name} (${currency === 'USD' ? 'USD' : 'S/'})` : name}>
            {options.map((option) => (
              <OptionItem
                key={option.slug}
                group={group}
                option={option}
                filters={filters}
                onChange={onChange}
                products={listed}
                promo={settings}
                label={optionLabel(group, option, lang, promoLabel)}
              />
            ))}
            {priceBox && (
              <div className="flex gap-3">
                <PriceInput label={t('filters.minLabel')} value={filters.min} onCommit={(min) => set({ min })} />
                <PriceInput label={t('filters.maxLabel')} value={filters.max} onCommit={(max) => set({ max })} />
              </div>
            )}
          </Group>
        )
      })}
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
  const chips = activeChips(filters, options, useFilterPanel(), customPromoTitle(useSettings(), options.lang))
  const sortId = useId()
  const sorts = sortOptions(filters)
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
        {/* En celular ocupa su propia fila completa: la opción más larga se lee entera */}
        <div className="flex w-full items-center gap-2 sm:w-auto" data-testid="catalog-sort">
          <label htmlFor={sortId} className="shrink-0 whitespace-nowrap text-sm font-bold">{t('filters.sort')}</label>
          <select
            id={sortId}
            value={filters.sort ?? sorts[0]}
            onChange={(e) => onChange({ ...filters, sort: e.target.value === sorts[0] ? undefined : e.target.value })}
            className="vv-input min-w-0 flex-1 pr-8 text-sm sm:w-auto sm:flex-none"
          >
            {sorts.map((id) => <option key={id} value={id}>{t(`sort.${id}`)}</option>)}
          </select>
        </div>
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
            onClick={() => onChange({ sort: isSearching(filters) ? undefined : filters.sort, sold: filters.sold })}
            className="min-h-[44px] px-2 text-sm font-bold text-primary-dark underline underline-offset-4"
          >
            {t('filters.clear')}
          </button>
        )}
      </div>
    </div>
  )
}
