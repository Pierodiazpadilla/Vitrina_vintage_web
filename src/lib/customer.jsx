// Cuenta de cliente en la tienda pública (Fase 4): registro, inicio de sesión, perfil (customer_profiles),
// cupones para miembros y validación de cupones (RPC validate_coupon). La RLS es la protección real.
// supabase-js se carga en un chunk aparte (igual que el catálogo): no entra en el bundle inicial.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { normalizeValidation } from '../shared/coupons.js'
import { NAME_MAX, PHONE_MAX } from '../shared/customers.js'

/** Errores de Supabase Auth → claves de i18n. */
const AUTH_ERRORS = [
  [/invalid login credentials/i, 'account.err.credentials'],
  [/email not confirmed/i, 'account.err.unconfirmed'],
  [/already registered|already been registered|user_already_exists/i, 'account.err.exists'],
  [/signups? not allowed|signup is disabled/i, 'account.err.signupDisabled'],
  [/password/i, 'account.err.password'],
  [/rate limit|too many/i, 'account.err.rateLimit'],
]

export function authErrorKey(error) {
  const msg = `${error?.code ?? ''} ${error?.message ?? ''}`
  return AUTH_ERRORS.find(([re]) => re.test(msg))?.[1] ?? 'account.err.generic'
}

const clean = (s, max) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max)

/** Lo que va a customer_profiles desde el formulario (o desde los metadatos del registro). */
export function profileFields({ fullName, phone, acceptsMarketing }) {
  return {
    full_name: clean(fullName, NAME_MAX),
    phone: clean(phone, PHONE_MAX) || null,
    accepts_marketing: acceptsMarketing !== false,
  }
}

const MEMBER_COUPON_COLUMNS = 'id, code, description_es, description_en, discount_type, discount_value, min_purchase_pen, expires_at, requires_login'

/** Operaciones de la cuenta sobre un cliente de supabase-js. */
export function createCustomerApi(client) {
  return {
    getSession: async () => (await client.auth.getSession()).data.session ?? null,
    onChange: (cb) => {
      const { data } = client.auth.onAuthStateChange((_event, session) => cb(session))
      return () => data?.subscription?.unsubscribe()
    },

    async signIn(email, password) {
      const { error } = await client.auth.signInWithPassword({ email: String(email).trim().toLowerCase(), password })
      return error ? authErrorKey(error) : null
    },

    /**
     * Registra al cliente. El perfil lo crea el trigger handle_new_customer con estos metadatos
     * (así funciona aunque haya que confirmar el correo antes de tener sesión).
     * @returns {{ error: string|null, needsConfirmation: boolean }}
     */
    async signUp({ fullName, email, password, phone, acceptsMarketing }) {
      const fields = profileFields({ fullName, phone, acceptsMarketing })
      const origin = globalThis.window?.location?.origin
      const { data, error } = await client.auth.signUp({
        email: String(email).trim().toLowerCase(),
        password,
        options: {
          // localhost hoy, el dominio oficial mañana: siempre vuelve al sitio desde el que se registró
          ...(origin ? { emailRedirectTo: origin } : {}),
          data: { full_name: fields.full_name, phone: fields.phone ?? '', accepts_marketing: fields.accepts_marketing },
        },
      })
      if (error) return { error: authErrorKey(error), needsConfirmation: false }
      return { error: null, needsConfirmation: !data?.session }
    },

    signOut: () => client.auth.signOut(),

    /** Perfil del cliente; si falta (cuenta creada antes del trigger), se crea con los metadatos del registro. */
    async getProfile(user) {
      const { data, error } = await client.from('customer_profiles').select('*').eq('user_id', user.id).maybeSingle()
      if (error) throw new Error(error.message)
      if (data) return data
      const meta = user.user_metadata ?? {}
      if (!String(meta.full_name ?? '').trim() || !user.email) return null
      const row = {
        user_id: user.id,
        email: user.email.toLowerCase(),
        ...profileFields({ fullName: meta.full_name, phone: meta.phone, acceptsMarketing: meta.accepts_marketing }),
      }
      const inserted = await client.from('customer_profiles').insert(row).select('*').single()
      if (inserted.error) throw new Error(inserted.error.message)
      return inserted.data
    },

    async updateProfile(userId, form) {
      const { data, error } = await client.from('customer_profiles').update(profileFields(form)).eq('user_id', userId).select('*').single()
      if (error) throw new Error(error.message)
      return data
    },

    /** La RLS solo devuelve los activos, vigentes y visibles para miembros. */
    async listMemberCoupons() {
      const { data, error } = await client.from('coupons').select(MEMBER_COUPON_COLUMNS).order('created_at', { ascending: false })
      if (error) throw new Error(error.message)
      return data ?? []
    },

    async validateCoupon(code, subtotalPen) {
      const { data, error } = await client.rpc('validate_coupon', { p_code: code, p_subtotal_pen: subtotalPen })
      if (error) throw new Error(error.message)
      return normalizeValidation(data)
    },
  }
}

