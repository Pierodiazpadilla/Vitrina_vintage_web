// Piezas comunes de /cuenta: campo, aviso, fecha y estado vacío.
import { useId } from 'react'

const dateLocale = (lang) => (lang === 'en' ? 'en-US' : 'es-PE')

export function formatDate(iso, lang) {
  if (!iso) return ''
  try {
    return new Date(iso).toLocaleDateString(dateLocale(lang), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Lima' })
  } catch {
    return String(iso).slice(0, 10)
  }
}

export function Field({ label, hint, ...input }) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-bold">{label}</label>
      <input id={id} className="vv-input" aria-describedby={hint ? `${id}-hint` : undefined} {...input} />
      {hint && <p id={`${id}-hint`} className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  )
}

export function Alert({ children, tone = 'error' }) {
  return (
    <p
      role={tone === 'error' ? 'alert' : 'status'}
      className={`rounded-brand p-3 text-sm font-bold ${tone === 'error' ? 'bg-[var(--color-accent-tint)]' : 'bg-[var(--color-primary-tint)]'}`}
      style={{ border: 'var(--border-hard)' }}
    >
      {children}
    </p>
  )
}

/** Estado vacío con la carita de la marca. */
export function EmptyState({ title, children }) {
  return (
    <div className="py-4 text-center">
      <p className="font-display text-3xl" aria-hidden="true">^ ^</p>
      <p className="mt-2 font-title text-lg font-bold">{title}</p>
      <div className="mt-1 space-y-4 text-sm text-muted">{children}</div>
    </div>
  )
}
