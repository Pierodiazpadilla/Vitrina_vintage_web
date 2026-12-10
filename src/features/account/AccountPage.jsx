// /cuenta: iniciar sesión / crear cuenta (correo o Google) y, ya dentro, datos del comprador + cupones para miembros.
// Fase 4: crear la cuenta exige aceptar Políticas, Términos y cookies esenciales; la publicidad es opcional y aparte.
// Si la sesión no tiene aceptación registrada (primer ingreso con Google), se pide ese paso antes de operar.
import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useCustomer } from '../../lib/customer.jsx'
import { useLocale } from '../../lib/locale.jsx'
import { PASSWORD_MIN, NAME_MAX, PHONE_MAX, consentErrors, signUpErrors } from '../../shared/customers.js'
import { needsTermsAcceptance } from '../../shared/legal.js'
import { MarketingCheckbox, TermsCheckbox } from './LegalConsent.jsx'
import { couponDescription, couponValueLabel } from '../../shared/coupons.js'
import LoadingFace from '../catalog/LoadingFace.jsx'
import { copyText } from '../../lib/clipboard.js'
import { IconGoogle, IconStar } from '../layout/icons.jsx'
import { useCatalog } from '../../lib/catalogContext.jsx'
import { useFavoriteCount } from '../../lib/wishlist.jsx'

const dateLocale = (lang) => (lang === 'en' ? 'en-US' : 'es-PE')

function formatDate(iso, lang) {
  if (!iso) return ''
  try {
    return new Date(iso).toLocaleDateString(dateLocale(lang), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Lima' })
  } catch {
    return String(iso).slice(0, 10)
  }
}

function Field({ label, hint, ...input }) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-bold">{label}</label>
      <input id={id} className="vv-input" aria-describedby={hint ? `${id}-hint` : undefined} {...input} />
      {hint && <p id={`${id}-hint`} className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  )
}

function Alert({ children, tone = 'error' }) {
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

function SignInForm({ initialEmail = '', notice }) {
  const { t } = useLocale()
  const { signIn } = useCustomer()
  const [email, setEmail] = useState(initialEmail)
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(e) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const key = await signIn(email, password)
    setBusy(false)
    if (key) setError(t(key))
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {notice && <Alert tone="info">{notice}</Alert>}
      <Field label={t('account.email')} type="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <Field label={t('account.password')} type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      {error && <Alert>{error}</Alert>}
      <button type="submit" disabled={busy || !email.trim() || !password} className="vv-btn vv-btn-primary w-full text-base">
        {busy ? t('account.busy') : t('account.signInCta')}
      </button>
    </form>
  )
}

function SignUpForm({ onNeedsConfirmation }) {
  const { t } = useLocale()
  const { signUp } = useCustomer()
  const [form, setForm] = useState({ fullName: '', email: '', password: '', phone: '', acceptsMarketing: false, acceptsTerms: false })
  const [errors, setErrors] = useState([])
  const [busy, setBusy] = useState(false)
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))

  async function onSubmit(e) {
    e.preventDefault()
    const found = [...signUpErrors(form), ...consentErrors(form)]
    setErrors(found)
    if (found.length) return
    setBusy(true)
    const { error, needsConfirmation } = await signUp(form)
    setBusy(false)
    if (error) return setErrors([error])
    if (needsConfirmation) onNeedsConfirmation(form.email.trim().toLowerCase())
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <Field label={t('account.fullName')} type="text" autoComplete="name" maxLength={NAME_MAX} required value={form.fullName} onChange={(e) => set({ fullName: e.target.value })} />
      <Field label={t('account.email')} type="email" autoComplete="email" inputMode="email" required value={form.email} onChange={(e) => set({ email: e.target.value })} />
      <Field
        label={t('account.password')}
        hint={t('account.passwordHint', { min: PASSWORD_MIN })}
        type="password"
        autoComplete="new-password"
        minLength={PASSWORD_MIN}
        required
        value={form.password}
        onChange={(e) => set({ password: e.target.value })}
      />
      <Field label={t('account.phone')} type="tel" autoComplete="tel" inputMode="tel" maxLength={PHONE_MAX} value={form.phone} onChange={(e) => set({ phone: e.target.value })} />
      <TermsCheckbox checked={form.acceptsTerms} onChange={(acceptsTerms) => set({ acceptsTerms })} invalid={errors.includes('account.err.terms')} />
      <MarketingCheckbox checked={form.acceptsMarketing} onChange={(acceptsMarketing) => set({ acceptsMarketing })} />
      {errors.length > 0 && (
        <Alert>
          {errors.length === 1 ? t(errors[0]) : (
            <span className="block space-y-1">{errors.map((k) => <span key={k} className="block">{t(k)}</span>)}</span>
          )}
        </Alert>
      )}
      <button type="submit" disabled={busy} className="vv-btn vv-btn-primary w-full text-base">
        {busy ? t('account.busy') : t('account.signUpCta')}
      </button>
    </form>
  )
}

