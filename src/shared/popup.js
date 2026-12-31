// Reglas puras del anuncio emergente de la portada (tabla public.site_popups).
import { normalizeLink } from './banners.js'

/** Medida para el diseñador y esquina que debe quedar libre para la ×. */
export const POPUP_SIZE = { w: 800, h: 1000 }
export const POPUP_CLOSE_ZONE = 72
export const POPUP_FREQUENCIES = ['session', 'daily', 'always']
export const DEFAULT_POPUP_FREQUENCY = 'session'
export const POPUP_ALT_MAX = 200

const time = (value) => (value ? new Date(value).getTime() : NaN)

/** 'inactive' | 'scheduled' (aún no empieza) | 'expired' | 'live' */
export function popupStatus(popup, now = Date.now()) {
  if (!popup?.is_active) return 'inactive'
  if (time(popup.starts_at) > now) return 'scheduled'
  if (time(popup.ends_at) <= now) return 'expired'
  return 'live'
}

/** Día local del visitante ("2026-12-31"), para la frecuencia diaria. */
export function dayKey(now = new Date()) {
  const two = (n) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`
}

/** Fecha de la base ↔ <input type="datetime-local"> (hora del equipo). */
export function toLocalInput(iso) {
  const d = new Date(iso ?? NaN)
  if (Number.isNaN(d.getTime())) return ''
  return `${dayKey(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

function fromLocalInput(value) {
  if (!value) return null
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) throw new Error('admin.popup.err.date')
  return d.toISOString()
}

/** Limpia y valida el formulario; solo toca lo que trae. Lanza Error (clave de i18n, o el mensaje de normalizeLink). */
export function toPopupPatch(form) {
  const patch = {}
  if ('alt_text' in form) patch.alt_text = String(form.alt_text ?? '').trim().slice(0, POPUP_ALT_MAX) || null
  if ('link_url' in form) patch.link_url = normalizeLink(form.link_url)
  if ('frequency' in form) patch.frequency = POPUP_FREQUENCIES.includes(form.frequency) ? form.frequency : DEFAULT_POPUP_FREQUENCY
  if ('is_active' in form) patch.is_active = !!form.is_active
  for (const k of ['starts_at', 'ends_at']) if (k in form) patch[k] = fromLocalInput(form[k])
  if (patch.starts_at && patch.ends_at && time(patch.ends_at) <= time(patch.starts_at)) throw new Error('admin.popup.err.dates')
  return patch
}
