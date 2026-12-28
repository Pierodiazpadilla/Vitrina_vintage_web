// Aviso de que el gestor de /admin cambió categorías o filtros: los proveedores de la tienda vuelven a leer la base
// sin recargar la página. Las otras pestañas abiertas se enteran por el evento "storage" del caché.
import { useEffect } from 'react'
import { safeStorage } from './storage.js'

const listeners = new Set()

export const notifyTaxonomyChanged = () => listeners.forEach((fn) => fn())

/** Llama a `refetch` tras un cambio en esta pestaña, y a `apply(datos)` cuando otra pestaña renovó el caché. */
export function useTaxonomyRefresh(cacheKey, refetch, apply) {
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key !== cacheKey || !e.newValue) return
      apply(safeStorage.get(cacheKey, []))
    }
    listeners.add(refetch)
    window.addEventListener('storage', onStorage)
    return () => {
      listeners.delete(refetch)
      window.removeEventListener('storage', onStorage)
    }
  }, [cacheKey, refetch, apply])
}
