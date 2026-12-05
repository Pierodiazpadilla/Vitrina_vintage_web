// Copiar texto al portapapeles (códigos de cupón, lista de correos).
/** Copia al portapapeles; sin API (http, navegadores viejos) usa un textarea temporal. */
export async function copyText(text) {
  try {
    if (globalThis.navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // cae al método antiguo
  }
  try {
    const el = document.createElement('textarea')
    el.value = text
    el.setAttribute('readonly', '')
    el.style.position = 'fixed'
    el.style.opacity = '0'
    document.body.appendChild(el)
    el.select()
    const ok = document.execCommand?.('copy') ?? false
    el.remove()
    return ok
  } catch {
    return false
  }
}
