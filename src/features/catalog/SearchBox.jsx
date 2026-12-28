import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { filterProducts, filtersFromParams, filtersToParams } from '../../shared/search.js'
import { categoryLabel } from '../../shared/labels.js'
import { useCategoryList } from '../../lib/categories.js'
import { useCatalog } from '../../lib/catalogContext.jsx'
import { productPath, useQuickViewLink } from '../../lib/quickView.js'
import { IconClose, IconSearch } from '../layout/icons.jsx'
import { useLocale } from '../../lib/locale.jsx'
import ProductImage from './ProductImage.jsx'
import { displayPrice } from './productActions.js'

/** Desde cuántos caracteres se muestran los resultados previos. */
export const SUGGEST_MIN_CHARS = 2
/** Cuántos resultados previos se listan (el contador muestra el total). */
export const SUGGEST_LIMIT = 20

/**
 * Mientras se selecciona texto con el mouse, la página no se puede desplazar: si el cursor sale de la ventana,
 * Chrome arrastraba toda la página. `scrollbar-gutter: stable` evita el salto de ancho.
 */
function lockScrollWhileSelecting(e) {
  if (e.button !== 0) return
  const { style } = document.body
  const prev = style.overflow
  const release = () => {
    style.overflow = prev
    for (const type of ['mouseup', 'blur', 'dragend']) window.removeEventListener(type, release)
    window.removeEventListener('mousemove', check)
  }
  // botón soltado fuera de la ventana: no llega mouseup, pero el siguiente movimiento viene sin botones
  const check = (ev) => ev.buttons === 0 && release()
  style.overflow = 'hidden'
  for (const type of ['mouseup', 'blur', 'dragend']) window.addEventListener(type, release)
  window.addEventListener('mousemove', check)
}

/** Coincidencias en vivo (mismo orden que el catálogo: código exacto primero; sin vendidos). */
export function searchSuggestions(products, query) {
  const q = String(query ?? '').trim()
  if (q.length < SUGGEST_MIN_CHARS) return null
  return filterProducts(products, { q })
}

function Suggestion({ product, onPick }) {
  const { t, lang, text, money } = useLocale()
  const categories = useCategoryList()
  const quickLink = useQuickViewLink()
  const title = text(product, 'title')
  const excerpt = [product.category ? categoryLabel(t, product.category, categories, lang) : null, text(product, 'extras') || product.editorial]
    .filter(Boolean)
    .join(' · ')
  const price = displayPrice(product)
  const { onClick } = quickLink(product.code)
  return (
    <li>
      <Link
        to={productPath(product.code)}
        onClick={(e) => {
          onClick?.(e)
          onPick()
        }}
        className="flex min-h-[64px] items-center gap-3 px-3 py-2 text-navy hover:bg-[var(--color-primary-tint)] focus-visible:bg-[var(--color-primary-tint)]"
        data-testid={`suggestion-${product.code}`}
      >
        <ProductImage
          image={product.images?.[0]}
          alt=""
          sizes="48px"
          className="h-12 w-12 shrink-0 rounded-brand object-cover"
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-title text-sm font-bold">{title}</span>
          {excerpt && <span className="block truncate text-xs text-muted">{excerpt}</span>}
        </span>
        <span className="notranslate shrink-0 font-mono text-sm font-bold" translate="no">
          {price.onRequest ? t('product.priceOnRequest') : price.final != null ? money(price.final) : null}
        </span>
      </Link>
    </li>
  )
}

/**
 * Busca en todo el catálogo. Mientras se escribe (desde 2 letras) despliega los resultados previos;
 * tocar uno abre su ficha. Enter o la lupa ejecutan la búsqueda completa en la portada (vista de resultados).
 * Una búsqueda nueva limpia los filtros; repetir la misma los conserva.
 */
