// Chrome a veces deja una foto recibida por HTTP/3 "cargada" (complete, naturalWidth) pero decodificada en blanco,
// y la guarda así en memoria: ni repintar, ni recargar, ni otro <img> con la misma URL la recupera. Otra URL, sí.

export const MAX_RETRIES = 2
const SIDE = 4

/** ¿La foto ya cargada se dibuja totalmente transparente? Requiere crossOrigin; ante la duda, false. */
export async function isBlank(img) {
  try {
    await img.decode?.() // fuera del hilo principal: el dibujo de abajo ya la encuentra decodificada
    const canvas = document.createElement('canvas')
    canvas.width = SIDE
    canvas.height = SIDE
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    ctx.drawImage(img, 0, 0, SIDE, SIDE)
    const { data } = ctx.getImageData(0, 0, SIDE, SIDE)
    for (let i = 3; i < data.length; i += 4) if (data[i]) return false
    return true
  } catch {
    return false
  }
}

/** La misma foto con otra URL, para que el navegador la vuelva a pedir. */
export function retryUrl(url, n) {
  return n && url ? `${url}${url.includes('?') ? '&' : '?'}r=${n}` : url
}
