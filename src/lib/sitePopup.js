// Anuncio emergente: lectura del activo y registro de "ya visto". Sin caché del anuncio: apagarlo en /admin vale al instante.
import { safeSession, safeStorage } from './storage.js'
import { dayKey } from '../shared/popup.js'

export const POPUP_SEEN_KEY = 'vv:popup-seen:v1'

/** @param {object|null} [client]  sin argumento carga supabase-js en un chunk aparte; null = sin configurar. */
export async function fetchActivePopup(client) {
  if (client === undefined) client = (await import('./supabase.js')).supabase
  if (!client) return null
  const { data, error } = await client.from('site_popups').select('*').eq('is_active', true).limit(1)
  if (error) throw new Error(error.message)
  return data?.[0] ?? null
}

/** ¿Este visitante ya lo vio, según su frecuencia? Otro anuncio (otro id) cuenta como nuevo. */
export function popupSeen({ id, frequency }) {
  if (frequency === 'always') return false
  if (frequency === 'daily') {
    const seen = safeStorage.get(POPUP_SEEN_KEY, null)
    return seen?.id === id && seen.day === dayKey()
  }
  return safeSession.get(POPUP_SEEN_KEY, null) === id
}

export function markPopupSeen({ id, frequency }) {
  if (frequency === 'daily') safeStorage.set(POPUP_SEEN_KEY, { id, day: dayKey() })
  else if (frequency !== 'always') safeSession.set(POPUP_SEEN_KEY, id)
}

/** Carga la imagen y devuelve su proporción (ancho / alto); rechaza si no se puede mostrar. */
export function loadPopupImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => (img.naturalWidth && img.naturalHeight ? resolve(img.naturalWidth / img.naturalHeight) : reject(new Error('imagen vacía')))
    img.onerror = () => reject(new Error('no se pudo cargar la imagen'))
    img.src = url
  })
}
