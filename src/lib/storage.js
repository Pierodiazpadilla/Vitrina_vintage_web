// localStorage que nunca rompe la página: navegadores in-app (Instagram/TikTok),
// modo privado o cuota llena simplemente dejan de persistir.
const safe = (area) => ({
  get(key, fallback) {
    try {
      const raw = globalThis[area]?.getItem(key)
      return raw == null ? fallback : JSON.parse(raw)
    } catch {
      return fallback
    }
  },
  set(key, value) {
    try {
      globalThis[area]?.setItem(key, JSON.stringify(value))
    } catch {
      // sin persistencia: la página sigue funcionando en memoria
    }
  },
  remove(key) {
    try {
      globalThis[area]?.removeItem(key)
    } catch {
      // nada que limpiar
    }
  },
})

export const safeStorage = safe('localStorage')
/** Igual, pero solo dura mientras la pestaña está abierta. */
export const safeSession = safe('sessionStorage')
