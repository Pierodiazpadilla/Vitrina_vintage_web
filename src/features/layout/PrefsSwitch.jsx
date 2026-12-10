// Selectores compactos del header, en dos pastillas: Idioma [ ES EN | + ] y Moneda [ S/ USD ].
// ES | EN y S/ | USD alternan con un toque; "+" (dentro de la misma pastilla de idioma) abre la lista de
// idiomas extra (traducción automática de Google, cargada solo al elegir uno: ver lib/machineTranslate.js).
// Todo lleva notranslate: los controles no se deforman cuando la página está traducida.
import { useEffect, useRef, useState } from 'react'
import { useLocale } from '../../lib/locale.jsx'
import { EXTRA_LANGUAGES, activeExtraLanguage, restoreNative, translateTo } from '../../lib/machineTranslate.js'

const PILL = 'vv-hdr-ctl inline-flex min-h-[44px] shrink-0 items-stretch rounded-brand bg-card font-mono text-xs font-bold text-navy shadow-hard-sm'
const SEGMENT = 'rounded-[3px] px-1.5 py-1.5 leading-none'

/** Segmentos ES | EN (o S/ | USD): un solo botón que alterna con un toque. */
function ToggleButton({ options, value, onChange, label, switchTo, testId }) {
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
      className="inline-flex items-center gap-0.5 rounded-[4px] p-1 focus-visible:outline-offset-[-2px]"
    >
      {options.map((o) => (
        <span key={o.id} aria-hidden="true" data-on={o.id === value} className={`${SEGMENT} ${o.id === value ? 'bg-navy text-card' : 'text-muted'}`}>
          {o.short}
        </span>
      ))}
    </button>
  )
}

/** Lista de "+": Español / English (textos propios) e idiomas con traducción automática. */
function LanguageList({ extra, onPickExtra, onPickNative, inline }) {
  const { t, lang } = useLocale()
  const item = 'flex min-h-[44px] w-full items-center justify-between gap-3 rounded-[3px] px-3 text-left text-[15px] font-bold text-navy hover:bg-[var(--color-primary-tint)] aria-[current=true]:bg-navy aria-[current=true]:text-card'
  return (
    <div
      id="vv-more-languages"
      className={inline
        // menú móvil (con scroll): en el flujo, a todo el ancho y debajo de las dos pastillas
        ? 'order-last mt-1 w-full rounded-brand bg-card p-1.5'
        // header de PC: flotante, alineado al borde derecho del grupo de idioma (crece hacia la izquierda)
        : 'absolute right-0 top-full z-40 mt-2 max-h-[70vh] w-[240px] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-brand bg-card p-1.5'}
      style={{ border: 'var(--border-hard)', boxShadow: inline ? undefined : 'var(--shadow-hard)' }}
      data-testid="more-languages"
    >
      <p className="px-3 pb-1 pt-1.5 font-body text-xs font-bold text-muted">{t('prefs.native')}</p>
      <ul>
        {[['es', 'Español'], ['en', 'English']].map(([code, name]) => (
          <li key={code}>
            <button type="button" className={`${item} font-body`} aria-current={!extra && lang === code} onClick={() => onPickNative(code)}>
              {name}<span className="font-mono text-xs">{code.toUpperCase()}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-1 border-t-2 border-navy px-3 pb-1 pt-2 font-body text-xs font-bold text-muted">{t('prefs.autoLanguages')}</p>
      <ul className={inline ? 'grid grid-cols-2 gap-0.5' : ''}>
        {EXTRA_LANGUAGES.map((l) => (
          <li key={l.code}>
            <button type="button" lang={l.code} className={`${item} font-body`} aria-current={extra === l.code} onClick={() => onPickExtra(l.code)}>
              {l.name}
            </button>
          </li>
        ))}
      </ul>
      <p className="px-3 pb-1 pt-2 font-body text-[11px] font-normal leading-snug text-muted">{t('prefs.autoNote')}</p>
    </div>
  )
}

/** Pastilla de idioma: [ ES EN | + ] en un solo borde, con la lista de "+" anclada a ella. */
function LanguageGroup({ extra, onPickExtra, onPickNative, inline }) {
  const { t, lang } = useLocale()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const active = EXTRA_LANGUAGES.find((l) => l.code === extra)
  const switchTo = (name) => t('prefs.switchTo', { name })

  useEffect(() => {
    if (!open) return undefined
    const onDown = (e) => { if (!ref.current?.contains(e.target)) setOpen(false) }
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const close = (fn) => (code) => {
    setOpen(false)
    fn(code)
  }

  return (
    // `contents` en el menú móvil: la lista pasa a ser un hijo más del flex y se ordena al final (debajo de todo)
    <div ref={ref} className={inline ? 'contents' : 'relative'}>
      <div className={PILL} style={{ border: 'var(--border-hard)' }} role="group" aria-label={t('prefs.language')} data-testid="lang-group">
        <ToggleButton
          testId="lang-switch"
          label={t('prefs.language')}
          switchTo={switchTo}
          // con un idioma extra activo, ninguno de los dos aparece marcado y el toque vuelve al idioma propio actual
          value={extra ? null : lang}
          onChange={(next) => onPickNative(extra ? lang : next)}
          options={[
            { id: 'es', short: 'ES', name: t('prefs.es') },
            { id: 'en', short: 'EN', name: t('prefs.en') },
          ]}
        />
        {/* divisor sutil: "+" es "más idiomas", no un tercer idioma propio */}
        <span aria-hidden="true" className="my-2.5 w-0.5 rounded-full bg-current opacity-25" />
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls="vv-more-languages"
          aria-label={active ? t('prefs.moreActive', { name: active.name }) : t('prefs.more')}
          title={active ? t('prefs.moreActive', { name: active.name }) : t('prefs.more')}
          data-testid="lang-more"
          className="inline-flex min-w-[40px] items-center justify-center rounded-[4px] p-1 focus-visible:outline-offset-[-2px]"
        >
          <span
            aria-hidden="true"
            data-on={Boolean(active || open)}
            className={`${SEGMENT} inline-flex items-center gap-0.5 ${active || open ? 'bg-navy text-card' : 'text-muted'}`}
          >
            +{active && <span className="text-[11px]">{active.code.slice(0, 2).toUpperCase()}</span>}
          </span>
        </button>
      </div>
      {open && <LanguageList extra={extra} onPickExtra={close(onPickExtra)} onPickNative={close(onPickNative)} inline={inline} />}
    </div>
  )
}

/** inline: versión del menú móvil (la lista de "+" se abre en el flujo, no flotante). */
export default function PrefsSwitch({ className = '', inline = false }) {
  const { t, setLang, lang, currency, setCurrency } = useLocale()
  const [extra, setExtra] = useState(activeExtraLanguage)
  const switchTo = (name) => t('prefs.switchTo', { name })

  // ES | EN y "Español / English" vuelven siempre a los textos propios (sin restos de la traducción automática)
  const toNative = (code) => {
    setLang(code)
    setExtra(null)
    restoreNative()
  }
  const toExtra = (code) => {
    setExtra(code)
    translateTo(code, lang)
  }

  return (
    <div className={`notranslate flex items-center gap-1.5 ${inline ? 'flex-wrap' : ''} ${className}`} translate="no" data-testid="prefs">
      <LanguageGroup extra={extra} onPickExtra={toExtra} onPickNative={toNative} inline={inline} />
      <div className={PILL} style={{ border: 'var(--border-hard)' }}>
        <ToggleButton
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
    </div>
  )
}
