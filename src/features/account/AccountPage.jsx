// /cuenta: iniciar sesión / crear cuenta (correo o Google) y, ya dentro, cuatro pestañas:
// Perfil, Mis pedidos, Direcciones y Mis cupones.
// Fase 4: crear la cuenta exige aceptar Políticas, Términos y cookies esenciales; la publicidad es opcional y aparte.
// Si la sesión no tiene aceptación registrada (primer ingreso con Google), se pide ese paso antes de operar.
import { useEffect, useId, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useCustomer } from '../../lib/customer.jsx'
import { useLocale } from '../../lib/locale.jsx'
import { PASSWORD_MIN, NAME_MAX, PHONE_MAX, consentErrors, signUpErrors } from '../../shared/customers.js'
import { needsTermsAcceptance } from '../../shared/legal.js'
import { MarketingCheckbox, TermsCheckbox } from './LegalConsent.jsx'
import AddressesTab from './AddressesTab.jsx'
import CouponsTab from './CouponsTab.jsx'
import OrdersTab from './OrdersTab.jsx'
import ProfileTab from './ProfileTab.jsx'
import { Alert, Field } from './ui.jsx'
import LoadingFace from '../catalog/LoadingFace.jsx'
import { IconGoogle, IconStar } from '../layout/icons.jsx'
import { useCatalog } from '../../lib/catalogContext.jsx'
import { useFavoriteCount } from '../../lib/wishlist.jsx'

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

const TABS = [
  { id: 'perfil', label: 'account.tab.profile', Panel: ProfileTab },
  { id: 'pedidos', label: 'account.tab.orders', Panel: OrdersTab },
  { id: 'direcciones', label: 'account.tab.addresses', Panel: AddressesTab },
  { id: 'cupones', label: 'account.tab.coupons', Panel: CouponsTab },
]

/** Las cuatro secciones de la cuenta. La activa vive en ?tab=, para enlazarla y conservarla al recargar. */
function MemberTabs() {
  const { t } = useLocale()
  const id = useId()
  const [params, setParams] = useSearchParams()
  const refs = useRef({})
  const index = Math.max(0, TABS.findIndex((x) => x.id === params.get('tab')))
  const { id: active, Panel } = TABS[index]
  const select = (next) => setParams(next === TABS[0].id ? {} : { tab: next }, { replace: true, preventScrollReset: true })

  function onKeyDown(e) {
    const to = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: TABS.length - 1 }[e.key]
    if (to === undefined) return
    e.preventDefault()
    const next = TABS[(to + TABS.length) % TABS.length].id
    select(next)
    refs.current[next]?.focus()
  }

  return (
    <div>
      <div role="tablist" aria-label={t('account.sections')} className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4" onKeyDown={onKeyDown}>
        {TABS.map((x) => (
          <button
            key={x.id}
            ref={(el) => { refs.current[x.id] = el }}
            type="button"
            role="tab"
            id={`${id}-${x.id}`}
            aria-selected={x.id === active}
            aria-controls={`${id}-panel`}
            tabIndex={x.id === active ? 0 : -1}
            onClick={() => select(x.id)}
            className={`min-h-[48px] rounded-brand px-2 text-sm font-bold ${x.id === active ? 'bg-navy text-card' : 'bg-card text-navy'}`}
            style={{ border: 'var(--border-hard)', boxShadow: x.id === active ? 'none' : 'var(--shadow-hard-sm)' }}
          >
            {t(x.label)}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${active}`}>
        <Panel />
      </div>
    </div>
  )
}

export default function AccountPage() {
  const { t } = useLocale()
  const { status, profile, profileReady } = useCustomer()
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
      {status === 'signed-in' && profileReady !== false && !gate && <MemberTabs />}
    </div>
  )
}
