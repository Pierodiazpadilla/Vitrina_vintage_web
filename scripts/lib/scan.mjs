// Escaneo de raw-catalog/: MD5 por archivo y agrupación estricta por subcarpeta + nombre base (spec §7 pasos 1–3).
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { groupCatalogFiles } from '../../src/shared/fileGrouping.js'
import { isIgnoredPath } from '../../src/shared/catalogRules.js'

const IMAGE = /\.(jpe?g|png)$/i

export function md5File(path) {
  return new Promise((resolve, reject) => {
    const hash = createHash('md5')
    createReadStream(path)
      .on('data', (chunk) => hash.update(chunk))
      .on('error', reject)
      .on('end', () => resolve(hash.digest('hex')))
  })
}

async function walk(dir, rel = '') {
  const out = []
  const entries = await readdir(dir, { withFileTypes: true })
  for (const e of entries) {
    // Los zip de Google Drive en Windows traen nombres en NFD: se guardan en NFC.
    const name = e.name.normalize('NFC')
    const relPath = rel ? `${rel}/${name}` : name
    const absPath = join(dir, e.name)
    if (e.isDirectory()) out.push(...(await walk(absPath, relPath)))
    else if (IMAGE.test(name)) out.push({ absPath, relPath })
  }
  return out
}

/**
 * La carpeta descargada suele venir anidada (raw-catalog/<zip>/<Catálogo>/...): baja mientras haya
 * una sola subcarpeta y ningún archivo.
 */
export async function findCatalogRoot(dir) {
  let current = dir
  for (;;) {
    const entries = await readdir(current, { withFileTypes: true })
    const dirs = entries.filter((e) => e.isDirectory())
    const files = entries.filter((e) => e.isFile() && !e.name.startsWith('.'))
    if (dirs.length !== 1 || files.length > 0) return current
    current = join(current, dirs[0].name)
  }
}

/**
 * Agrupación estricta (ver src/shared/fileGrouping.js): misma subcarpeta + mismo identificador base;
 * el único cruce entre carpetas es contra la carpeta de descuento.
 * @returns {Promise<ReturnType<typeof groupCatalogFiles>>}  files con absPath, md5, photoIndex, copies
 */
export async function scanCatalog(root) {
  const all = (await walk(root)).filter((f) => !isIgnoredPath(f.relPath))
  const withHash = []
  for (const f of all) withHash.push({ ...f, md5: await md5File(f.absPath) })
  return groupCatalogFiles(withHash)
}
