// Idiomas extra bajo demanda (botón "+" junto a ES | EN) con Google Translate Element.
// · ES y EN siguen siendo los diccionarios propios (src/shared/i18n): exactos y sin red.
// · Al abrir la web NO se carga nada de Google. El script (translate_a/element.js) se inyecta solo cuando el
//   cliente elige un idioma extra, o al recargar si ya lo había elegido (cookie googtrans de esa elección).
// · Volver a ES / EN borra la cookie googtrans y recarga: la página vuelve a los textos propios sin residuos.
// La barra y los globos de Google se ocultan por CSS (index.css: "Traducción automática").

export const TRANSLATE_SCRIPT_SRC = 'https://translate.google.com/translate_a/element.js?cb=vvGoogleTranslateInit'
export const TRANSLATE_HOST_ID = 'vv-google-translate'

/** Idiomas extra (nombre en su propio idioma: así lo reconoce quien lo habla). */
export const EXTRA_LANGUAGES = [
  { code: 'pt', name: 'Português' },
  { code: 'fr', name: 'Français' },
  { code: 'it', name: 'Italiano' },
  { code: 'de', name: 'Deutsch' },
  { code: 'ja', name: '日本語' },
  { code: 'zh-CN', name: '中文' },
  { code: 'ko', name: '한국어' },
  { code: 'ru', name: 'Русский' },
]
const EXTRA_CODES = EXTRA_LANGUAGES.map((l) => l.code)
export const isExtraLanguage = (code) => EXTRA_CODES.includes(code)

/** Inyectable en pruebas (jsdom no recarga). */
export const translateEnv = {
  reload: () => globalThis.location?.reload(),
  waitMs: 100,
  maxTries: 80, // ~8 s esperando el selector de Google
}

// ───────────────────────── cookie googtrans ─────────────────────────

function cookieDomains() {
  const host = globalThis.location?.hostname ?? ''
  // Google la escribe en el host y en el dominio con punto: hay que limpiar ambas variantes
  return host && host !== 'localhost' && !/^[\d.]+$/.test(host) ? ['', host, `.${host.split('.').slice(-2).join('.')}`] : ['']
}

/** Idioma extra activo según la cookie (null = textos propios). */
export function activeExtraLanguage() {
  const match = globalThis.document?.cookie?.match(/(?:^|;\s*)googtrans=([^;]*)/)
  if (!match) return null
  const target = decodeURIComponent(match[1]).split('/').pop()
  return isExtraLanguage(target) ? target : null
}

export function setTranslateCookie(base, target) {
  for (const domain of cookieDomains()) {
    document.cookie = `googtrans=/${base}/${target}; path=/${domain ? `; domain=${domain}` : ''}`
  }
}

export function clearTranslateCookie() {
  for (const domain of cookieDomains()) {
    document.cookie = `googtrans=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${domain ? `; domain=${domain}` : ''}`
  }
}

// ───────────────────────── script de Google ─────────────────────────

let loading = null
let domPatched = false

/**
 * Google reemplaza los nodos de texto que traduce; cuando React luego quita o inserta junto a esos nodos,
 * el navegador lanza "removeChild/insertBefore: not a child" y la página se rompe (facebook/react#11538).
 * Parche estándar, aplicado SOLO cuando el cliente activa un idioma extra: si el nodo ya no es hijo, se ignora.
 */
export function patchDomForTranslation() {
  if (domPatched || typeof Node === 'undefined') return
  domPatched = true
  const { removeChild, insertBefore } = Node.prototype
  Node.prototype.removeChild = function patchedRemoveChild(child) {
    if (child.parentNode !== this) return child
    return removeChild.call(this, child)
  }
  Node.prototype.insertBefore = function patchedInsertBefore(node, ref) {
    if (ref && ref.parentNode !== this) return insertBefore.call(this, node, null)
    return insertBefore.call(this, node, ref)
  }
}

export const translateScriptLoaded = () =>
  Boolean(globalThis.document?.querySelector(`script[src="${TRANSLATE_SCRIPT_SRC}"]`))

/** Inyecta el script una sola vez; resuelve cuando Google llama al callback. */
export function loadTranslateScript(pageLanguage) {
  if (loading) return loading
  patchDomForTranslation()
  loading = new Promise((resolve) => {
    let host = document.getElementById(TRANSLATE_HOST_ID)
    if (!host) {
      host = document.createElement('div')
      host.id = TRANSLATE_HOST_ID
      host.className = 'notranslate'
      host.setAttribute('aria-hidden', 'true')
      document.body.appendChild(host)
    }
    globalThis.vvGoogleTranslateInit = () => {
      const g = globalThis.google?.translate
      if (g?.TranslateElement) {
        // eslint-disable-next-line no-new
        new g.TranslateElement({ pageLanguage, includedLanguages: EXTRA_CODES.join(','), autoDisplay: false }, TRANSLATE_HOST_ID)
      }
      resolve()
    }
    const script = document.createElement('script')
    script.src = TRANSLATE_SCRIPT_SRC
    script.async = true
    document.body.appendChild(script)
  })
  return loading
}

/** Elige el idioma en el selector oculto de Google (aparece unos instantes después del callback). */
function pickInWidget(target) {
  let tries = 0
  return new Promise((resolve) => {
    const step = () => {
      const combo = document.querySelector(`#${TRANSLATE_HOST_ID} select.goog-te-combo, select.goog-te-combo`)
      if (combo) {
        combo.value = target
        combo.dispatchEvent(new Event('change', { bubbles: true }))
        return resolve(true)
      }
      if (++tries >= translateEnv.maxTries) return resolve(false)
      setTimeout(step, translateEnv.waitMs)
    }
    step()
  })
}

/** Traduce la página al idioma extra `target`, desde el idioma propio `base` (es | en). */
export async function translateTo(target, base) {
  if (!isExtraLanguage(target)) return false
  setTranslateCookie(base, target)
  await loadTranslateScript(base)
  return pickInWidget(target)
}

/** Vuelve a los textos propios: borra la cookie y recarga si Google ya había tocado la página. */
export function restoreNative() {
  const wasTranslated = activeExtraLanguage() != null || translateScriptLoaded()
  clearTranslateCookie()
  if (wasTranslated) translateEnv.reload()
  return wasTranslated
}

/** Solo pruebas: olvida el script inyectado. */
export function resetTranslateForTests() {
  loading = null
  document.querySelectorAll(`script[src="${TRANSLATE_SCRIPT_SRC}"]`).forEach((s) => s.remove())
  document.getElementById(TRANSLATE_HOST_ID)?.remove()
  delete globalThis.vvGoogleTranslateInit
}
