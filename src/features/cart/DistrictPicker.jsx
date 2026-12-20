// Distrito con búsqueda (combobox accesible). La lista se abre en el flujo de la página, no flotando:
// así no la recorta el cajón del carrito ni la tapa el teclado del celular.
import { useEffect, useId, useRef, useState } from 'react'
import { useLocale } from '../../lib/locale.jsx'
import { districtsFor, findDistrict, searchDistricts } from '../../shared/limaCallao.js'

export default function DistrictPicker({ province, value, onChange }) {
  const id = useId()
  const { t } = useLocale()
  const listRef = useRef(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState(null) // null = no está escribiendo: se ve el distrito elegido
  const [active, setActive] = useState(-1)
  const selected = findDistrict(province, value) ?? ''
  const options = open ? searchDistricts(province, query) : []

  // otra provincia = otra lista
  useEffect(() => {
    setOpen(false)
    setQuery(null)
  }, [province])

  useEffect(() => {
    if (open && active >= 0) listRef.current?.children[active]?.scrollIntoView?.({ block: 'nearest' })
  }, [open, active])

  function show() {
    if (open) return
    setOpen(true)
    setActive(districtsFor(province).indexOf(selected))
  }
  function close() {
    setOpen(false)
    setQuery(null)
  }
  function pick(district) {
    onChange(district)
    close()
  }
  function onBlur() {
    // escrito completo (o vaciado) sin tocar la lista también vale; un texto a medias no cambia lo elegido
    if (query !== null) {
      const typed = findDistrict(province, query)
      if (typed || !query.trim()) onChange(typed ?? '')
    }
    close()
  }
  function onKeyDown(e) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!open) return show()
      if (options.length) setActive((i) => (e.key === 'ArrowDown' ? (i + 1) % options.length : (i <= 0 ? options.length : i) - 1))
    } else if (e.key === 'Enter' && open) {
      e.preventDefault()
      if (options[active]) pick(options[active])
    } else if (e.key === 'Escape' && open) {
      e.stopPropagation() // cierra la lista, no el carrito
      close()
    }
  }

  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-bold">{t('checkout.district')}</label>
      <input
        id={id}
        type="text"
        role="combobox"
        name="city"
        className="vv-input disabled:opacity-60"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        disabled={!province}
        placeholder={t(province ? 'checkout.districtSearch' : 'checkout.districtFirst')}
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={open && options[active] ? `${id}-${active}` : undefined}
        value={query ?? selected}
        onFocus={(e) => { e.target.select(); show() }}
        onClick={show}
        onBlur={onBlur}
        onKeyDown={onKeyDown}
        onChange={(e) => {
          setQuery(e.target.value)
          setOpen(true)
          setActive(e.target.value.trim() ? 0 : -1)
        }}
      />
      {open && options.length > 0 && (
        <ul
          ref={listRef}
          id={`${id}-list`}
          role="listbox"
          aria-label={t('checkout.district')}
          className="mt-1 max-h-60 overflow-y-auto overscroll-contain rounded-brand bg-card"
          style={{ border: 'var(--border-hard)' }}
        >
          {options.map((d, i) => (
            <li
              key={d}
              id={`${id}-${i}`}
              role="option"
              aria-selected={d === selected}
              onMouseDown={(e) => e.preventDefault()} // conserva el foco hasta el clic
              onClick={() => pick(d)}
              className={`flex min-h-[44px] cursor-pointer items-center px-3 text-[15px] hover:bg-[var(--color-primary-tint)] ${
                i === active ? 'bg-[var(--color-primary-tint)]' : ''
              } ${d === selected ? 'font-bold' : ''}`}
            >
              {d}
            </li>
          ))}
        </ul>
      )}
      {open && options.length === 0 && <p role="status" className="mt-1 text-sm text-muted">{t('checkout.districtNone')}</p>}
    </div>
  )
}
