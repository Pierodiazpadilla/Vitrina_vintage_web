// Fotos de productos ya creados (edición y revisión rápida): subir más y leer por OCR una foto subida.

/** Sube fotos nuevas en .webp a Storage; quedan en el formulario hasta guardar/aprobar. */
export async function uploadExtra(api, code, fileList, onProgress) {
  const { md5OfFile } = await import('./browserImages.js')
  const files = [...fileList].filter((f) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic)$/i.test(f.name))
  const items = []
  for (const file of files) items.push({ file, md5: await md5OfFile(file) })
  const images = items.length ? await api.uploadImages(code, items, onProgress) : []
  return { images, md5s: items.map((i) => i.md5) }
}

/** OCR en el navegador de una foto ya subida; si falla, el borrador sale vacío (código TMP-). */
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
