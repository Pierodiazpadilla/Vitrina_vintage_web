// Pestaña "Perfil": datos del comprador, contraseña (solo cuentas con correo), salir y pedir la baja por WhatsApp.
import { useEffect, useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { hasPassword, useCustomer } from '../../lib/customer.jsx'
import { useLocale } from '../../lib/locale.jsx'
import { ALIAS_MAX, NAME_MAX, PASSWORD_MIN, PHONE_MAX, cleanAlias, signUpErrors } from '../../shared/customers.js'
import { cleanDocument, documentProblems } from '../../shared/document.js'
import { countryLabel } from '../../shared/labels.js'
import { DIAL_CODES, PHONE_OTHER, composePhone, parsePhone } from '../../shared/phone.js'
import { waLink } from '../../shared/whatsapp.js'
import DocumentFields from '../cart/DocumentFields.jsx'
import { IconChevron } from '../layout/icons.jsx'
import { Alert, Field, formatDate } from './ui.jsx'

/** País (prefijo) + número. Pegar un número con + elige el país solo. */
function PhoneField({ value, onChange }) {
  const id = useId()
  const { t, lang } = useLocale()
  const name = (code) => (code === 'PE' ? t('account.peru') : countryLabel(t, code))
  const countries = Object.keys(DIAL_CODES).filter((c) => c !== 'PE').sort((a, b) => name(a).localeCompare(name(b), lang))
  const dial = DIAL_CODES[value.country]

  function onNumber(text) {
    if (text.trim().startsWith('+')) {
      const parsed = parsePhone(text)
      if (parsed.country !== PHONE_OTHER && parsed.number) return onChange(parsed)
    }
    onChange({ ...value, number: text })
  }

  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-bold">{t('account.phone')}</label>
      <div className="flex gap-2">
        <select
          aria-label={t('account.phoneCountry')}
          className="vv-input w-[44%] shrink-0 sm:w-56"
          value={value.country}
          onChange={(e) => onChange({ ...value, country: e.target.value })}
        >
          {['PE', ...countries].map((c) => <option key={c} value={c}>{`${name(c)} +${DIAL_CODES[c]}`}</option>)}
          <option value={PHONE_OTHER}>{t('account.phoneOther')}</option>
        </select>
        <input
          id={id}
          type="tel"
          inputMode="tel"
          autoComplete={dial ? 'tel-national' : 'tel'}
          className="vv-input min-w-0 flex-1 font-mono"
          maxLength={PHONE_MAX - (dial ? dial.length + 2 : 0)}
          placeholder={dial ? (value.country === 'PE' ? '999 999 999' : '') : '+00 …'}
          value={value.number}
          onChange={(e) => onNumber(e.target.value)}
        />
      </div>
    </div>
  )
}

const toForm = (profile) => ({
  fullName: profile?.full_name ?? '',
  alias: profile?.alias ?? '',
  phone: parsePhone(profile?.phone),
  acceptsMarketing: profile?.accepts_marketing === true,
  ...cleanDocument({
    documentType: profile?.document_type,
    documentTypeOther: profile?.document_type_other,
    documentNumber: profile?.document_number,
  }),
})

