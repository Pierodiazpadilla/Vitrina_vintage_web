// Separa public/images/portadaconsola.webp en las capas que se mueven en la portada de la consola (ConsoleCover.jsx):
//   portada-vin.webp     Vin recortado; lo que tapaba el título se prolonga hacia abajo para que no asome un corte al subir
//   portada-titulo.webp  "JUEGA & COLECCIONA"
//   portada-fondo.webp   parche transparente: solo el cielo y las montañas que quedaban detrás de Vin y del título
// Las tres miden lo mismo que la portada (1000 × 1230) y se apilan encima de ella.
// Uso (solo si cambia la portada, y revisando los colores del recorte): node scripts/split-console-cover.mjs
import sharp from 'sharp'

const SRC = 'public/images/portadaconsola.webp'
const { data: px, info } = await sharp(SRC).removeAlpha().raw().toBuffer({ resolveWithObject: true })
const { width: W, height: H } = info
const N = W * H
const at = (x, y) => y * W + x
const rgb = (i) => [px[i * 3], px[i * 3 + 1], px[i * 3 + 2]]

/** Relleno desde el borde de un rectángulo: true = se llega desde fuera sin cruzar `wall`. */
function floodOutside([x0, y0, x1, y1], wall) {
  const seen = new Uint8Array(N)
  const stack = []
  const push = (x, y) => {
    if (x < x0 || y < y0 || x > x1 || y > y1) return
    const i = at(x, y)
    if (seen[i] || wall(i, x, y)) return
    seen[i] = 1
    stack.push(i)
  }
  for (let x = x0; x <= x1; x++) { push(x, y0); push(x, y1) }
  for (let y = y0; y <= y1; y++) { push(x0, y); push(x1, y) }
  while (stack.length) {
    const i = stack.pop()
    const [x, y] = [i % W, Math.floor(i / W)]
    push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1)
  }
  return seen
}

/** Grupos de casillas vecinas de una máscara. */
function components(mask) {
  const seen = new Uint8Array(N)
  const out = []
  for (let s = 0; s < N; s++) {
    if (!mask[s] || seen[s]) continue
    const group = [s]
    seen[s] = 1
    for (let k = 0; k < group.length; k++) {
      for (const j of [group[k] + 1, group[k] - 1, group[k] + W, group[k] - W]) {
        if (j >= 0 && j < N && mask[j] && !seen[j]) { seen[j] = 1; group.push(j) }
      }
    }
    out.push(group)
  }
  return out
}
const dilate = (mask, r) => {
  let cur = mask
  for (let n = 0; n < r; n++) {
    const next = Uint8Array.from(cur)
    for (let i = W; i < N - W; i++) if (!cur[i] && (cur[i - 1] || cur[i + 1] || cur[i - W] || cur[i + W])) next[i] = 1
    cur = next
  }
  return cur
}

// ── Título: todo lo que encierra su borde coral, menos los huecos entre letras
const TITLE_BOX = [105, 628, 895, 970]
const coral = (i) => { const [r, g, b] = rgb(i); return r > 150 && r - b > 70 && r - g > 50 }
const outTitle = floodOutside(TITLE_BOX, coral)
const title = new Uint8Array(N)
const holes = new Uint8Array(N)
for (let y = TITLE_BOX[1]; y <= TITLE_BOX[3]; y++) for (let x = TITLE_BOX[0]; x <= TITLE_BOX[2]; x++) {
  const i = at(x, y)
  if (outTitle[i]) continue
  title[i] = 1
  if (px[i * 3] < 200) holes[i] = 1
}
for (const g of components(holes)) {
  const xs = g.map((i) => i % W)
  if (g.length > 40 && Math.max(...xs) - Math.min(...xs) > 5) for (const i of g) title[i] = 0
}

// ── Vin: su resplandor celeste y todo lo que encierra, más el contorno (azul acero; azul marino en la cabeza)
const TITLE_TOP = 636
const VIN_BOX = [225, 258, 775, TITLE_TOP - 1]
const outline = (i, x, y) => {
  const [r, g, b] = rgb(i)
  if (r < 64 && g > 78 && g < 134 && b > 118 && b < 185) return true
  return x > 365 && x < 672 && y < 516 && g < 110 && b < 145
}
const outVin = floodOutside(VIN_BOX, (i, x, y) => {
  if (y === VIN_BOX[3] && x > 286 && x < 684) return true // ahí Vin sigue detrás del título
  const [, g, b] = rgb(i)
  return (g > 215 && b > 234) || outline(i, x, y)
})
const inside = new Uint8Array(N)
for (let y = VIN_BOX[1]; y <= VIN_BOX[3]; y++) for (let x = VIN_BOX[0]; x <= VIN_BOX[2]; x++) if (!outVin[at(x, y)]) inside[at(x, y)] = 1
const vin = new Uint8Array(N)
for (const i of components(inside).sort((m, n) => n.length - m.length)[0]) vin[i] = 1
for (let n = 0; n < 12; n++) { // el contorno que el relleno haya cruzado por una esquina
  const grown = dilate(vin, 3)
  for (let y = VIN_BOX[1]; y <= VIN_BOX[3]; y++) for (let x = VIN_BOX[0]; x <= VIN_BOX[2]; x++) if (grown[at(x, y)] && outline(at(x, y), x, y)) vin[at(x, y)] = 1
}

