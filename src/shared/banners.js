// Reglas puras de los banners promocionales (tabla public.banners).

/**
 * Enlace del banner: vacío → null; ruta interna (/…) o http(s)://; "www.x" → https://www.x.
 * Cualquier otra cosa (javascript:, data:, //host) lanza un Error con mensaje para el formulario.
 */
export function normalizeLink(raw) {
  const url = String(raw ?? '').trim()
  if (!url) return null
  if (url.startsWith('/') && !url.startsWith('//')) return url
  if (/^https?:\/\/[^\s/]+\.[^\s]+$/i.test(url)) return url
  if (/^www\.[^\s]+\.[^\s]+$/i.test(url)) return `https://${url}`
  throw new Error('El enlace debe empezar con / (página de la tienda) o con https://')
}

export const isInternalLink = (url) => typeof url === 'string' && url.startsWith('/') && !url.startsWith('//')

/** Banners visibles en la tienda, en su orden. */
export function activeBanners(list = []) {
  return (Array.isArray(list) ? list : [])
    .filter((b) => b && b.is_active && b.image_url)
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || String(a.created_at ?? '').localeCompare(String(b.created_at ?? '')))
}

/** Reasigna sort_order 0..n-1 según la posición. */
export function withSortOrder(list) {
  return list.map((b, i) => ({ ...b, sort_order: i }))
}

/** Solo las filas cuyo sort_order cambió entre `before` y `after` (para mandar el mínimo de updates). */
export function changedOrder(before, after) {
  const prev = new Map(before.map((b) => [b.id, b.sort_order]))
  return after.filter((b) => prev.get(b.id) !== b.sort_order).map((b) => ({ id: b.id, sort_order: b.sort_order }))
}

/** Ruta dentro del bucket a partir de la URL pública de Supabase Storage (null si no es de ese bucket). */
export function storagePathFromUrl(url, bucket) {
  const marker = `/storage/v1/object/public/${bucket}/`
  const at = String(url ?? '').indexOf(marker)
  if (at < 0) return null
  return decodeURIComponent(String(url).slice(at + marker.length).split('?')[0])
}

/**
 * Aviso suave para el formulario: el enlace lleva a una copia vieja de la tienda ('old': vercel.app, localhost) o a la
 * propia tienda con el dominio escrito ('own': se abriría en otra pestaña). `path` es la ruta interna equivalente.
 * @returns {{ kind: 'old'|'own', path: string } | null}
 */
export function linkHint(raw) {
  const text = String(raw ?? '').trim()
  if (!text || text.startsWith('/')) return null
  let url
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`)
  } catch {
    return null
  }
  const host = url.hostname
  const kind = /(^|\.)vercel\.app$|^localhost$|^127\.0\.0\.1$/.test(host) ? 'old' : /^(www\.)?vitrinavintage\.com$/.test(host) ? 'own' : null
  return kind && { kind, path: `${url.pathname.replace(/^\/+/, '/')}${url.search}${url.hash}` }
}

/** Medida para el diseñador en modo "cover" y zona central que se ve en celular y PC (lo de fuera puede recortarse). */
export const BANNER_SIZE = { w: 1920, h: 1080 }
export const BANNER_SAFE = { w: 1180, h: 830 }

/** Zona segura de un banner de 1920×1080 en un marco de proporción `frame` (ancho/alto): % del ancho y alto del marco. */
export function safeZoneIn(frame) {
  const image = BANNER_SIZE.w / BANNER_SIZE.h
  const width = (BANNER_SAFE.w / BANNER_SIZE.w) * Math.max(1, image / frame) * 100
  const height = (BANNER_SAFE.h / BANNER_SIZE.h) * Math.max(1, frame / image) * 100
  return { width: Math.min(100, width), height: Math.min(100, height) }
}

/** Título y subtítulo sobre la imagen (true salvo que se apague en /admin). */
export const showsText = (banner) => banner?.show_text !== false

/**
 * Cómo ocupa la imagen el marco: "blur" y "solid" la muestran entera y rellenan lo que sobra (difuminado o azul
 * marino); "cover" llena el marco y recorta los bordes.
 */
export const BANNER_EDGE_STYLES = ['blur', 'solid', 'cover']
export const DEFAULT_EDGE_STYLE = 'blur'
export const edgeStyleOf = (banner) => (BANNER_EDGE_STYLES.includes(banner?.edge_style) ? banner.edge_style : DEFAULT_EDGE_STYLE)
