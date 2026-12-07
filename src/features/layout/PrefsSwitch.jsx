// Selectores compactos del header: idioma (ES | EN) y moneda (S/ | USD).
// Cada uno es un solo botón de 44 px de alto que muestra las dos opciones y alterna con un toque:
// así entran los dos junto al logo y a "Mi lista" en un celular de 360 px.
import { useLocale } from '../../lib/locale.jsx'

function Toggle({ options, value, onChange, label, switchTo, testId }) {
  const index = options.findIndex((o) => o.id === value)
  const next = options[(index + 1) % options.length]
  const current = options[index] ?? options[0]
  return (
    <button
      type="button"
      onClick={() => onChange(next.id)}
      aria-label={`${label}: ${current.name} (${switchTo(next.name)})`}
      data-testid={testId}
      data-value={value}
      className="vv-press vv-hdr-ctl inline-flex min-h-[44px] shrink-0 items-center gap-0.5 rounded-brand bg-card p-1 font-mono text-xs font-bold text-navy shadow-hard-sm"
      style={{ border: 'var(--border-hard)' }}
    >
      {options.map((o) => (
        <span
          key={o.id}
          aria-hidden="true"
          data-on={o.id === value}
          className={`rounded-[3px] px-1.5 py-1.5 leading-none ${o.id === value ? 'bg-navy text-card' : 'text-muted'}`}
        >
          {o.short}
        </span>
      ))}
    </button>
  )
}

export default function PrefsSwitch({ className = '' }) {
  const { t, lang, setLang, currency, setCurrency } = useLocale()
  const switchTo = (name) => t('prefs.switchTo', { name })
  return (
    <div className={`flex items-center gap-1.5 ${className}`}>
      <Toggle
        testId="lang-switch"
        label={t('prefs.language')}
        switchTo={switchTo}
        value={lang}
        onChange={setLang}
        options={[
          { id: 'es', short: 'ES', name: t('prefs.es') },
          { id: 'en', short: 'EN', name: t('prefs.en') },
        ]}
      />
      <Toggle
        testId="currency-switch"
        label={t('prefs.currency')}
        switchTo={switchTo}
        value={currency}
        onChange={setCurrency}
        options={[
          { id: 'PEN', short: 'S/', name: t('prefs.pen') },
          { id: 'USD', short: 'USD', name: t('prefs.usd') },
        ]}
      />
    </div>
  )
}
