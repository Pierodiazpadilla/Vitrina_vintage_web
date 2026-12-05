// Agrupa las fotos del catálogo en productos. Spec §6 fileGrouping.
//
// Reglas (estrictas, para no mezclar álbumes distintos):
// 1. Solo se agrupan fotos de la MISMA subcarpeta con el MISMO identificador base; lo que cambia es un
//    sufijo explícito de vista/cara: "(16)a" / "(16)b" / "(16)a1", "album_a" / "album_b", "album1a" / "album1b".
//    "(1)" y "(2)" son productos distintos aunque compartan prefijo, categoría o título.
// 2. El cruce entre carpetas solo existe contra las carpetas de descuento (_ 35__ DESC): una foto ahí se une
//    al grupo con el mismo nombre base de UNA sola carpeta normal; si hay 0 o varios candidatos, queda sola.
// 3. Freno OCR (splitByBanner): dentro de un grupo, fotos con banner legible y código o precio distinto
//    se separan en productos independientes. Las fotos sin banner (interiores) se pegan a su portada.
import { metaFromPath } from './catalogRules.js'

const IMAGE_EXT = /\.(jpe?g|png|webp)$/i

function fileNameOf(path) {
  const parts = String(path).split(/[\\/]/)
  return parts[parts.length - 1]
}

function dirOf(path) {
  const parts = String(path).split(/[\\/]/)
  return parts.slice(0, -1).join('/')
}

function stripExtensions(name) {
  let out = name
  while (IMAGE_EXT.test(out)) out = out.replace(IMAGE_EXT, '')
  return out
}

/**
 * Identificador base + sufijo de vista.
 *   "VITRINAdblic (16)a.jpg"  → { key: 'vitrinadblic (16)', photoIndex: 'a' }
 *   "VITRINAfut (16)a1.jpg"   → { key: 'vitrinafut (16)',   photoIndex: 'a1' }
 *   "Mundial USA_b.jpg"       → { key: 'mundial usa',       photoIndex: 'b' }
 *   "mundial1a.jpg"           → { key: 'mundial1',          photoIndex: 'a' }
 * @returns {{ key: string, photoIndex: string | null }}
 */
export function normalizeBaseName(filename) {
  const base = stripExtensions(fileNameOf(filename)).toLowerCase().replace(/\s+/g, ' ').trim()
  const paren = base.match(/^(.*\(\d+(?:\.\d+)?\))\s*([a-z0-9]{1,4})?$/)
  if (paren) return { key: paren[1], photoIndex: paren[2] ?? null }
  const sep = base.match(/^(.+?)\s*[_-]\s*([a-z]\d{0,2})$/)
  if (sep) return { key: sep[1], photoIndex: sep[2] }
  const digitLetter = base.match(/^(.*\d)([a-z])$/)
  if (digitLetter) return { key: digitLetter[1], photoIndex: digitLetter[2] }
  return { key: base, photoIndex: null }
}

