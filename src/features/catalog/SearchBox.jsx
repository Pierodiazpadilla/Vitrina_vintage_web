import { useEffect, useId, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { filtersFromParams, filtersToParams } from '../../shared/search.js'
import { IconSearch } from '../layout/icons.jsx'
import { useLocale } from '../../lib/locale.jsx'

export const SEARCH_DEBOUNCE_MS = 250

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

/**
 * Busca en todo el catálogo. En la portada filtra mientras se escribe (con debounce y sin mover la página);
 * Enter o la lupa llevan al catálogo. Una búsqueda nueva limpia los filtros; afinarla o borrarla los conserva.
 */
export default function SearchBox({ className = '' }) {
  const id = useId()
  const { t } = useLocale()
  const navigate = useNavigate()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const onHome = location.pathname === '/'
  const urlQuery = onHome ? params.get('q') ?? '' : ''
  const [value, setValue] = useState(urlQuery)
  const timer = useRef(null)
  const pushed = useRef(urlQuery) // lo último que escribió este campo en la URL

  // Cambio externo (chip quitado, atrás, el otro buscador): manda la URL. Lo que escribió este campo no se pisa.
  useEffect(() => {
    if (urlQuery === pushed.current) return
    clearTimeout(timer.current)
    pushed.current = urlQuery
    setValue(urlQuery)
  }, [urlQuery])

  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => () => clearTimeout(timer.current), [location.pathname])

  // El temporizador usa siempre la URL del momento en que se cumple.
  const sync = useRef(null)
  sync.current = (raw) => {
    const q = raw.trim()
    if (!onHome || q === urlQuery) return
    const current = filtersFromParams(params)
    const next = q && !urlQuery
      ? { q, sort: current.sort, sold: current.sold }
      : { ...current, q: q || undefined }
    pushed.current = q
    setParams(filtersToParams(next), { replace: true, preventScrollReset: true })
  }

  function onChange(e) {
    const next = e.target.value
    setValue(next)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => sync.current(next), SEARCH_DEBOUNCE_MS)
  }

  function onSubmit(e) {
    e.preventDefault()
    clearTimeout(timer.current)
    const q = value.trim()
    pushed.current = q
    // ya filtrada por lo escrito: se conservan los filtros y solo se baja al catálogo
    const next = onHome && q === urlQuery ? filtersFromParams(params) : q ? { q } : {}
    const search = filtersToParams(next).toString()
    navigate(search ? `/?${search}#catalogo` : '/#catalogo')
  }

  return (
    <form role="search" onSubmit={onSubmit} className={`relative ${className}`}>
      <label htmlFor={id} className="sr-only">{t('search.label')}</label>
      <input
        id={id}
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        value={value}
        onChange={onChange}
        onMouseDown={lockScrollWhileSelecting}
        placeholder={t('search.placeholder')}
        className="vv-input pr-12 shadow-hard-sm"
      />
      <button
        type="submit"
        aria-label={t('search.submit')}
        className="vv-search-btn absolute right-0 top-0 flex h-full w-12 items-center justify-center text-navy"
      >
        <IconSearch />
      </button>
    </form>
  )
}
