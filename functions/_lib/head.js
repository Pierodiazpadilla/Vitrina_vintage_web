// Escribe los metadatos de una página en el HTML inicial (index.html) con HTMLRewriter, para quien no ejecuta
// JavaScript: OAI-SearchBot, WhatsApp, Facebook… La web los mantiene al día después (src/lib/useHead.js).
import { JSON_LD_ID, SERVER_HEAD_ATTR, jsonLdText } from '../../src/shared/seo.js'

const set = (attr, value) => ({ element: (el) => { el.setAttribute(attr, value) } })

/** ¿Es la página de la tienda? (no un error ni otro tipo de archivo) */
const isPage = (res) => res.status === 200 && (res.headers.get('content-type') ?? '').includes('text/html')

export function withHead(response, head) {
  if (!isPage(response)) return response
  const rewriter = new HTMLRewriter()
    .on('html', set(SERVER_HEAD_ATTR, 'server'))
    .on('title', { element: (el) => { el.setInnerContent(head.title) } })
    .on('meta[name="description"]', set('content', head.description))
    .on('meta[property="og:title"]', set('content', head.title))
    .on('meta[property="og:description"]', set('content', head.description))
    .on('meta[property="og:url"]', set('content', head.url))
    .on('meta[property="og:image"]', set('content', head.image))
    .on('meta[property="og:type"]', set('content', head.type))
    .on('meta[name="twitter:title"]', set('content', head.title))
    .on('meta[name="twitter:description"]', set('content', head.description))
    .on('link[rel="canonical"]', set('href', head.url))
  if (head.jsonLd) {
    const script = `<script type="application/ld+json" id="${JSON_LD_ID}">${jsonLdText(head.jsonLd)}</script>`
    rewriter.on('head', { element: (el) => { el.append(script, { html: true }) } })
  }
  const page = new Response(response.body, response)
  // El ETag es el de index.html, igual para todos los productos: un 304 dejaría precios viejos en el navegador.
  page.headers.delete('etag')
  page.headers.delete('last-modified')
  return rewriter.transform(page)
}

/** index.html sin condiciones: con un If-None-Match viejo llegaría un 304 sin cuerpo que reescribir. */
export function nextPage({ request, next }) {
  const headers = new Headers(request.headers)
  headers.delete('if-none-match')
  headers.delete('if-modified-since')
  return next(new Request(request.url, { method: request.method, headers }))
}
