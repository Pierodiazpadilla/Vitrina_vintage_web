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

/** Bordes laterales cuando el flyer no cubre el ancho (la imagen nunca se recorta). */
export const BANNER_EDGE_STYLES = ['blur', 'solid']
export const DEFAULT_EDGE_STYLE = 'blur'
export const edgeStyleOf = (banner) => (BANNER_EDGE_STYLES.includes(banner?.edge_style) ? banner.edge_style : DEFAULT_EDGE_STYLE)
