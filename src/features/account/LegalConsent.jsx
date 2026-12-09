// Consentimientos legales de /cuenta (Ley N° 29733):
// · TermsCheckbox: aceptar Políticas, Términos y Condiciones y cookies esenciales (obligatorio, sin marcar).
// · MarketingCheckbox: publicidad, novedades y cupones (opcional, separado, sin marcar).
// · LegalDialog: lee las cláusulas sin salir del formulario (lo escrito no se pierde).
import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocale } from '../../lib/locale.jsx'
import { policyTabs } from '../policies/content.js'
import { LEGAL_TAB_ID, TERMS_EFFECTIVE, TERMS_VERSION } from '../../shared/legal.js'
import { IconClose } from '../layout/icons.jsx'

const boxClass = 'mt-0.5 h-6 w-6 shrink-0 accent-[var(--color-primary-dark)]'

export function formatLegalDate(iso, lang) {
  try {
    return new Date(`${iso}T12:00:00Z`).toLocaleDateString(lang === 'en' ? 'en-US' : 'es-PE', { day: 'numeric', month: 'long', year: 'numeric' })
  } catch {
    return iso
  }
}

/** Modal con las cláusulas legales (§7–11) y el enlace a la guía completa en otra pestaña. */
export function LegalDialog({ onClose }) {
  const { t, lang } = useLocale()
  const titleId = useId()
  const closeBtn = useRef(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const tabs = policyTabs(lang)
  const legal = tabs.find((tab) => tab.id === LEGAL_TAB_ID)
  const others = tabs.filter((tab) => tab.id !== LEGAL_TAB_ID)

  useEffect(() => {
    const trigger = document.activeElement
    closeBtn.current?.focus({ preventScroll: true })
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onCloseRef.current()
      }
    }
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('keydown', onKey, true)
      document.body.style.overflow = prev
      trigger?.focus?.({ preventScroll: true })
    }
  }, [])

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-6" data-testid="legal-dialog">
      <div className="absolute inset-0 bg-[var(--color-scrim)]" aria-hidden="true" onClick={() => onCloseRef.current()} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="vv-pop vv-dialog relative flex w-full max-w-2xl flex-col overflow-hidden rounded-brand bg-surface"
        style={{ border: 'var(--border-hard)', boxShadow: 'var(--shadow-hard)' }}
      >
        <div className="flex items-start gap-3 p-4" style={{ borderBottom: 'var(--border-hard)' }}>
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="font-display text-lg">{t('legal.title')}</h2>
            <p className="mt-1 font-mono text-xs text-muted">
              {t('legal.version', { version: TERMS_VERSION, date: formatLegalDate(TERMS_EFFECTIVE, lang) })}
            </p>
          </div>
          <button ref={closeBtn} type="button" onClick={() => onCloseRef.current()} aria-label={t('legal.close')} className="vv-btn vv-btn-ghost h-11 w-11 shrink-0 p-0">
            <IconClose />
          </button>
        </div>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-4 sm:p-5">
          <p className="text-sm leading-relaxed">{legal.intro}</p>
          {legal.blocks.map((b) => (
            <section key={b.title}>
              <h3 className="font-title text-base font-bold">{b.title}</h3>
              <ul className="mt-2 space-y-1.5">
                {b.items.map((item) => (
                  <li key={item} className="flex gap-2 text-sm leading-relaxed text-muted">
                    <span aria-hidden="true" className="mt-[0.55em] h-1.5 w-1.5 shrink-0 bg-primary-dark" />
                    {item}
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <section>
            <h3 className="font-title text-base font-bold">{t('legal.alsoApplies')}</h3>
            <ul className="mt-2 flex flex-wrap gap-2">
              {others.map((tab) => (
                <li key={tab.id}>
                  <a href={`/politicas#${tab.id}`} target="_blank" rel="noopener noreferrer" className="vv-btn vv-btn-ghost min-h-[40px] px-3 text-sm">
                    {tab.label}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        </div>
        <div className="flex flex-wrap gap-2 p-3" style={{ borderTop: 'var(--border-hard)' }}>
          <a href="/politicas#legal" target="_blank" rel="noopener noreferrer" className="vv-btn vv-btn-ghost flex-1 text-sm">
            {t('legal.fullGuide')}
          </a>
          <button type="button" onClick={() => onCloseRef.current()} className="vv-btn vv-btn-primary flex-1 text-sm">
            {t('legal.back')}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

/** Checkbox obligatorio de Términos / Políticas / Cookies, con lectura en modal (no se pierde el formulario). */
export function TermsCheckbox({ checked, onChange, invalid = false }) {
  const { t } = useLocale()
  const id = useId()
  const [open, setOpen] = useState(false)
  return (
    <div className={`rounded-brand p-3 ${invalid ? 'bg-[var(--color-accent-tint)]' : 'bg-[var(--color-primary-tint)]'}`} style={{ border: 'var(--border-hard)' }}>
      <div className="flex items-start gap-3">
        <input
          id={id}
          type="checkbox"
          required
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          aria-invalid={invalid || undefined}
          aria-describedby={`${id}-read`}
          data-testid="accept-terms"
          className={boxClass}
        />
        <label htmlFor={id} className="cursor-pointer text-[15px] font-bold leading-snug">
          {t('account.terms')} <span className="text-muted" aria-hidden="true">*</span>
        </label>
      </div>
      <p id={`${id}-read`} className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 pl-9 text-sm">
        <button type="button" onClick={() => setOpen(true)} className="min-h-[44px] font-bold text-primary-dark underline underline-offset-4">
          {t('account.termsRead')}
        </button>
        <a href="/politicas#legal" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center text-muted underline underline-offset-4">
          {t('account.termsNewTab')}
        </a>
      </p>
      {open && <LegalDialog onClose={() => setOpen(false)} />}
    </div>
  )
}

/** Checkbox opcional y separado de publicidad (sin marcar por defecto). */
export function MarketingCheckbox({ checked, onChange }) {
  const { t } = useLocale()
  return (
    <label className="flex cursor-pointer items-start gap-3 text-[15px]">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} data-testid="accept-marketing" className={boxClass} />
      <span>{t('account.marketing')}</span>
    </label>
  )
}
