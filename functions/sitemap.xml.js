// /sitemap.xml: portada, políticas y los productos publicados, leídos en vivo de Supabase.
// Sin variables o con Supabase caído sale igual un XML válido, solo con las páginas fijas y sin guardarse en caché.
import { sitemapXml } from '../src/shared/seo.js'
import { publishedProducts } from './_lib/catalog.js'

export async function onRequest({ env }) {
  const products = await publishedProducts(env)
  return new Response(sitemapXml(products ?? []), {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': products ? 'public, max-age=3600' : 'no-store',
    },
  })
}
