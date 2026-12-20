// Cuenta de cliente en la tienda pública (Fase 4): registro, inicio de sesión, perfil (customer_profiles),
// cupones para miembros y validación de cupones (RPC validate_coupon). La RLS es la protección real.
// supabase-js se carga en un chunk aparte (igual que el catálogo): no entra en el bundle inicial.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { normalizeValidation } from '../shared/coupons.js'
import { NAME_MAX, PHONE_MAX, cleanAlias } from '../shared/customers.js'
import { cleanDocument } from '../shared/document.js'

/** Errores de Supabase Auth → claves de i18n. */
const AUTH_ERRORS = [
  [/invalid login credentials/i, 'account.err.credentials'],
  [/email not confirmed/i, 'account.err.unconfirmed'],
  [/already registered|already been registered|user_already_exists/i, 'account.err.exists'],
  [/signups? not allowed|signup is disabled/i, 'account.err.signupDisabled'],
  [/same_password|different from the old/i, 'account.err.samePassword'],
  [/password/i, 'account.err.password'],
  [/rate limit|too many/i, 'account.err.rateLimit'],
]

export function authErrorKey(error) {
  const msg = `${error?.code ?? ''} ${error?.message ?? ''}`
  return AUTH_ERRORS.find(([re]) => re.test(msg))?.[1] ?? 'account.err.generic'
}

const clean = (s, max) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max)

/**
 * Lo que va a customer_profiles desde el formulario (o desde los metadatos del registro).
 * Publicidad = consentimiento expreso (Ley N° 29733): solo `true` explícito la activa.
 */
export function profileFields({ fullName, phone, acceptsMarketing }) {
  return {
    full_name: clean(fullName, NAME_MAX),
    phone: clean(phone, PHONE_MAX) || null,
    accepts_marketing: acceptsMarketing === true,
  }
}

/** Documento del perfil (opcional): completo o nada. */
export function documentFields(form) {
  const d = cleanDocument(form)
  return {
    document_type: d.documentType || null,
    document_type_other: d.documentTypeOther || null,
    document_number: (d.documentType && d.documentNumber) || null,
  }
}

/** URL a la que vuelve Google OAuth (siempre /cuenta del sitio actual). */
export const oauthRedirect = () => {
  const origin = globalThis.window?.location?.origin
  return origin ? `${origin}/cuenta` : undefined
}

const MEMBER_COUPON_COLUMNS = 'id, code, description_es, description_en, discount_type, discount_value, min_purchase_pen, expires_at, requires_login'

/** Lo que muestra "Mis pedidos" (sin los datos internos de la pasarela). */
const ORDER_COLUMNS = 'id, order_code, status, created_at, delivery_method, delivery_details, items, currency, subtotal_pen, shipping_pen, discount_pen, total_pen, total_charged, coupon_code'
const ORDERS_MAX = 50

const ADDRESS_COLUMNS = 'id, label, destination, courier, delivery_mode, meeting_point, department, province, district, agency, address, address_number, address_unit, reference, postal_code, country_code, city, dni, is_default'

