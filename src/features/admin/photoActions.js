// Fotos de productos ya creados (edición y revisión rápida): subir más y leer por OCR una foto subida.

/** ¿Parece una foto? (iPhone/Android a veces mandan `type` vacío: se mira también la extensión). */
export const isImageFile = (f) => String(f?.type ?? '').startsWith('image/') || /\.(jpe?g|png|webp|gif|heic|heif|avif)$/i.test(f?.name ?? '')

/**
 * Sube fotos nuevas en .webp a Storage; quedan en el formulario hasta guardar/aprobar.
 * Nunca falla en silencio: si no hay ninguna foto válida, lanza un Error con el motivo.
 * @param {File[] | FileList} fileList
 */
export async function uploadExtra(api, code, fileList, onProgress) {
  // Copia síncrona, antes de cualquier await: una FileList de <input> se vacía cuando se limpia el input.
  const all = Array.from(fileList ?? [])
  const files = all.filter(isImageFile)
  if (!files.length) {
    throw new Error(all.length
      ? `«${all[0].name}» no es una imagen. Elige una foto JPG, PNG o WEBP.`
      : 'No llegó ninguna foto. Vuelve a elegirla.')
  }
  const { md5OfFile } = await import('./browserImages.js')
  const items = []
  for (const file of files) items.push({ file, md5: await md5OfFile(file) })
  const images = await api.uploadImages(code, items, onProgress)
  return { images, md5s: items.map((i) => i.md5) }
}

/** OCR en el navegador de una foto ya subida; si falla, el borrador sale vacío (el código lo pone la base). */
export async function ocrOfUploaded(image) {
  try {
    const browserOcr = await import('./browserOcr.js')
    const blob = await (await fetch(image.full)).blob()
    return [await browserOcr.read(blob)]
  } catch (e) {
    console.warn('OCR de la foto separada falló:', e.message)
    return []
  }
}

/** Misma lista de fotos (mismo orden y mismos archivos). */
export const sameImages = (a = [], b = []) =>
  (a ?? []).length === (b ?? []).length && (a ?? []).every((img, i) => img?.path === b[i]?.path)
