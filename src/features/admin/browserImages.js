// Conversión a webp y MD5 en el navegador (canvas + spark-md5). Solo se carga en el panel.
import SparkMD5 from 'spark-md5'

export const FULL_MAX = 1200
export const THUMB_MAX = 480

/** Tamaño que entra en un cuadrado de `max` sin agrandar. */
export function fitWithin(w, h, max) {
  const k = Math.min(1, max / Math.max(w, h))
  return { w: Math.round(w * k), h: Math.round(h * k) }
}

const encode = (canvas, type, quality) =>
  new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob ?? null), type, quality)
    } catch {
      resolve(null)
    }
  })

/**
 * webp si el navegador sabe crearlo; si no (Safari antiguo devuelve PNG o nada), JPEG.
 * Nunca devuelve un PNG enorme rotulado como webp.
 */
async function toBlob(canvas, quality) {
  const webp = await encode(canvas, 'image/webp', quality)
  if (webp && (!webp.type || webp.type === 'image/webp')) return webp
  const jpeg = await encode(canvas, 'image/jpeg', Math.min(0.9, quality + 0.05))
  if (jpeg) return jpeg
  throw new Error('El navegador no pudo convertir la foto. Prueba con otro navegador (Chrome o Safari actualizado).')
}

const HEIC = /\.(heic|heif)$/i
const isHeic = (file) => /image\/hei[cf]/i.test(file?.type ?? '') || HEIC.test(file?.name ?? '')

/** Lectura con <img> (último recurso: Safari abre HEIC así aunque createImageBitmap falle). */
function loadWithImg(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => resolve({ source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => URL.revokeObjectURL(url) })
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('img no pudo leer el archivo'))
    }
    img.src = url
  })
}

const fromBitmap = (bitmap) => ({ source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close?.() })

/** Mensaje claro cuando ningún método pudo abrir la foto. */
export function decodeErrorMessage(file) {
  const name = file?.name ? `«${file.name}»` : 'la foto'
  if (isHeic(file)) {
    return `No se pudo leer ${name}: este navegador no abre fotos HEIC del iPhone. ` +
      'Súbela desde Safari en el iPhone, o en el iPhone elige Ajustes › Cámara › Formatos › "Más compatible" (JPG).'
  }
  return `No se pudo leer ${name}: el archivo está dañado o su formato no es compatible. Usa una foto JPG, PNG o WEBP.`
}

/**
 * @param {Blob} file
 * @param {{ createImageBitmap?: Function, loadImage?: Function, createCanvas?: (w, h) => HTMLCanvasElement }} env
 *   inyectable en pruebas
 * @returns {Promise<{ source: CanvasImageSource, width: number, height: number, close: () => void }>}
 */
export async function decodeImage(file, env = {}) {
  const attempts = env.createImageBitmap
    ? [async (f) => fromBitmap(await env.createImageBitmap(f))]
    : [
        async (f) => fromBitmap(await createImageBitmap(f, { imageOrientation: 'from-image' })),
        async (f) => fromBitmap(await createImageBitmap(f)), // Safari sin soporte de opciones
      ]
  attempts.push(env.loadImage ?? (typeof Image !== 'undefined' ? loadWithImg : null))
  for (const attempt of attempts.filter(Boolean)) {
    try {
      const out = await attempt(file)
      if (out?.width > 0 && out?.height > 0) return out
      out?.close?.()
    } catch {
      // siguiente método
    }
  }
  throw new Error(decodeErrorMessage(file))
}

/**
 * @param {Blob} file
 * @param {{ createImageBitmap?: Function, loadImage?: Function, createCanvas?: (w, h) => HTMLCanvasElement }} env  inyectable en pruebas
 * @param {{ fullMax?: number, fullQuality?: number }} [options]  lado mayor de la versión grande (banners usan más que productos)
 *   fullQuality: calidad de esa versión (las láminas con texto fino usan más)
 */
export async function toWebpVariants(file, env = {}, { fullMax = FULL_MAX, fullQuality = 0.8 } = {}) {
  const makeCanvas = env.createCanvas ?? ((w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }))
  const image = await decodeImage(file, env)
  try {
    const render = async (max, quality) => {
      const size = fitWithin(image.width, image.height, max)
      const canvas = makeCanvas(size.w, size.h)
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('El navegador no pudo procesar la foto (sin memoria). Cierra otras pestañas y vuelve a intentar.')
      ctx.drawImage(image.source, 0, 0, size.w, size.h)
      return { blob: await toBlob(canvas, quality), ...size }
    }
    const full = await render(fullMax, fullQuality)
    const thumb = await render(THUMB_MAX, 0.75)
    return { full: full.blob, thumb: thumb.blob, w: full.w, h: full.h }
  } finally {
    image.close()
  }
}

export async function md5OfFile(file) {
  const buffer = await file.arrayBuffer()
  return SparkMD5.ArrayBuffer.hash(buffer)
}