/**
 * "Continuar con Google": siempre visible (en Iniciar sesión y en Crear cuenta). Antes de salir hacia Google
 * se confirma que el proveedor esté activo en Supabase Auth; si no, se avisa aquí en vez de llevar al cliente a
 * una página de error. El primer ingreso con Google pasa luego por la aceptación de políticas (ConsentGate).
 */
function GoogleButton() {
  const { t } = useLocale()
  const { googleEnabled, signInWithGoogle } = useCustomer()
  const [state, setState] = useState({ busy: false, error: null, soon: false })

  async function onClick() {
    setState({ busy: true, error: null, soon: false })
    // Proveedor desactivado en Supabase (external.google === false): aviso amable, sin salir del sitio
    const on = await googleEnabled().catch(() => false)
    if (!on) return setState({ busy: false, error: null, soon: true })
    const key = await signInWithGoogle()
    if (key) setState({ busy: false, error: t(key), soon: false })
  }
  return (
    <div className="mb-5 space-y-3">
      <button type="button" onClick={onClick} disabled={state.busy} className="vv-btn vv-btn-ghost w-full text-base" data-testid="google-signin">
        <IconGoogle width="20" height="20" className="shrink-0" />
        {state.busy ? t('account.busy') : t('account.google')}
      </button>
      <p className="text-xs text-muted">{t('account.googleNote')}</p>
      {state.soon && (
        <Alert tone="info">
          <span className="flex items-center gap-2" data-testid="google-soon">
            <span aria-hidden="true" className="font-display">^ ^</span>
            <span>{t('account.googleUnavailable')}</span>
          </span>
        </Alert>
      )}
      {state.error && <Alert>{state.error}</Alert>}
      <p className="flex items-center gap-3 font-mono text-xs uppercase text-muted" aria-hidden="true">
        <span className="h-0.5 flex-1 bg-[var(--color-navy)]" />{t('account.or')}<span className="h-0.5 flex-1 bg-[var(--color-navy)]" />
      </p>
    </div>
  )
}

/**
 * Paso de confirmación legal: primer ingreso con Google (o cuenta sin aceptación registrada).
 * Hasta aceptar, /cuenta no muestra perfil ni cupones. Si aún no hay perfil, pide el nombre.
 */
export function ConsentGate() {
  const { t } = useLocale()
  const { user, profile, acceptTerms, signOut } = useCustomer()
  const meta = user?.user_metadata ?? {}
  const [form, setForm] = useState(() => ({
    fullName: profile?.full_name ?? meta.full_name ?? meta.name ?? '',
    acceptsTerms: false,
    acceptsMarketing: profile?.accepts_marketing === true,
  }))
  const [state, setState] = useState({ busy: false, errors: [] })
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))

  async function onSubmit(e) {
    e.preventDefault()
    const errors = [...consentErrors(form)]
    if (!profile && !String(form.fullName).trim()) errors.push('account.err.name')
    if (errors.length) return setState({ busy: false, errors })
    setState({ busy: true, errors: [] })
    try {
      await acceptTerms({ acceptsMarketing: form.acceptsMarketing, fullName: profile ? null : form.fullName })
    } catch {
      setState({ busy: false, errors: ['account.err.generic'] })
    }
  }

  return (
    <section className="vv-box p-4 sm:p-6" aria-labelledby="consent-title" data-testid="consent-gate">
      <h2 id="consent-title" className="font-display text-lg">{t('consent.title')}</h2>
      <p className="mt-2 text-[15px] text-muted">{t('consent.intro')}</p>
      {user?.email && <p className="mt-2 break-all font-mono text-sm">{user.email}</p>}
      <form onSubmit={onSubmit} className="mt-4 space-y-4" noValidate>
        {!profile && (
          <Field label={t('account.fullName')} type="text" autoComplete="name" maxLength={NAME_MAX} required value={form.fullName} onChange={(e) => set({ fullName: e.target.value })} />
        )}
        <TermsCheckbox checked={form.acceptsTerms} onChange={(acceptsTerms) => set({ acceptsTerms })} invalid={state.errors.includes('account.err.terms')} />
        <MarketingCheckbox checked={form.acceptsMarketing} onChange={(acceptsMarketing) => set({ acceptsMarketing })} />
        {state.errors.length > 0 && (
          <Alert><span className="block space-y-1">{state.errors.map((k) => <span key={k} className="block">{t(k)}</span>)}</span></Alert>
        )}
        <div className="flex flex-wrap gap-3">
          <button type="submit" disabled={state.busy} className="vv-btn vv-btn-primary flex-1 text-base">
            {state.busy ? t('account.busy') : t('consent.cta')}
          </button>
          <button type="button" onClick={() => signOut()} className="vv-btn vv-btn-ghost">{t('account.signOut')}</button>
        </div>
      </form>
    </section>
  )
}

