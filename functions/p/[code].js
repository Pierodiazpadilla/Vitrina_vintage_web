// /p/:code con título, descripción, Open Graph, canonical y JSON-LD del producto ya en el HTML.
// Si el código no existe o Supabase falla, sale la página normal y la web resuelve sola.
import { productHead } from '../../src/shared/seo.js'
import { productByCode } from '../_lib/catalog.js'
import { nextPage, withHead } from '../_lib/head.js'

/** El código tal como va en la URL: algunos llevan espacios o paréntesis. */
function codeFrom(url) {
  try {
    return decodeURIComponent(new URL(url).pathname.split('/')[2] ?? '')
  } catch {
    return ''
  }
}

export async function onRequest(context) {
  const { request, env, next } = context
  if (!['GET', 'HEAD'].includes(request.method)) return next()
  const [page, product] = await Promise.all([nextPage(context), productByCode(env, codeFrom(request.url))])
  if (!product) return page
  let head
  try {
    head = productHead(product)
  } catch (e) {
    console.warn(`functions/p: ${e.message}`)
    return page
  }
  return withHead(page, head)
}