// cierra las rendijas de 1–2 px entre el contorno y el cuerpo
const closed = dilate(dilate(vin, 2).map((v) => 1 - v), 2)
for (let i = 0; i < TITLE_TOP * W; i++) if (!closed[i]) vin[i] = 1
// y quita motas del cielo: el dibujo no tiene nada más fino que 8 px
const solid = dilate(dilate(vin.map((v) => 1 - v), 2).map((v) => 1 - v), 4)
for (let i = 0; i < TITLE_TOP * W; i++) if (!solid[i]) vin[i] = 0

// Detrás del título: lo que se ve entre las letras y, en lo tapado, su última fila visible prolongada
const VIN_BOTTOM = 775
const nearTitle = dilate(title, 5)
const vinPx = Uint8Array.from(px)
for (let y = TITLE_TOP; y < VIN_BOTTOM; y++) for (let x = 290; x < 684; x++) {
  const i = at(x, y)
  const [r, g] = rgb(i)
  const above = i - W
  if (nearTitle[i]) {
    if (!vin[above]) continue
    vin[i] = 1
    for (let c = 0; c < 3; c++) vinPx[i * 3 + c] = vinPx[above * 3 + c]
  } else if ((x < 362 && g > 95 && r < 215) || (x > 550 && x < 604)) vin[i] = 1
}

// ── Fondo: lo que había detrás, copiado del píxel libre más cercano (de preferencia en su misma fila: el cielo va por filas)
const FLOOR = 832 // de aquí hacia abajo manda el piso animado
const cover = new Uint8Array(N)
for (let i = 0; i < N; i++) cover[i] = vin[i] || title[i] ? 1 : 0
for (let y = TITLE_TOP; y < FLOOR; y++) for (let x = 410; x < 600; x++) if (px[at(x, y) * 3 + 1] > 85) cover[at(x, y)] = 1 // pies de Vin
const patch = dilate(cover, 4)
const back = Uint8Array.from(px)
const cost = new Float32Array(N).fill(Infinity)
const from = new Int32Array(N)
for (let i = 0; i < N; i++) if (!patch[i]) { cost[i] = 0; from[i] = i }
const relax = (i, j, c) => { if (cost[j] + c < cost[i]) { cost[i] = cost[j] + c; from[i] = from[j] } }
for (let pass = 0; pass < 4; pass++) {
  for (let i = W; i < N; i++) { relax(i, i - 1, 1); relax(i, i - W, 4) }
  for (let i = N - W - 1; i >= 0; i--) { relax(i, i + 1, 1); relax(i, i + W, 4) }
}
for (let i = 0; i < N; i++) if (patch[i]) for (let c = 0; c < 3; c++) back[i * 3 + c] = px[from[i] * 3 + c]

/** Borde suave de 1 px: el color sale del interior, así no arrastra el fondo viejo. */
function layer(colors, mask, keep = () => true) {
  const out = Buffer.alloc(N * 4)
  const core = (i) => mask[i] && mask[i - 1] && mask[i + 1] && mask[i - W] && mask[i + W]
  for (let i = W; i < N - W; i++) {
    if (!mask[i] || !keep(i)) continue
    let j = i
    let a = 255
    if (!core(i)) {
      j = [i - 1, i + 1, i - W, i + W, i - W - 1, i - W + 1, i + W - 1, i + W + 1].find(core) ?? i
      a = 170
    }
    for (let c = 0; c < 3; c++) out[i * 4 + c] = colors[j * 3 + c]
    out[i * 4 + 3] = a
  }
  return out
}
const save = (buf, name, quality) => sharp(buf, { raw: { width: W, height: H, channels: 4 } })
  .webp({ quality, alphaQuality: 90, effort: 6 }).toFile(`public/images/${name}`).then((r) => console.log(name, `${(r.size / 1024).toFixed(1)} KB`))
await save(layer(vinPx, vin), 'portada-vin.webp', 82)
await save(layer(px, title), 'portada-titulo.webp', 82)
await save(layer(back, patch, (i) => i < FLOOR * W), 'portada-fondo.webp', 78)