/** ¿La cuenta entra con correo y contraseña? (las que solo usan Google no tienen contraseña que cambiar). */
export const hasPassword = (user) => Boolean(
  user?.identities?.some((i) => i.provider === 'email') || user?.app_metadata?.providers?.includes('email'),
)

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
    async signUp({ fullName, email, password, phone, acceptsMarketing, acceptsTerms }) {
      // Sin aceptar Términos / Políticas / Cookies no se crea la cuenta (el formulario ya lo bloquea).
      if (acceptsTerms !== true) return { error: 'account.err.terms', needsConfirmation: false }
      const fields = profileFields({ fullName, phone, acceptsMarketing })
      const origin = globalThis.window?.location?.origin
      const { data, error } = await client.auth.signUp({
        email: String(email).trim().toLowerCase(),
        password,
        options: {
          // localhost hoy, el dominio oficial mañana: siempre vuelve al sitio desde el que se registró
          ...(origin ? { emailRedirectTo: origin } : {}),
          // accepted_terms: el trigger handle_new_customer registra fecha y versión con la hora del servidor
          data: { full_name: fields.full_name, phone: fields.phone ?? '', accepts_marketing: fields.accepts_marketing, accepted_terms: true },
        },
      })
      if (error) return { error: authErrorKey(error), needsConfirmation: false }
      return { error: null, needsConfirmation: !data?.session }
    },

    signOut: () => client.auth.signOut(),

    /** Inicia el flujo de Google (redirige fuera del sitio y vuelve a /cuenta). */
    async signInWithGoogle() {
      const redirectTo = oauthRedirect()
      const { error } = await client.auth.signInWithOAuth({ provider: 'google', options: redirectTo ? { redirectTo } : {} })
      return error ? authErrorKey(error) : null
    },

    /** ¿Google está habilitado en Supabase Auth? (ajustes públicos; si no responde, no se muestra el botón). */
    async googleEnabled() {
      const url = client.supabaseUrl
      const key = client.supabaseKey
      if (!url || !key || typeof fetch !== 'function') return false
      try {
        const res = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } })
        if (!res.ok) return false
        return (await res.json())?.external?.google === true
      } catch {
        return false
      }
    },

    /**
     * Paso de confirmación legal (primer ingreso con Google o cuentas sin aceptación registrada).
     * La fecha y la versión las fija el servidor (RPC accept_customer_terms); si no hay perfil, lo crea.
     */
    async acceptTerms({ acceptsMarketing, fullName, phone }) {
      const { data, error } = await client.rpc('accept_customer_terms', {
        p_accepts_marketing: acceptsMarketing === true,
        p_full_name: clean(fullName, NAME_MAX) || null,
        p_phone: clean(phone, PHONE_MAX) || null,
      })
      if (error) throw new Error(error.message)
      return Array.isArray(data) ? data[0] ?? null : data
    },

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
      const { data, error } = await client.from('customer_profiles').update({ ...profileFields(form), alias: cleanAlias(form.alias), ...documentFields(form) }).eq('user_id', userId).select('*').single()
      if (error) throw new Error(error.message)
      return data
    },

    /** Cambia la contraseña; antes comprueba la actual (una sesión abierta en otro equipo no basta). */
    async changePassword(email, current, next) {
      const check = await client.auth.signInWithPassword({ email, password: current })
      if (check.error) {
        const key = authErrorKey(check.error)
        return key === 'account.err.credentials' ? 'account.err.currentPassword' : key
      }
      const { error } = await client.auth.updateUser({ password: next })
      return error ? authErrorKey(error) : null
    },

    /** Pedidos de la cuenta, del más nuevo al más antiguo. El filtro importa: un admin ve todos por RLS. */
    async listOrders(userId) {
      const { data, error } = await client.from('orders').select(ORDER_COLUMNS).eq('user_id', userId)
        .order('created_at', { ascending: false }).limit(ORDERS_MAX)
      if (error) throw new Error(error.message)
      return data ?? []
    },

    /** Direcciones guardadas: la predeterminada primero, luego las más recientes. */
    async listAddresses(userId) {
      const { data, error } = await client.from('customer_addresses').select(ADDRESS_COLUMNS).eq('user_id', userId)
        .order('is_default', { ascending: false }).order('created_at', { ascending: false })
      if (error) throw new Error(error.message)
      return data ?? []
    },

    /** Crea (sin id) o edita una dirección. El trigger de la base deja una sola predeterminada. */
    async saveAddress(userId, row, id = null) {
      const table = client.from('customer_addresses')
      const { error } = await (id
        ? table.update(row).eq('id', id).eq('user_id', userId)
        : table.insert({ ...row, user_id: userId }))
      if (error) throw new Error(error.message)
    },

    async setDefaultAddress(userId, id) {
      const { error } = await client.from('customer_addresses').update({ is_default: true }).eq('id', id).eq('user_id', userId)
      if (error) throw new Error(error.message)
    },

    async deleteAddress(userId, id) {
      const { error } = await client.from('customer_addresses').delete().eq('id', id).eq('user_id', userId)
      if (error) throw new Error(error.message)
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

const emptyList = async () => []

/** Sesión fija sin red (pruebas). */
export function staticCustomer(overrides = {}) {
  return {
    status: 'anon',
    user: null,
    profile: null,
    signIn: async () => 'account.err.generic',
    profileReady: true,
    signUp: async () => ({ error: 'account.err.generic', needsConfirmation: false }),
    signOut: async () => {},
    signInWithGoogle: async () => 'account.err.generic',
    googleEnabled: async () => false,
    acceptTerms: unconfigured,
    updateProfile: unconfigured,
    listMemberCoupons: emptyList,
    changePassword: async () => 'account.err.generic',
    listOrders: emptyList,
    listAddresses: emptyList,
    saveAddress: unconfigured,
    setDefaultAddress: unconfigured,
    deleteAddress: unconfigured,
    validateCoupon: async () => ({ valid: false, reason: 'not_found' }),
    refreshProfile: async () => {},
    ...overrides,
  }
}

const CustomerContext = createContext(staticCustomer())

function LiveCustomer({ client: injected, children }) {
  const [api, setApi] = useState(null)
  // profileReady: ya se consultó el perfil (evita mostrar el paso legal mientras carga)
  const [state, setState] = useState({ status: 'loading', user: null, profile: null, profileReady: false })

  useEffect(() => {
    let alive = true
    const load = injected !== undefined ? Promise.resolve(injected) : import('./supabase.js').then((m) => m.supabase)
    load.then((client) => {
      if (!alive) return
      if (!client) return setState({ status: 'unconfigured', user: null, profile: null, profileReady: true })
      setApi(createCustomerApi(client))
    }, () => alive && setState({ status: 'unconfigured', user: null, profile: null, profileReady: true }))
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
        if (alive) setState({ status: 'anon', user: null, profile: null, profileReady: true })
        return
      }
      setState((s) => {
        const same = s.user?.id === session.user.id
        return { status: 'signed-in', user: session.user, profile: same ? s.profile : null, profileReady: same && s.profileReady }
      })
      const profile = await api.getProfile(session.user).catch(() => null)
      if (alive && mine === seq) setState({ status: 'signed-in', user: session.user, profile, profileReady: true })
    }
    api.getSession().then(apply, () => alive && setState({ status: 'anon', user: null, profile: null, profileReady: true }))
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
      signInWithGoogle: api.signInWithGoogle,
      googleEnabled: api.googleEnabled,
      acceptTerms: async (form) => {
        const profile = await api.acceptTerms(form)
        setState((s) => ({ ...s, profile, profileReady: true }))
        return profile
      },
      listMemberCoupons: api.listMemberCoupons,
      changePassword: api.changePassword,
      listOrders: api.listOrders,
      listAddresses: api.listAddresses,
      saveAddress: api.saveAddress,
      setDefaultAddress: api.setDefaultAddress,
      deleteAddress: api.deleteAddress,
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

/**
 * { status: 'loading'|'anon'|'signed-in'|'unconfigured', user, profile, profileReady, signIn, signUp, signOut,
 *   signInWithGoogle, googleEnabled, acceptTerms, ... }
 */
export const useCustomer = () => useContext(CustomerContext)