function ProfileCard() {
  const { t, lang } = useLocale()
  const { user, profile, updateProfile } = useCustomer()
  const [form, setForm] = useState(() => toForm(profile))
  const [state, setState] = useState({ busy: false, error: null, saved: false })

  useEffect(() => {
    if (profile) setForm(toForm(profile))
  }, [profile])

  if (!profile) {
    return (
      <section className="vv-box p-4" aria-labelledby="profile-title">
        <h2 id="profile-title" className="font-title text-lg font-bold">{t('account.yourData')}</h2>
        <p className="mt-1 font-mono text-sm">{user?.email}</p>
        <p className="mt-2 text-sm text-muted">{t('account.noProfile')}</p>
      </section>
    )
  }

  const set = (patch) => {
    setForm((f) => ({ ...f, ...patch }))
    setState((s) => ({ ...s, saved: false, error: null }))
  }

  async function onSubmit(e) {
    e.preventDefault()
    const data = { ...form, alias: cleanAlias(form.alias), phone: composePhone(form.phone) }
    const errors = signUpErrors({ ...data, email: profile.email, password: 'x'.repeat(PASSWORD_MIN) })
    if (form.documentType && documentProblems(form).length) errors.push('account.err.document')
    if (errors.length) return setState({ busy: false, error: t(errors[0]), saved: false })
    setState({ busy: true, error: null, saved: false })
    try {
      await updateProfile(data)
      setState({ busy: false, error: null, saved: true })
    } catch {
      setState({ busy: false, error: t('account.err.generic'), saved: false })
    }
  }

  return (
    <section className="vv-box p-4 sm:p-6" aria-labelledby="profile-title">
      <h2 id="profile-title" className="font-title text-lg font-bold">{t('account.yourData')}</h2>
      <p className="mt-1 text-sm text-muted">{t('account.memberSince', { date: formatDate(profile.created_at, lang) })}</p>
      <form onSubmit={onSubmit} className="mt-4 space-y-4" noValidate>
        <div>
          <span className="mb-1 block text-sm font-bold">{t('account.email')}</span>
          <p className="break-all rounded-brand bg-[var(--color-navy-tint)] px-3 py-2.5 font-mono text-sm" data-testid="profile-email">{profile.email}</p>
        </div>
        <Field label={t('account.fullName')} type="text" autoComplete="name" maxLength={NAME_MAX} value={form.fullName} onChange={(e) => set({ fullName: e.target.value })} />
        <Field label={t('account.alias')} hint={t('account.aliasHint')} type="text" autoComplete="nickname" maxLength={ALIAS_MAX} value={form.alias} onChange={(e) => set({ alias: e.target.value })} />
        <PhoneField value={form.phone} onChange={(phone) => set({ phone })} />
        <DocumentFields value={form} onChange={set} optional />
        <label className="flex cursor-pointer items-start gap-3 text-[15px]">
          <input
            type="checkbox"
            checked={form.acceptsMarketing}
            onChange={(e) => set({ acceptsMarketing: e.target.checked })}
            className="mt-0.5 h-6 w-6 shrink-0 accent-[var(--color-primary-dark)]"
          />
          <span>{t('account.marketing')}</span>
        </label>
        {profile.accepted_terms_at && (
          <p className="text-xs text-muted" data-testid="consent-record">
            {t('account.consentRecord', { version: profile.terms_version, date: formatDate(profile.accepted_terms_at, lang) })}
            {profile.accepts_marketing && profile.marketing_consent_at && (
              <> {t('account.marketingSince', { date: formatDate(profile.marketing_consent_at, lang) })}</>
            )}
          </p>
        )}
        {state.error && <Alert>{state.error}</Alert>}
        {state.saved && <Alert tone="info">{t('account.saved')}</Alert>}
        <button type="submit" disabled={state.busy} className="vv-btn vv-btn-navy w-full sm:w-auto">
          {state.busy ? t('account.busy') : t('account.save')}
        </button>
      </form>
    </section>
  )
}

/** Solo cuentas con correo y contraseña: pide la actual antes de cambiarla. */
function PasswordCard() {
  const { t } = useLocale()
  const { user, changePassword } = useCustomer()
  const [form, setForm] = useState({ current: '', next: '' })
  const [state, setState] = useState({ busy: false, error: null, saved: false })
  if (!hasPassword(user)) return null
  const set = (patch) => {
    setForm((f) => ({ ...f, ...patch }))
    setState({ busy: false, error: null, saved: false })
  }

  async function onSubmit(e) {
    e.preventDefault()
    if (form.next.length < PASSWORD_MIN) return setState({ busy: false, error: t('account.err.password'), saved: false })
    setState({ busy: true, error: null, saved: false })
    const key = await changePassword(user.email, form.current, form.next).catch(() => 'account.err.generic')
    if (!key) setForm({ current: '', next: '' })
    setState({ busy: false, error: key ? t(key) : null, saved: !key })
  }

  return (
    <details className="group vv-box px-4 sm:px-6" data-testid="password-card">
      <summary className="flex min-h-[52px] cursor-pointer items-center justify-between gap-2 font-title text-lg font-bold">
        {t('account.changePassword')}
        <IconChevron className="shrink-0 group-open:rotate-180" />
      </summary>
      <form onSubmit={onSubmit} className="space-y-4 pb-5 pt-2" noValidate>
        <input type="email" autoComplete="username" value={user.email} readOnly hidden />
        <Field label={t('account.currentPassword')} type="password" autoComplete="current-password" value={form.current} onChange={(e) => set({ current: e.target.value })} />
        <Field label={t('account.newPassword')} hint={t('account.passwordHint', { min: PASSWORD_MIN })} type="password" autoComplete="new-password" value={form.next} onChange={(e) => set({ next: e.target.value })} />
        {state.error && <Alert>{state.error}</Alert>}
        {state.saved && <Alert tone="info">{t('account.passwordChanged')}</Alert>}
        <button type="submit" disabled={state.busy || !form.current || !form.next} className="vv-btn vv-btn-navy w-full sm:w-auto">
          {state.busy ? t('account.busy') : t('account.changePasswordCta')}
        </button>
      </form>
    </details>
  )
}

export default function ProfileTab() {
  const { t } = useLocale()
  const { user, signOut } = useCustomer()
  return (
    <div className="space-y-5">
      <ProfileCard />
      <PasswordCard />
      <div className="flex flex-wrap gap-3">
        <Link to="/#catalogo" className="vv-btn vv-btn-primary">{t('account.goShop')}</Link>
        <button type="button" onClick={() => signOut()} className="vv-btn vv-btn-ghost">{t('account.signOut')}</button>
      </div>
      <a
        href={waLink(t('account.deleteMessage', { email: user?.email ?? '' }))}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-[44px] items-center text-sm text-muted underline underline-offset-4"
        data-testid="delete-account"
      >
        {t('account.deleteLink')}
      </a>
    </div>
  )
}