export default function SearchBox({ className = '' }) {
  const id = useId()
  const listId = `${id}-suggestions`
  const { t } = useLocale()
  const { products } = useCatalog()
  const navigate = useNavigate()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const onHome = location.pathname === '/'
  const urlQuery = onHome ? params.get('q') ?? '' : ''
  const [value, setValue] = useState(urlQuery)
  const [open, setOpen] = useState(false)
  const formRef = useRef(null)
  const inputRef = useRef(null)

  // Cambio externo (chip quitado, atrás, "volver a la portada", el otro buscador): manda la URL.
  useEffect(() => {
    setValue(urlQuery)
    setOpen(false)
  }, [urlQuery])

  // Al cambiar de página (o abrir una ficha) el panel se cierra.
  useEffect(() => setOpen(false), [location.pathname])

  // Tocar fuera del buscador lo cierra.
  useEffect(() => {
    if (!open) return
    const onDown = (e) => {
      if (!formRef.current?.contains(e.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('mousedown', onDown)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('mousedown', onDown)
    }
  }, [open])

  const results = useMemo(() => searchSuggestions(products, value), [products, value])
  const showPanel = open && results != null

  function onChange(e) {
    setValue(e.target.value)
    setOpen(true)
  }

  function onSubmit(e) {
    e.preventDefault()
    setOpen(false)
    const q = value.trim()
    if (!q) {
      clear()
      return
    }
    // repetir la misma búsqueda conserva los filtros; una nueva los limpia
    const next = onHome && q === urlQuery ? filtersFromParams(params) : { q }
    navigate(`/?${filtersToParams(next).toString()}`)
    window.scrollTo?.(0, 0)
    inputRef.current?.blur()
  }

  /** La × del campo: vacía el texto y, si había una búsqueda activa, la quita (los demás filtros quedan). */
  function clear() {
    setValue('')
    setOpen(false)
    if (onHome && urlQuery) {
      const rest = { ...filtersFromParams(params), q: undefined }
      setParams(filtersToParams(rest), { preventScrollReset: true })
    }
    inputRef.current?.focus()
  }

  function onKeyDown(e) {
    if (e.key === 'Escape' && open) {
      e.preventDefault()
      setOpen(false)
    } else if (e.key === 'ArrowDown' && showPanel) {
      e.preventDefault()
      document.getElementById(listId)?.querySelector('a')?.focus()
    }
  }

  function onListKeyDown(e) {
    const links = [...e.currentTarget.querySelectorAll('a')]
    const i = links.indexOf(document.activeElement)
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      links[Math.min(i + 1, links.length - 1)]?.focus()
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (i <= 0) inputRef.current?.focus()
      else links[i - 1]?.focus()
    } else if (e.key === 'Escape') {
      setOpen(false)
      inputRef.current?.focus()
    }
  }

  return (
    <form ref={formRef} role="search" onSubmit={onSubmit} className={`relative ${className}`}>
      <label htmlFor={id} className="sr-only">{t('search.label')}</label>
      <input
        ref={inputRef}
        id={id}
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        value={value}
        onChange={onChange}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        onMouseDown={lockScrollWhileSelecting}
        placeholder={t('search.placeholder')}
        aria-controls={showPanel ? listId : undefined}
        className={`vv-input vv-search-input shadow-hard-sm placeholder:text-[14px] min-[400px]:placeholder:text-[length:inherit] ${value ? 'pr-[5.5rem]' : 'pr-12'}`}
      />
      {value && (
        <button
          type="button"
          onClick={clear}
          aria-label={t('search.clear')}
          className="absolute right-12 top-0 flex h-full w-10 items-center justify-center text-navy"
        >
          <IconClose width="16" height="16" />
        </button>
      )}
      <button
        type="submit"
        aria-label={t('search.submit')}
        className="vv-search-btn absolute right-0 top-0 flex h-full w-12 items-center justify-center text-navy"
      >
        <IconSearch />
      </button>

      {showPanel && (
        <div
          className="absolute left-0 top-full z-50 mt-2 w-[calc(100vw-2rem)] md:right-0 md:w-auto md:min-w-[340px] overflow-hidden rounded-brand bg-card text-navy"
          style={{ border: 'var(--border-hard)', boxShadow: 'var(--shadow-hard)' }}
          data-testid="search-suggestions"
        >
          <p className="flex items-center justify-between px-3 py-2 font-mono text-xs font-bold" style={{ borderBottom: 'var(--border-hard)' }} aria-live="polite">
            <span>{t('search.results', { n: results.length })}</span>
            <span className="sr-only">{t('search.suggestions')}</span>
          </p>
          {results.length ? (
            <>
              <ul id={listId} aria-label={t('search.suggestions')} className="max-h-[min(60vh,420px)] divide-y divide-[var(--color-navy-tint)] overflow-y-auto overscroll-contain" onKeyDown={onListKeyDown}>
                {results.slice(0, SUGGEST_LIMIT).map((p) => (
                  <Suggestion key={p.id ?? p.code} product={p} onPick={() => setOpen(false)} />
                ))}
              </ul>
              <button type="submit" className="vv-btn vv-btn-primary w-full rounded-none" style={{ borderTop: 'var(--border-hard)' }}>
                {t('search.seeAll', { n: results.length })}
              </button>
            </>
          ) : (
            <p className="px-3 py-4 text-sm text-muted">{t('search.noResults')}</p>
          )}
        </div>
      )}
    </form>
  )
}
