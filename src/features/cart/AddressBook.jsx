// Libreta de direcciones dentro de "Mis colecciones": usar una guardada en un toque o guardar la que se escribió.
import { useId } from 'react'
import { useLocale } from '../../lib/locale.jsx'
import { ADDRESS_LABEL_MAX } from '../../shared/addresses.js'

/** Solo aparece con sesión y al menos una dirección guardada. */
export function SavedAddressPicker({ rows, selectedId, onPick }) {
  const id = useId()
  const { t } = useLocale()
  if (!rows.length) return null
  return (
    <section aria-labelledby={id} data-testid="saved-addresses">
      <h3 id={id} className="mb-2 font-title text-base font-bold">{t('address.useSaved')}</h3>
      <div className="flex flex-wrap gap-2">
        {rows.map((row) => {
          const on = row.id === selectedId
          return (
            <button
              key={row.id}
              type="button"
              aria-pressed={on}
              onClick={() => onPick(row)}
              className={`min-h-[44px] max-w-full truncate rounded-brand px-3 text-sm font-bold ${on ? 'bg-navy text-card' : 'bg-card text-navy'}`}
              style={{ border: 'var(--border-hard)' }}
            >
              {row.label}
              {row.is_default && <span className="sr-only"> ({t('address.default')})</span>}
            </button>
          )
        })}
      </div>
    </section>
  )
}

export function SaveAddressOption({ value, onChange, placeholder }) {
  const { t } = useLocale()
  return (
    <div className="rounded-brand bg-[var(--color-navy-tint)] px-3 py-1" data-testid="save-address">
      <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-[15px]">
        <input
          type="checkbox"
          checked={value.on}
          onChange={(e) => onChange({ ...value, on: e.target.checked })}
          className="h-6 w-6 shrink-0 accent-[var(--color-primary-dark)]"
        />
        <span>{t('address.saveFromCart')}</span>
      </label>
      {value.on && (
        <label className="block pb-2">
          <span className="mb-1 block text-sm font-bold">{t('address.labelOptional')}</span>
          <input
            type="text"
            className="vv-input"
            autoComplete="off"
            maxLength={ADDRESS_LABEL_MAX}
            placeholder={placeholder}
            value={value.label}
            onChange={(e) => onChange({ ...value, label: e.target.value })}
          />
        </label>
      )}
    </div>
  )
}
