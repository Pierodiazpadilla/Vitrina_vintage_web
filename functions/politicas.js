// /politicas con su propio título, descripción y canonical en el HTML (index.html trae los de la portada).
import { POLICIES_HEAD } from '../src/shared/seo.js'
import { nextPage, withHead } from './_lib/head.js'

export async function onRequest(context) {
  if (!['GET', 'HEAD'].includes(context.request.method)) return context.next()
  return withHead(await nextPage(context), POLICIES_HEAD)
}
