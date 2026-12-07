// Productos relacionados en la ficha: complementarios (elegidos en la base) y "También te podría interesar".

export const RECOMMENDATION_COUNT = 4

const byNewest = (a, b) => String(b.published_at ?? '').localeCompare(String(a.published_at ?? ''))

/** Complementos válidos del producto: publicados y con stock, en el orden configurado, sin repetir ni a sí mismo. */
export function complementaryFor(product, products) {
  const ids = product?.complementary_product_ids ?? []
  if (!ids.length) return []
  const byId = new Map(products.filter((p) => p.id).map((p) => [p.id, p]))
  const seen = new Set()
  const out = []
  for (const id of ids) {
    const p = byId.get(id)
    if (!p || seen.has(id) || p.code === product.code) continue
    seen.add(id)
    if (p.status === 'published' && Number(p.stock) > 0) out.push(p)
  }
  return out
}

/**
 * Recomendaciones: publicados, sin el actual ni los complementarios ya mostrados.
 * Primero la misma categoría (más nuevos primero) y se completa con el resto del catálogo.
 */
export function recommendationsFor(product, products, { exclude = [], count = RECOMMENDATION_COUNT } = {}) {
  const skip = new Set([product.code, ...exclude.map((p) => p.code)])
  const pool = products.filter((p) => p.status === 'published' && !skip.has(p.code))
  const same = pool.filter((p) => p.category === product.category).sort(byNewest)
  const others = pool.filter((p) => p.category !== product.category).sort(byNewest)
  return [...same, ...others].slice(0, count)
}