const unconfigured = async () => { throw new Error('Supabase no está configurado') }

/** Sesión fija sin red (pruebas y modo fixtures). */
export function staticCustomer(overrides = {}) {
  return {
    status: 'anon',
    user: null,
    profile: null,
    signIn: async () => 'account.err.generic',
    signUp: async () => ({ error: 'account.err.generic', needsConfirmation: false }),
    signOut: async () => {},
    updateProfile: unconfigured,
    listMemberCoupons: async () => [],
    validateCoupon: async () => ({ valid: false, reason: 'not_found' }),
    refreshProfile: async () => {},
    ...overrides,
  }
}

const CustomerContext = createContext(staticCustomer())

function LiveCustomer({ client: injected, children }) {
  const [api, setApi] = useState(null)
  const [state, setState] = useState({ status: 'loading', user: null, profile: null })

  useEffect(() => {
    let alive = true
    const load = injected !== undefined ? Promise.resolve(injected) : import('./supabase.js').then((m) => m.supabase)
    load.then((client) => {
      if (!alive) return
      if (!client) return setState({ status: 'unconfigured', user: null, profile: null })
      setApi(createCustomerApi(client))
    }, () => alive && setState({ status: 'unconfigured', user: null, profile: null }))
    return () => {
      alive = false
    }
  }, [injected])

  useEffect(() => {
    if (!api) return undefined
    let alive = true
    let seq = 0
    const apply = async (session) => {
      const mine = ++seq
      if (!session?.user) {
        if (alive) setState({ status: 'anon', user: null, profile: null })
        return
      }
      setState((s) => ({ status: 'signed-in', user: session.user, profile: s.user?.id === session.user.id ? s.profile : null }))
      const profile = await api.getProfile(session.user).catch(() => null)
      if (alive && mine === seq) setState({ status: 'signed-in', user: session.user, profile })
    }
    api.getSession().then(apply, () => alive && setState({ status: 'anon', user: null, profile: null }))
    const off = api.onChange((session) => {
      // supabase-js pide no esperar otras llamadas dentro del callback
      setTimeout(() => alive && apply(session), 0)
    })
    return () => {
      alive = false
      off()
    }
  }, [api])

  const refreshProfile = useCallback(async () => {
    if (!api || !state.user) return
    const profile = await api.getProfile(state.user)
    setState((s) => ({ ...s, profile }))
  }, [api, state.user])

  const value = useMemo(() => {
    if (!api) return staticCustomer({ status: state.status })
    return {
      ...state,
      signIn: api.signIn,
      signUp: api.signUp,
      signOut: api.signOut,
      listMemberCoupons: api.listMemberCoupons,
      validateCoupon: api.validateCoupon,
      refreshProfile,
      updateProfile: async (form) => {
        const profile = await api.updateProfile(state.user.id, form)
        setState((s) => ({ ...s, profile }))
        return profile
      },
    }
  }, [api, state, refreshProfile])

  return <CustomerContext.Provider value={value}>{children}</CustomerContext.Provider>
}

/** `value` inyecta una sesión fija (pruebas) sin tocar Supabase; `client` inyecta un cliente falso. */
export function CustomerProvider({ value, client, children }) {
  if (value) return <CustomerContext.Provider value={value}>{children}</CustomerContext.Provider>
  return <LiveCustomer client={client}>{children}</LiveCustomer>
}

/** { status: 'loading'|'anon'|'signed-in'|'unconfigured', user, profile, signIn, signUp, signOut, ... } */
export const useCustomer = () => useContext(CustomerContext)
