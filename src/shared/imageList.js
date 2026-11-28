// Operaciones puras sobre la lista de fotos de un producto. La primera foto es la portada
// (`image_url` = images[0].full lo calcula toPatch).

/** Mueve el elemento `i` una posición (`delta` = -1 | 1). Fuera de rango devuelve la misma lista. */
export function moveItem(list, i, delta) {
  const j = i + delta
  if (i < 0 || i >= list.length || j < 0 || j >= list.length) return list
  const next = [...list]
  const [x] = next.splice(i, 1)
  next.splice(j, 0, x)
  return next
}

/** Lleva el elemento `i` al inicio (portada) sin alterar el orden del resto. */
export function makeCover(list, i) {
  if (i <= 0 || i >= list.length) return list
  return [list[i], ...list.slice(0, i), ...list.slice(i + 1)]
}

export function removeAt(list, i) {
  return list.filter((_, j) => j !== i)
}

/** Archivos de Storage de cada foto (`full` + `thumb` webp). */
export function storagePathsOf(images = []) {
  return (images ?? []).filter((img) => img?.path).flatMap((img) => [`${img.path}-full.webp`, `${img.path}-thumb.webp`])
}

/** Fotos que estaban en `before` y ya no están en `after` (comparando por `path`). */
export function removedImages(before = [], after = []) {
  const keep = new Set((after ?? []).map((img) => img?.path).filter(Boolean))
  return (before ?? []).filter((img) => img?.path && !keep.has(img.path))
}

/** Une listas de fotos sin repetir `path`. */
export function appendUnique(list = [], extra = []) {
  const seen = new Set((list ?? []).map((img) => img?.path))
  return [...(list ?? []), ...(extra ?? []).filter((img) => !seen.has(img?.path) && seen.add(img?.path))]
}
