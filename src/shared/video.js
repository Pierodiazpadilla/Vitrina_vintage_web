// Enlace opcional "Ver video" de una publicación (products.video_url).
// Misma regla que products_video_url_check: solo http(s) y sin espacios; nunca javascript: ni otros esquemas.
const HTTP_RE = /^https?:\/\/\S+$/i

export const VIDEO_URL_ERROR = 'El enlace de video debe empezar con http:// o https://'

/** Texto del formulario → lo que se guarda: vacío o solo espacios = null. */
export const cleanVideoUrl = (raw) => String(raw ?? '').trim() || null

/** URL lista para usar en un enlace, o null si falta o no es http(s) válida. */
export function safeVideoUrl(raw) {
  const url = cleanVideoUrl(raw)
  if (!url || !HTTP_RE.test(url)) return null
  try {
    return new URL(url).hostname ? url : null
  } catch {
    return null
  }
}

/** ¿Hay algo escrito que no sirve como enlace? (vacío es válido: el campo es opcional) */
export const isBadVideoUrl = (raw) => cleanVideoUrl(raw) !== null && safeVideoUrl(raw) === null

const PLATFORMS = [
  ['Instagram', ['instagram.com', 'instagr.am']],
  ['Facebook', ['facebook.com', 'fb.watch', 'fb.com', 'fb.me']],
  ['TikTok', ['tiktok.com']],
  ['YouTube', ['youtube.com', 'youtu.be', 'youtube-nocookie.com']],
]

/** Plataforma según el dominio (con subdominios: www., m., vm.…), o null si es otra. */
export function videoPlatform(url) {
  const safe = safeVideoUrl(url)
  if (!safe) return null
  const host = new URL(safe).hostname.toLowerCase()
  return PLATFORMS.find(([, domains]) => domains.some((d) => host === d || host.endsWith(`.${d}`)))?.[0] ?? null
}
