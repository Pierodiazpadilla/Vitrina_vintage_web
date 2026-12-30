// Título, descripción, Open Graph, canonical y JSON-LD de la página; al salir vuelven los de antes.
// En /p/:code y /politicas el HTML puede llegar ya con los suyos desde functions/ (SERVER_HEAD_ATTR en <html>):
// en ese caso, al salir se vuelve a los de la portada.
import { useEffect } from 'react'
import { BASE_HEAD, JSON_LD_ID, SERVER_HEAD_ATTR, jsonLdText } from '../shared/seo.js'

const META = [
  ['name', 'description', 'description'],
  ['property', 'og:title', 'title'],
  ['property', 'og:description', 'description'],
  ['property', 'og:url', 'url'],
  ['property', 'og:image', 'image'],
  ['property', 'og:type', 'type'],
  ['name', 'twitter:title', 'title'],
  ['name', 'twitter:description', 'description'],
]

function make(tag, attrs) {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v)
  return document.head.appendChild(el)
}

/** Crea, actualiza o (sin valor) quita un elemento del <head>. */
function put(selector, tag, identity, attr, value) {
  const el = document.head.querySelector(selector)
  if (value == null) el?.remove()
  else (el ?? make(tag, identity)).setAttribute(attr, value)
}

function apply(head) {
  document.title = head.title
  for (const [attr, name, key] of META) put(`meta[${attr}="${name}"]`, 'meta', { [attr]: name }, 'content', head[key])
  put('link[rel="canonical"]', 'link', { rel: 'canonical' }, 'href', head.url)
  document.getElementById(JSON_LD_ID)?.remove()
  if (head.jsonLd) make('script', { type: 'application/ld+json', id: JSON_LD_ID }).textContent = jsonLdText(head.jsonLd)
}

/** Lo que hay ahora, para restaurarlo. El JSON-LD no se guarda: solo hay una ficha a la vez. */
function current() {
  const root = document.documentElement
  if (root.hasAttribute(SERVER_HEAD_ATTR)) {
    root.removeAttribute(SERVER_HEAD_ATTR)
    return BASE_HEAD
  }
  const head = {}
  for (const [attr, name, key] of META) {
    head[key] = document.head.querySelector(`meta[${attr}="${name}"]`)?.getAttribute('content')
  }
  return { ...head, title: document.title, jsonLd: null }
}

/** @param {object} head  { title, description, url, image, type, jsonLd } (shared/seo.js) */
export function useHead(head) {
  const key = JSON.stringify(head)
  useEffect(() => {
    const prev = current()
    apply(JSON.parse(key))
    return () => apply(prev)
  }, [key])
}
