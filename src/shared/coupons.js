// Cupones de descuento (Fase 4). La validación real vive en la base: public.validate_coupon (supabase/schema.sql).
// Aquí, las mismas reglas en JS puro para: recalcular el descuento al instante cuando cambia la lista,
// traducir los motivos de rechazo y validar el formulario del panel.
import { round2 } from './pricing.js'

export const COUPON_TYPES = ['percentage', 'fixed_pen']
/** Mismo check que coupons.code en la base. */
export const COUPON_CODE_RE = /^[A-Z0-9_-]{3,32}$/
export const COUPON_REASONS = ['not_found', 'expired', 'exhausted', 'login_required', 'min_purchase']
export const DESCRIPTION_MAX = 200

/** MAYÚSCULAS y sin espacios (igual que el trigger normalize_coupon_code). */
export const normalizeCode = (code) => String(code ?? '').replace(/\s+/g, '').toUpperCase()

const num = (v) => (v == null || v === '' ? NaN : Number(v))

/**
 * Descuento en soles para un subtotal, sin pasarse del subtotal.
 * @param {{ discount_type: string, discount_value: number|string }} coupon
 */
export function computeDiscount(coupon, subtotalPen) {
  const sub = Math.max(0, round2(Number(subtotalPen) || 0))
  const value = num(coupon?.discount_value)
  if (!(value > 0) || sub === 0) return 0
  const raw = coupon.discount_type === 'percentage' ? round2((sub * value) / 100) : round2(value)
  return Math.min(raw, sub)
}

/**
 * Reglas de validate_coupon sobre una fila de coupons (para pruebas y para revalidar en el navegador).
 * @returns {{ valid: true, code, discount_type, discount_value, discount_pen, min_purchase_pen, description_es, description_en }
 *          | { valid: false, reason: string, min_purchase_pen?: number }}
 */
export function evaluateCoupon(coupon, { subtotalPen = 0, loggedIn = false, now = new Date() } = {}) {
  if (!coupon || coupon.is_active !== true) return { valid: false, reason: 'not_found' }
  if (coupon.expires_at && new Date(coupon.expires_at).getTime() <= new Date(now).getTime()) {
    return { valid: false, reason: 'expired' }
  }
  if (coupon.max_uses != null && Number(coupon.used_count ?? 0) >= Number(coupon.max_uses)) {
    return { valid: false, reason: 'exhausted' }
  }
  if (coupon.requires_login !== false && !loggedIn) return { valid: false, reason: 'login_required' }
  const min = Number(coupon.min_purchase_pen) || 0
  const sub = Math.max(0, round2(Number(subtotalPen) || 0))
  if (sub < min) return { valid: false, reason: 'min_purchase', min_purchase_pen: min }
  return {
    valid: true,
    code: normalizeCode(coupon.code),
    discount_type: coupon.discount_type,
    discount_value: Number(coupon.discount_value),
    discount_pen: computeDiscount(coupon, sub),
    min_purchase_pen: min,
    description_es: coupon.description_es,
    description_en: coupon.description_en ?? null,
  }
}

/**
 * Cupón ya validado por el servidor + subtotal actual → descuento a aplicar o motivo por el que dejó de valer.
 * Sirve para que el total cambie al instante al editar la lista (el servidor revalida después).
 */
export function applyValidated(result, subtotalPen) {
  if (!result?.valid) return { valid: false, reason: result?.reason ?? 'not_found', min_purchase_pen: result?.min_purchase_pen }
  const min = Number(result.min_purchase_pen) || 0
  if (round2(Number(subtotalPen) || 0) < min) return { valid: false, reason: 'min_purchase', min_purchase_pen: min }
  return { ...result, discount_pen: computeDiscount(result, subtotalPen) }
}

/** Normaliza la respuesta del RPC (numeric puede llegar como texto). */
export function normalizeValidation(data) {
  if (!data || typeof data !== 'object') return { valid: false, reason: 'not_found' }
  if (data.valid !== true) {
    const reason = COUPON_REASONS.includes(data.reason) ? data.reason : 'not_found'
    const out = { valid: false, reason }
    if (data.min_purchase_pen != null) out.min_purchase_pen = Number(data.min_purchase_pen)
    return out
  }
  return {
    valid: true,
    code: normalizeCode(data.code),
    discount_type: data.discount_type,
    discount_value: Number(data.discount_value),
    discount_pen: Number(data.discount_pen),
    min_purchase_pen: Number(data.min_purchase_pen) || 0,
    description_es: data.description_es ?? '',
    description_en: data.description_en ?? null,
  }
}