/** Acceso rápido a "Revisar favoritos" (con o sin sesión). */
function FavoritesShortcut() {
  const { t } = useLocale()
  const { products } = useCatalog()
  const count = useFavoriteCount(products)
  return (
    <Link to="/favoritos" className="vv-btn vv-btn-ghost w-full justify-between text-base" data-testid="account-favorites">
      <span className="flex items-center gap-2">
        <IconStar filled={count > 0} width="20" height="20" className={count > 0 ? 'text-[var(--color-accent-warm)] [stroke:var(--color-brand-navy)]' : ''} />
        {t('fav.title')}
      </span>
      <span className="min-w-[1.5rem] rounded-[3px] bg-navy px-1 font-mono text-sm font-bold text-card">{count}</span>
    </Link>
  )
}

function AuthTabs() {
  const { t } = useLocale()
  const id = useId()
  const [tab, setTab] = useState('signIn')
  const [confirmEmail, setConfirmEmail] = useState(null)
  const refs = { signIn: useRef(null), signUp: useRef(null) }
  const tabs = ['signIn', 'signUp']

  function onKeyDown(e) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    const next = tabs[(tabs.indexOf(tab) + 1) % tabs.length]
    setTab(next)
    refs[next].current?.focus()
  }

  return (
    <div className="vv-box p-4 sm:p-6">
      <p className="mb-4 text-[15px] text-muted">{t('account.intro')}</p>
      <GoogleButton />
      <div role="tablist" aria-label={t('account.tabs')} className="mb-5 grid grid-cols-2 gap-2" onKeyDown={onKeyDown}>
        {tabs.map((k) => (
          <button
            key={k}
            ref={refs[k]}
            type="button"
            role="tab"
            id={`${id}-${k}`}
            aria-selected={tab === k}
            aria-controls={`${id}-${k}-panel`}
            tabIndex={tab === k ? 0 : -1}
            onClick={() => setTab(k)}
            className={`min-h-[48px] rounded-brand px-2 text-sm font-bold ${tab === k ? 'bg-navy text-card' : 'bg-card text-navy'}`}
            style={{ border: 'var(--border-hard)' }}
          >
            {t(`account.tab.${k}`)}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${id}-${tab}-panel`} aria-labelledby={`${id}-${tab}`}>
        {tab === 'signIn' ? (
          <SignInForm key={confirmEmail ?? 'signin'} initialEmail={confirmEmail ?? ''} notice={confirmEmail ? t('account.checkEmail') : null} />
        ) : (
          <SignUpForm onNeedsConfirmation={(email) => { setConfirmEmail(email); setTab('signIn') }} />
        )}
      </div>
    </div>
  )
}

function ProfileCard() {
  const { t, lang } = useLocale()
  const { user, profile, updateProfile } = useCustomer()
  const [form, setForm] = useState(() => ({
    fullName: profile?.full_name ?? '',
    phone: profile?.phone ?? '',
    acceptsMarketing: profile?.accepts_marketing === true,
  }))
  const [state, setState] = useState({ busy: false, error: null, saved: false })

  useEffect(() => {
    if (profile) setForm({ fullName: profile.full_name, phone: profile.phone ?? '', acceptsMarketing: profile.accepts_marketing })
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
    const errors = signUpErrors({ ...form, email: profile.email, password: 'x'.repeat(PASSWORD_MIN) })
    if (errors.length) return setState({ busy: false, error: t(errors[0]), saved: false })
    setState({ busy: true, error: null, saved: false })
    try {
      await updateProfile(form)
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
        <Field label={t('account.phone')} type="tel" autoComplete="tel" inputMode="tel" maxLength={PHONE_MAX} value={form.phone} onChange={(e) => set({ phone: e.target.value })} />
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

function CouponTicket({ coupon, index }) {
  const { t, lang, money } = useLocale()
  const [copied, setCopied] = useState(false)
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])

  async function onCopy() {
    if (await copyText(coupon.code)) {
      setCopied(true)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopied(false), 2000)
    }
  }

  const min = Number(coupon.min_purchase_pen) || 0
  return (
    <li className="relative rounded-brand bg-card p-4" style={{ border: 'var(--border-hard)', boxShadow: 'var(--shadow-hard-sm)' }} data-testid={`member-coupon-${coupon.code}`}>
      <span
        className="vv-sticker vv-sticker-cyan absolute -top-3 right-3 text-xs"
        style={{ transform: `rotate(${index % 2 ? 2 : -2}deg)` }}
      >
        {t('members.off', { value: couponValueLabel(coupon, money) })}
      </span>
      <p className="pr-2 text-[15px]">{couponDescription(coupon, lang)}</p>
      <p className="mt-2 space-x-3 font-mono text-xs text-muted">
        {min > 0 && <span>{t('members.min', { amount: money(min) })}</span>}
        {coupon.expires_at && <span>{t('members.expires', { date: formatDate(coupon.expires_at, lang) })}</span>}
      </p>
      <div className="mt-3 flex items-stretch gap-2">
        <code translate="no" className="notranslate flex min-h-[44px] flex-1 items-center justify-center rounded-brand border-2 border-dashed border-[var(--color-navy)] bg-[var(--color-primary-tint)] px-3 font-mono text-lg font-bold tracking-wider">
          {coupon.code}
        </code>
        <button type="button" onClick={onCopy} className="vv-btn vv-btn-primary shrink-0 px-3" aria-label={t('members.copyLabel', { code: coupon.code })}>
          <span aria-live="polite">{copied ? t('members.copied') : t('members.copy')}</span>
        </button>
      </div>
    </li>
  )
}

function MemberCoupons() {
  const { t } = useLocale()
  const { listMemberCoupons, user } = useCustomer()
  const [state, setState] = useState({ loading: true, coupons: [], error: false })

  useEffect(() => {
    let alive = true
    listMemberCoupons().then(
      (coupons) => alive && setState({ loading: false, coupons, error: false }),
      () => alive && setState({ loading: false, coupons: [], error: true }),
    )
    return () => {
      alive = false
    }
  }, [listMemberCoupons, user?.id])

  return (
    <section className="vv-box p-4 sm:p-6" aria-labelledby="members-title">
      <h2 id="members-title" className="font-display text-lg">{t('members.title')}</h2>
      <p className="mt-1 text-sm text-muted">{t('members.subtitle')}</p>
      {state.loading ? (
        <LoadingFace label={t('layout.loading')} />
      ) : state.error ? (
        <p className="mt-4 text-sm font-bold">{t('members.loadError')}</p>
      ) : state.coupons.length === 0 ? (
        <div className="mt-4 text-center">
          <p className="font-display text-3xl" aria-hidden="true">^ ^</p>
          <p className="mt-2 text-sm text-muted">{t('members.empty')}</p>
        </div>
      ) : (
        <ul className="mt-6 space-y-5">
          {state.coupons.map((c, i) => <CouponTicket key={c.id ?? c.code} coupon={c} index={i} />)}
        </ul>
      )}
    </section>
  )
}

export default function AccountPage() {
  const { t } = useLocale()
  const { status, profile, profileReady, signOut } = useCustomer()
  const gate = status === 'signed-in' && profileReady !== false && needsTermsAcceptance(profile)

  useEffect(() => {
    const prev = document.title
    document.title = `${t('nav.account')} — Vitrina Vintage`
    return () => {
      document.title = prev
    }
  }, [t])

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-6 sm:py-10">
      <div>
        <h1 className="vv-section-title font-display text-2xl">{t('account.title')}</h1>
        {status === 'signed-in' && !needsTermsAcceptance(profile) && profile?.full_name && (
          <p className="mt-2 font-title text-xl font-bold">{t('account.welcome', { name: profile.full_name.split(' ')[0] })}</p>
        )}
      </div>

      {status !== 'loading' && <FavoritesShortcut />}
      {status === 'loading' && <LoadingFace label={t('account.loading')} />}
      {status === 'unconfigured' && <p className="vv-box p-4">{t('account.unconfigured')}</p>}
      {status === 'anon' && <AuthTabs />}
      {status === 'signed-in' && profileReady === false && <LoadingFace label={t('account.loading')} />}
      {gate && <ConsentGate />}
      {status === 'signed-in' && profileReady !== false && !gate && (
        <>
          <MemberCoupons />
          <ProfileCard />
          <div className="flex flex-wrap gap-3">
            <Link to="/#catalogo" className="vv-btn vv-btn-primary">{t('account.goShop')}</Link>
            <button type="button" onClick={() => signOut()} className="vv-btn vv-btn-ghost">{t('account.signOut')}</button>
          </div>
        </>
      )}
    </div>
  )
}
