// Selector de productos complementarios (micas, protectores…) para el formulario del panel.
// Busca por título o código entre todos los productos (sin el actual); cada elegido queda como chip con ×.
// La tienda solo los muestra si están publicados y con stock: los demás se marcan como "no visible".
import { useEffect, useId, useMemo, useState } from 'react'
import { searchProducts } from '../../shared/search.js'
import { useLocale } from '../../lib/locale.jsx'
import { useAdminApi } from './adminApi.js'

const MAX_RESULTS = 8

// Un listado por sesión del panel (por instancia de la API): no se vuelve a pedir en cada borrador.
const indexCache = new WeakMap()
function loadIndex(api) {
  if (!indexCache.has(api)) {
    const promise = Promise.resolve(api.listAll?.() ?? []).catch((e) => {
      indexCache.delete(api)
      throw e
    })
    indexCache.set(api, promise)
  }
  return indexCache.get(api)
}

function useProductIndex() {
  const api = useAdminApi()
  const [rows, setRows] = useState([])
  const [error, setError] = useState(null)
  useEffect(() => {
    let alive = true
    loadIndex(api).then((list) => alive && setRows(list ?? []), (e) => alive && setError(e.message))
    return () => { alive = false }
  }, [api])
  return { rows, error }
}

const visibleInStore = (p) => p.status === 'published' && Number(p.stock) > 0

/**
 * @param {{ productId?: string, value: string[], onChange: (ids: string[]) => void, compact?: boolean }} props
 */
export default function ComplementarySelector({ productId, value = [], onChange, compact = false }) {
  const { t } = useLocale()
  const id = useId()
  const { rows, error } = useProductIndex()
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const [open, setOpen] = useState(() => !compact || value.length > 0)
  const ids = value ?? []
  const byId = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows])

  const results = useMemo(() => {
    if (!q.trim()) return []
    const taken = new Set([productId, ...ids])
    return searchProducts(rows, q).filter((r) => !taken.has(r.id)).slice(0, MAX_RESULTS)
  }, [rows, q, productId, ids])

  useEffect(() => setActive(0), [q])

  const pick = (row) => {
    if (!row || row.id === productId || ids.includes(row.id)) return
    onChange([...ids, row.id])
    setQ('')
  }
  const remove = (rid) => onChange(ids.filter((x) => x !== rid))

  const onKeyDown = (e) => {
    // Enter elige el resultado; no debe llegar al atajo "aprobar" de la revisión rápida.
    if (e.key === 'Enter') {
      e.preventDefault()
      e.stopPropagation()
      pick(results[active])
    } else if (e.key === 'ArrowDown' && results.length) {
      e.preventDefault()
      setActive((i) => (i + 1) % results.length)
    } else if (e.key === 'ArrowUp' && results.length) {
      e.preventDefault()
      setActive((i) => (i - 1 + results.length) % results.length)
    } else if (e.key === 'Escape' && q) {
      e.stopPropagation()
      setQ('')
    }
  }

  const listId = `${id}-results`
  const showList = q.trim().length > 0

  return (
    <details
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
      className="rounded-brand bg-card"
      style={{ border: 'var(--border-hard)' }}
      data-testid="complements-editor"
    >
      <summary className={`flex cursor-pointer list-none items-center justify-between gap-2 px-3 text-sm font-bold ${compact ? 'min-h-[38px]' : 'min-h-[44px]'}`}>
        <span>
          {t('admin.complements.title')}
          {ids.length > 0 && <span className="ml-1 font-mono text-muted">({ids.length})</span>}
        </span>
        <span aria-hidden="true" className="font-mono text-lg">{open ? '−' : '+'}</span>
      </summary>
      <div className="space-y-2 px-3 pb-3">
        <div className="relative">
          <input
            id={`${id}-q`}
            type="search"
            role="combobox"
            aria-expanded={showList}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={showList && results[active] ? `${listId}-${active}` : undefined}
            aria-label={t('admin.complements.searchLabel')}
            placeholder={t('admin.complements.search')}
            autoComplete="off"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onKeyDown}
            className={`vv-input ${compact ? 'vv-input-compact' : ''}`}
          />
          {showList && (
            <ul
              id={listId}
              role="listbox"
              aria-label={t('admin.complements.title')}
              className="absolute inset-x-0 top-full z-30 mt-1 max-h-72 overflow-y-auto rounded-brand bg-card p-1"
              style={{ border: 'var(--border-hard)', boxShadow: 'var(--shadow-hard)' }}
            >
              {results.length ? results.map((r, i) => (
                <li
                  key={r.id}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(r)}
                  onMouseEnter={() => setActive(i)}
                  className={`flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[3px] px-2 text-sm ${i === active ? 'bg-[var(--color-primary-tint)]' : ''}`}
                >
                  <Thumb row={r} />
                  <span className="font-mono text-xs font-bold">{r.code}</span>
                  <span className="min-w-0 flex-1 truncate">{r.title}</span>
                  {!visibleInStore(r) && <span className="shrink-0 text-xs text-muted">{t('admin.complements.notVisible')}</span>}
                </li>
              )) : (
                <li className="px-2 py-2 text-sm text-muted">{error ?? t('admin.complements.noResults')}</li>
              )}
            </ul>
          )}
        </div>

        {ids.length > 0 ? (
          <ul className="flex flex-wrap gap-1.5" aria-label={t('admin.complements.chosen')}>
            {ids.map((rid) => {
              const row = byId.get(rid)
              const code = row?.code ?? rid.slice(0, 8)
              return (
                <li key={rid} className="flex max-w-full items-center gap-1.5 rounded-brand bg-surface py-0.5 pl-1 pr-0.5 text-xs" style={{ border: 'var(--border-hard)' }}>
                  <Thumb row={row} small />
                  <span className="font-mono font-bold">{code}</span>
                  {row?.title && <span className="max-w-[10rem] truncate">{row.title}</span>}
                  {row && !visibleInStore(row) && <span className="text-muted">· {t('admin.complements.notVisible')}</span>}
                  <button
                    type="button"
                    onClick={() => remove(rid)}
                    aria-label={t('admin.complements.remove', { code })}
                    className="flex h-7 w-7 items-center justify-center rounded-[3px] font-bold hover:bg-[var(--color-navy-tint)]"
                  >
                    ×
                  </button>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="text-xs text-muted">{t('admin.complements.empty')}</p>
        )}
      </div>
    </details>
  )
}

function Thumb({ row, small = false }) {
  const size = small ? 'h-6 w-6' : 'h-8 w-8'
  const src = row?.images?.[0]?.thumb
  return src
    ? <img src={src} alt="" className={`${size} shrink-0 rounded-[3px] bg-surface object-cover`} />
    : <span aria-hidden="true" className={`${size} shrink-0 rounded-[3px] bg-[var(--color-navy-tint)]`} />
}