/** Descripción del cupón en el idioma activo (sin inglés, el español). */
export const couponDescription = (c, lang = 'es') =>
  (lang === 'en' && typeof c?.description_en === 'string' && c.description_en.trim()) ? c.description_en.trim() : (c?.description_es ?? '')

/** "10 %" o "S/ 20.00" (para el panel y la tarjeta de miembros). */
export function couponValueLabel(c, money = (n) => `S/ ${Number(n).toFixed(2)}`) {
  return c.discount_type === 'percentage' ? `${Number(c.discount_value)} %` : money(Number(c.discount_value))
}

/**
 * Formulario del panel → fila de coupons. Devuelve { ok, value } o { ok: false, errors }.
 * `expires_at` llega de un <input type="date"> (YYYY-MM-DD): vence al final de ese día, hora de Lima (UTC−5).
 */
export function parseCouponForm(form, { now = new Date() } = {}) {
  const errors = []
  const code = normalizeCode(form.code)
  if (!COUPON_CODE_RE.test(code)) errors.push('El código debe tener de 3 a 32 letras, números, guiones o guiones bajos.')
  const description_es = String(form.description_es ?? '').trim()
  if (!description_es) errors.push('Escribe la descripción en español.')
  if (description_es.length > DESCRIPTION_MAX) errors.push(`La descripción no puede pasar de ${DESCRIPTION_MAX} caracteres.`)
  const description_en = String(form.description_en ?? '').trim() || null
  if (description_en && description_en.length > DESCRIPTION_MAX) errors.push(`La descripción en inglés no puede pasar de ${DESCRIPTION_MAX} caracteres.`)
  const discount_type = COUPON_TYPES.includes(form.discount_type) ? form.discount_type : null
  if (!discount_type) errors.push('Elige el tipo de descuento.')
  const parseAmount = (v) => num(String(v ?? '').trim().replace(',', '.'))
  const discount_value = round2(parseAmount(form.discount_value))
  if (!(discount_value > 0)) errors.push('El descuento debe ser mayor que 0.')
  else if (discount_type === 'percentage' && discount_value > 100) errors.push('El porcentaje no puede pasar de 100.')
  const minRaw = String(form.min_purchase_pen ?? '').trim()
  const min_purchase_pen = minRaw === '' ? 0 : round2(parseAmount(minRaw))
  if (!(min_purchase_pen >= 0)) errors.push('La compra mínima debe ser 0 o más.')
  const usesRaw = String(form.max_uses ?? '').trim()
  const max_uses = usesRaw === '' ? null : Number(usesRaw)
  if (max_uses !== null && !(Number.isInteger(max_uses) && max_uses > 0)) errors.push('El límite de usos debe ser un número entero mayor que 0 (o vacío).')
  let expires_at = null
  const dateRaw = String(form.expires_at ?? '').trim()
  if (dateRaw) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateRaw) || Number.isNaN(Date.parse(`${dateRaw}T23:59:59-05:00`))) {
      errors.push('La fecha de vencimiento no es válida.')
    } else {
      expires_at = new Date(`${dateRaw}T23:59:59-05:00`).toISOString()
      if (new Date(expires_at) <= new Date(now)) errors.push('La fecha de vencimiento ya pasó.')
    }
  }
  if (errors.length) return { ok: false, errors }
  return {
    ok: true,
    value: {
      code,
      description_es,
      description_en,
      discount_type,
      discount_value,
      min_purchase_pen,
      max_uses,
      expires_at,
      requires_login: form.requires_login !== false,
      show_to_members: form.show_to_members !== false,
      is_active: form.is_active !== false,
    },
  }
}

/** Estado legible de un cupón en el panel. */
export function couponStatus(c, now = new Date()) {
  if (!c.is_active) return 'inactive'
  if (c.expires_at && new Date(c.expires_at) <= new Date(now)) return 'expired'
  if (c.max_uses != null && Number(c.used_count) >= Number(c.max_uses)) return 'exhausted'
  return 'active'
}
