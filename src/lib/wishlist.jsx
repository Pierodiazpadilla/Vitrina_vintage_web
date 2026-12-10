// Favoritos (⭐): persistencia híbrida.
// · Invitado (sin sesión): ids de producto en localStorage (GUEST_WISHLIST_KEY).
// · Con cuenta (correo o Google): public.wishlist_items (RLS: cada cliente solo ve/crea/borra lo suyo).
//   Al entrar, los favoritos de invitado se fusionan en la cuenta (on conflict do nothing) y solo entonces se
//   limpia el caché de invitado. Cerrar sesión no toca la lista guardada en la cuenta.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { safeStorage } from './storage.js'
import { useCustomer } from './customer.jsx'

export const GUEST_WISHLIST_KEY = 'vv:wishlist:guest:v1'

const isId = (v) => typeof v === 'string' && v.trim() !== ''
const unique = (ids) => [...new Set(ids.filter(isId))]

export function loadGuestIds() {
  const saved = safeStorage.get(GUEST_WISHLIST_KEY, [])
  return Array.isArray(saved) ? unique(saved) : []
}
const saveGuestIds = (ids) => safeStorage.set(GUEST_WISHLIST_KEY, unique(ids))
const clearGuestIds = () => safeStorage.remove(GUEST_WISHLIST_KEY)

/** Operaciones sobre public.wishlist_items con un cliente de supabase-js. */
export function createWishlistApi(client) {
  return {
    /** ids de producto de la cuenta, del más reciente al más antiguo. */
    async list(userId) {
      const { data, error } = await client
        .from('wishlist_items')
        .select('product_id, created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
      if (error) throw new Error(error.message)
      return unique((data ?? []).map((r) => r.product_id))
    },
    async add(userId, productId) {
      return this.merge(userId, [productId])
    },
    /** Inserta varios sin duplicar (on conflict (user_id, product_id) do nothing). */
    async merge(userId, productIds) {
      const rows = unique(productIds).map((product_id) => ({ user_id: userId, product_id }))
      if (!rows.length) return
      const { error } = await client
        .from('wishlist_items')
        .upsert(rows, { onConflict: 'user_id,product_id', ignoreDuplicates: true })
      if (error) throw new Error(error.message)
    },
    async remove(userId, productId) {
      const { error } = await client.from('wishlist_items').delete().eq('user_id', userId).eq('product_id', productId)
      if (error) throw new Error(error.message)
    },
  }
}

const WishlistContext = createContext(null)

/**
 * @param {{ api?: object|null }} props  undefined = Supabase real (carga perezosa); null = sin servidor
 *   (pruebas / modo fixtures: también con sesión se guarda como invitado); objeto = API falsa (pruebas).
 */
export function WishlistProvider({ api: injected, children }) {
  const { status, user } = useCustomer()
  const [api, setApi] = useState(injected === undefined ? null : injected)
  const [ids, setIds] = useState(loadGuestIds)
  const [syncing, setSyncing] = useState(false)
  const idsRef = useRef(ids)
  idsRef.current = ids
  const userId = status === 'signed-in' ? user?.id ?? null : null
  const remote = Boolean(api && userId)

  useEffect(() => {
    if (injected !== undefined) return setApi(injected)
    let alive = true
    import('./supabase.js').then(
      (m) => alive && setApi(m.supabase ? createWishlistApi(m.supabase) : null),
      () => {},
    )
    return () => {
      alive = false
    }
  }, [injected])

  // Cambio de sesión: con cuenta, fusiona lo de invitado y lee la lista; sin cuenta, vuelve a la de invitado.
  useEffect(() => {
    if (!remote) {
      setIds(loadGuestIds())
      return undefined
    }
    let alive = true
    setSyncing(true)
    ;(async () => {
      const guest = loadGuestIds()
      if (guest.length) {
        try {
          await api.merge(userId, guest)
          clearGuestIds() // solo el caché temporal de invitado; la cuenta conserva todo
        } catch {
          // sin red: se queda en el navegador y se reintenta en el próximo ingreso
        }
      }
      try {
        const list = await api.list(userId)
        if (alive) setIds(unique([...list, ...loadGuestIds()]))
      } catch {
        if (alive) setIds(loadGuestIds())
      } finally {
        if (alive) setSyncing(false)
      }
    })()
    return () => {
      alive = false
    }
  }, [api, userId, remote])

  const has = useCallback((productId) => ids.includes(productId), [ids])

  /** Marca o desmarca. Con cuenta escribe en Supabase (optimista: si falla, se revierte). */
  const toggle = useCallback(async (productId) => {
    if (!isId(productId)) return false
    const wasOn = idsRef.current.includes(productId)
    const next = wasOn ? idsRef.current.filter((id) => id !== productId) : [productId, ...idsRef.current]
    idsRef.current = next
    setIds(next)
    if (!remote) {
      saveGuestIds(next)
      return !wasOn
    }
    try {
      if (wasOn) await api.remove(userId, productId)
      else await api.add(userId, productId)
    } catch {
      const back = wasOn ? [productId, ...idsRef.current] : idsRef.current.filter((id) => id !== productId)
      idsRef.current = back
      setIds(back)
      return wasOn
    }
    return !wasOn
  }, [api, remote, userId])

  const value = useMemo(() => ({ ids, has, toggle, syncing, synced: remote }), [ids, has, toggle, syncing, remote])
  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>
}

export function useWishlist() {
  const ctx = useContext(WishlistContext)
  if (!ctx) throw new Error('useWishlist debe usarse dentro de <WishlistProvider>')
  return ctx
}

/** Cantidad para el contador: solo los que siguen en el catálogo (mientras carga, todos los guardados). */
export function useFavoriteCount(products) {
  const { ids } = useWishlist()
  return products.length ? favoriteProducts(ids, products).length : ids.length
}

/** Productos favoritos presentes en el catálogo público, en el orden de la lista (más reciente primero). */
export function favoriteProducts(ids, products) {
  const byId = new Map(products.map((p) => [p.id, p]))
  return ids.map((id) => byId.get(id)).filter(Boolean)
}
