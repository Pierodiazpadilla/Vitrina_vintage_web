// Sesión del admin con Supabase Auth. "admin" = `public.is_admin()` (fila en `admin_users`), la misma
// regla que usan las políticas RLS; la RLS sigue siendo la protección real.
import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase.js'

const ERRORS = {
  'Invalid login credentials': 'Correo o contraseña incorrectos.',
  'Email not confirmed': 'Confirma tu correo antes de entrar.',
}

export function useAdminSessionState(client = supabase) {
  const [state, setState] = useState({ status: client ? 'loading' : 'unconfigured', user: null })
  // Descarta respuestas de is_admin() que lleguen después de un cambio de sesión más nuevo.
  const seq = useRef(0)

  const check = useCallback(async (session) => {
    const mine = ++seq.current
    if (!session?.user) {
      setState({ status: 'anon', user: null })
      return
    }
    const { data, error } = await client.rpc('is_admin')
    if (mine !== seq.current) return
    if (!error && data === true) {
      setState({ status: 'admin', user: session.user })
      return
    }
    // Cliente registrado (o la verificación falló: fail-closed). No entra al panel, pero conserva
    // su sesión de la tienda: el guard lo manda a "/" sin cerrar sesión.
    setState({ status: 'not-admin', user: session.user })
  }, [client])

  useEffect(() => {
    if (!client) return undefined
    let alive = true
    client.auth.getSession().then(({ data }) => alive && check(data.session))
    const { data: sub } = client.auth.onAuthStateChange((_event, session) => {
      // supabase-js pide no llamar a la API dentro del callback (puede trabarse): se difiere un tick
      setTimeout(() => alive && check(session), 0)
    })
    return () => {
      alive = false
      sub?.subscription?.unsubscribe()
    }
  }, [client, check])

  const signIn = useCallback(async (email, password) => {
    const { error } = await client.auth.signInWithPassword({ email: email.trim(), password })
    if (error) return ERRORS[error.message] ?? error.message
    return null
  }, [client])

  const signOut = useCallback(() => client.auth.signOut(), [client])

  return useMemo(() => ({ ...state, signIn, signOut }), [state, signIn, signOut])
}

const SessionContext = createContext(null)

function LiveSession({ client, children }) {
  const live = useAdminSessionState(client)
  return createElement(SessionContext.Provider, { value: live }, children)
}

/** `value` inyecta una sesión fija (pruebas) sin tocar Supabase. */
export function AdminSessionProvider({ client = supabase, value, children }) {
  if (value) return createElement(SessionContext.Provider, { value }, children)
  return createElement(LiveSession, { client }, children)
}

/** { status: 'loading'|'anon'|'not-admin'|'admin'|'unconfigured', user, signIn, signOut } */
export function useAdminSession() {
  const ctx = useContext(SessionContext)
  if (!ctx) throw new Error('useAdminSession debe usarse dentro de <AdminSessionProvider>')
  return ctx
}