/** "vitrinavarlicm (10)" → "varlicm" */
export function prefixOf(key) {
  const match = String(key).toLowerCase().match(/^vitrina([a-z]+)\s*\(/)
  return match ? match[1] : ''
}

/** Foto principal (sin sufijo) primero, luego alfanumérico. No muta la entrada. */
export function sortPhotos(items) {
  return [...items].sort((a, b) => {
    if (a.photoIndex === b.photoIndex) return 0
    if (a.photoIndex == null) return -1
    if (b.photoIndex == null) return 1
    return a.photoIndex.localeCompare(b.photoIndex, 'es', { numeric: true })
  })
}

const isDiscountPath = (relPath) => metaFromPath(relPath).discountPercent > 0

function finish(g) {
  const files = sortPhotos(g.files)
  return { ...g, files, relPaths: files.flatMap((f) => f.copies).sort() }
}

function addFile(group, file) {
  const same = group.files.find((x) => x.md5 === file.md5)
  if (same) same.copies = [...new Set([...same.copies, ...file.copies])]
  else group.files.push(file)
}

/**
 * @param {{ relPath: string, md5: string, absPath?: string }[]} files
 * @returns {{ key, base, prefix, dir, crossFolder: boolean, relPaths: string[],
 *   files: { relPath, md5, photoIndex, copies: string[], discount: boolean }[] }[]}
 *   key = "<subcarpeta>/<base>"; files sin duplicados por MD5 (copies guarda todas las rutas).
 */
export function groupCatalogFiles(files) {
  const groups = new Map()
  for (const f of files) {
    const { key: base, photoIndex } = normalizeBaseName(f.relPath)
    const dir = dirOf(f.relPath)
    const key = dir ? `${dir}/${base}` : base
    if (!groups.has(key)) groups.set(key, { key, base, prefix: prefixOf(base), dir, crossFolder: false, files: [] })
    addFile(groups.get(key), { ...f, photoIndex, copies: [f.relPath], discount: isDiscountPath(f.relPath) })
  }

  // Cruce solo contra carpetas de descuento, y solo con un único candidato.
  const all = [...groups.values()]
  const normal = all.filter((g) => !g.files.every((f) => f.discount))
  for (const g of all) {
    if (!g.files.every((f) => f.discount)) continue
    const twins = normal.filter((n) => n.base === g.base)
    if (twins.length !== 1) continue
    const twin = twins[0]
    for (const f of g.files) addFile(twin, f)
    twin.crossFolder = true
    groups.delete(g.key)
  }

  return [...groups.values()].map(finish).sort((a, b) => a.key.localeCompare(b.key, 'es', { numeric: true }))
}

const hasBanner = (p) => p != null && (p.code != null || p.price != null)

function conflicts(a, b) {
  const pa = a.parsed
  const pb = b.parsed
  if (pa.code && pb.code && String(pa.code).toUpperCase() !== String(pb.code).toUpperCase()) return true
  // Precio distinto separa, salvo entre la foto de la carpeta de descuento y su gemela (mismo código):
  // ahí el banner puede mostrar el precio rebajado.
  if (pa.price != null && pb.price != null && Number(pa.price) !== Number(pb.price)) {
    const discountPair = a.file.discount !== b.file.discount && pa.code && pb.code
    if (!discountPair) return true
  }
  return false
}

const commonPrefix = (a = '', b = '') => {
  let n = 0
  while (n < a.length && n < b.length && a[n] === b[n]) n++
  return n
}

/**
 * Freno de seguridad por OCR. `parsed[i]` es parseBanner de `group.files[i]` (o null si no se leyó).
 * @returns {{ group, indexes: number[] }[]}  un subgrupo por producto; indexes apunta a group.files
 */
export function splitByBanner(group, parsed) {
  const items = group.files.map((file, i) => ({ file, i, parsed: parsed[i] ?? null }))
  const anchors = items.filter((it) => hasBanner(it.parsed))
  const clusters = []
  for (const a of anchors) {
    const target = clusters.find((c) => c.anchors.every((x) => !conflicts(x, a)))
    if (target) target.anchors.push(a)
    else clusters.push({ anchors: [a], members: [] })
  }
  if (clusters.length <= 1) return [{ group, indexes: items.map((it) => it.i) }]

  for (const a of anchors) clusters.find((c) => c.anchors.includes(a)).members.push(a)
  for (const it of items) {
    if (hasBanner(it.parsed)) continue
    // Interior sin banner → con la portada de su misma cara ("a1" va con "a"); si no, con la primera.
    let best = clusters[0]
    let bestLen = 0
    for (const c of clusters) {
      for (const a of c.anchors) {
        const len = commonPrefix(it.file.photoIndex ?? '', a.file.photoIndex ?? '')
        if (len > bestLen) {
          best = c
          bestLen = len
        }
      }
    }
    best.members.push(it)
  }

  return clusters.map((c, n) => {
    const members = c.members.sort((x, y) => x.i - y.i)
    const files = members.map((m) => m.file)
    const suffix = c.anchors[0].file.photoIndex ?? 'main'
    return {
      group: finish({ ...group, key: n === 0 ? group.key : `${group.key}#${suffix}`, files, crossFolder: group.crossFolder }),
      indexes: members.map((m) => m.i),
    }
  })
}
