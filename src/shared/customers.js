// Clientes registrados (customer_profiles): búsqueda, correos para campañas y exportación CSV del panel.

export const NAME_MAX = 120
export const PHONE_MAX = 30
export const PASSWORD_MIN = 8
export const ALIAS_MAX = 24

const oneLine = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()

/** Alias listo para guardar: una sola línea, sin espacios de más y con el máximo de la base; vacío = null. */
export const cleanAlias = (value) => Array.from(oneLine(value)).slice(0, ALIAS_MAX).join('').trim() || null

/**
 * Texto del botón de cuenta del header: sin sesión "Invitado"; con sesión, el alias → primer nombre del perfil →
 * primer nombre de los datos de acceso (Google / registro) → correo antes de la @ → "Mi cuenta".
 */
export function getAccountLabel({ user, profile, t }) {
  if (!user) return t('nav.guest')
  return getPlayerName({ user, profile }) || oneLine(user.email).split('@')[0] || t('nav.account')
}

/**
 * Cómo llamar a quien tiene la sesión (saludo de la consola): alias → primer nombre del perfil → primer nombre de los
 * datos de acceso, que cubre el rato en que el perfil aún no carga. Sin sesión, o sin ninguno de esos, '' (el correo no
 * se usa: no es un nombre).
 */
export function getPlayerName({ user, profile }) {
  if (!user) return ''
  const meta = user.user_metadata ?? {}
  const firstName = [profile?.full_name, meta.full_name, meta.name].map((n) => oneLine(n).split(' ')[0]).find(Boolean)
  return cleanAlias(profile?.alias) || firstName || ''
}

/** Busca por nombre, correo o teléfono (sin tildes ni mayúsculas). */
export function filterCustomers(rows, query) {
  const fold = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const q = fold(query).trim()
  if (!q) return rows
  return rows.filter((r) => [r.full_name, r.email, r.phone].some((v) => fold(v).includes(q)))
}

/** Correos únicos (en minúsculas) de quienes aceptan recibir cupones y novedades. */
export function marketingEmails(rows) {
  const seen = new Set()
  for (const r of rows) {
    const email = String(r.email ?? '').trim().toLowerCase()
    if (r.accepts_marketing === true && email) seen.add(email)
  }
  return [...seen]
}

/**
 * Celda CSV: comillas si hace falta y neutraliza fórmulas (=, +, -, @, tab, CR) para que Excel/Sheets
 * no las ejecuten al abrir el archivo.
 */
export function csvCell(value) {
  let s = value == null ? '' : String(value)
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export const CSV_HEADERS = ['Nombre', 'Correo', 'Teléfono', 'Acepta novedades', 'Fecha de registro']

/** Fecha de registro como YYYY-MM-DD en hora de Lima (UTC−5, sin horario de verano). */
export function limaDate(iso) {
  const t = Date.parse(iso)
  if (Number.isNaN(t)) return ''
  return new Date(t - 5 * 3600 * 1000).toISOString().slice(0, 10)
}

/** CSV con BOM (Excel abre bien las tildes) y saltos CRLF. */
export function customersToCsv(rows) {
  const lines = [CSV_HEADERS, ...rows.map((r) => [
    r.full_name,
    r.email,
    r.phone ?? '',
    r.accepts_marketing ? 'Sí' : 'No',
    limaDate(r.created_at),
  ])].map((cells) => cells.map(csvCell).join(','))
  return `﻿${lines.join('\r\n')}\r\n`
}

/** Valida el formulario de registro de la tienda. Devuelve claves de i18n (vacío = listo). */
export function signUpErrors({ fullName, email, password, phone }) {
  const errors = []
  if (!String(fullName ?? '').trim()) errors.push('account.err.name')
  else if (String(fullName).trim().length > NAME_MAX) errors.push('account.err.nameLong')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email ?? '').trim())) errors.push('account.err.email')
  if (String(password ?? '').length < PASSWORD_MIN) errors.push('account.err.password')
  const tel = String(phone ?? '').trim()
  if (tel && (tel.length > PHONE_MAX || !/^[+\d][\d\s()-]*$/.test(tel))) errors.push('account.err.phone')
  return errors
}

/** Consentimientos del registro: aceptar Términos / Políticas / Cookies es obligatorio; publicidad, opcional. */
export function consentErrors({ acceptsTerms }) {
  return acceptsTerms === true ? [] : ['account.err.terms']
}
