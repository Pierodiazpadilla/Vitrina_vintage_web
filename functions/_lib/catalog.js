// Lectura del catálogo público desde las Pages Functions: REST de Supabase con la clave anónima (misma RLS que la
// tienda: solo published/sold). Devuelve null si falta una variable o algo falla; nunca lanza.
import { conditionName } from '../../src/shared/condition.js'

const TIMEOUT_MS = 4000
const PAGE = 1000

async function get(env, query, table = 'products') {
  const base = String(env?.VITE_SUPABASE_URL ?? '').replace(/\/+$/, '')
  const key = env?.VITE_SUPABASE_ANON_KEY
  if (!base || !key) {
    console.warn('functions: faltan VITE_SUPABASE_URL o VITE_SUPABASE_ANON_KEY en el entorno de ejecución')
    return null
  }
  try {
    const res = await fetch(`${base}/rest/v1/${table}?${query}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const rows = await res.json()
    if (!Array.isArray(rows)) throw new Error('respuesta inesperada')
    return rows
  } catch (e) {
    console.warn(`functions: no se pudo leer ${table} (${e.message})`)
    return null
  }
}

/** Todos los publicados (de a páginas: la API corta en 1000 filas). */
export async function publishedProducts(env) {
  const all = []
  for (;;) {
    const rows = await get(env, `select=code,status,updated_at,published_at&status=eq.published&order=code.asc&limit=${PAGE}&offset=${all.length}`)
    if (!rows) return null
    all.push(...rows)
    if (rows.length < PAGE) return all
  }
}

const COLUMNS = 'code,title,price,discount_percent,variants,condition,editorial,year,stock,is_preorder,images,status'

/** Un producto visible (publicado o vendido) por su código, o null. */
export async function productByCode(env, code) {
  const wanted = String(code ?? '').trim().toUpperCase()
  if (!wanted || wanted.length > 80) return null
  const [rows, conditions] = await Promise.all([
    get(env, `select=${COLUMNS}&code=eq.${encodeURIComponent(wanted)}&status=in.(published,sold)&limit=1`),
    get(env, 'select=slug,name_es', 'product_conditions'),
  ])
  const product = rows?.[0]
  if (!product) return null
  // products.condition guarda el código de la opción ("como-nuevo"): en los metadatos va su nombre
  return { ...product, condition: conditionName(product.condition, conditions ?? undefined) || null }
}
