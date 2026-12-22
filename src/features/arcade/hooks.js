import { useEffect, useRef, useState } from 'react'

/** setInterval que siempre llama a la última función; delay null = detenido. */
export function useInterval(fn, delay) {
  const latest = useRef(fn)
  latest.current = fn
  useEffect(() => {
    if (delay == null) return undefined
    const id = setInterval(() => latest.current(), delay)
    return () => clearInterval(id)
  }, [delay])
}

/** Segundos jugados: avanza solo con `running`. */
export function useSeconds(running) {
  const [seconds, setSeconds] = useState(0)
  useInterval(() => setSeconds((s) => Math.min(999, s + 1)), running ? 1000 : null)
  return [seconds, () => setSeconds(0)]
}

/** Llama a fn(cuánto) cada vez que `value` sube (puntos, filas, pares); reiniciar a 0 no cuenta. */
export function useRise(value, fn) {
  const last = useRef(value)
  const latest = useRef(fn)
  latest.current = fn
  useEffect(() => {
    const delta = value - last.current
    last.current = value
    if (delta > 0) latest.current(delta)
  }, [value])
}

export const ALL_DIRS = ['up', 'down', 'left', 'right']

/**
 * Cursor del menú: `count` teclas en filas de `cols`, con la última fila incompleta centrada. ← → recorren la fila
 * (sin dar la vuelta); ↑ ↓ van a la tecla de la fila vecina que queda más cerca en horizontal (a la izquierda si empatan).
 */
export function moveMenu(i, dir, count, cols) {
  const rows = Math.ceil(count / cols)
  const rowOf = (n) => Math.floor(n / cols)
  const rowStart = (r) => r * cols
  const rowLength = (r) => Math.min(cols, count - rowStart(r))
  const center = (n) => {
    const r = rowOf(n)
    return n - rowStart(r) + (cols - rowLength(r)) / 2
  }
  const r = rowOf(i)
  if (dir === 'left') return i > rowStart(r) ? i - 1 : i
  if (dir === 'right') return i < rowStart(r) + rowLength(r) - 1 ? i + 1 : i
  const to = dir === 'up' ? r - 1 : r + 1
  if (to < 0 || to >= rows) return i
  let best = rowStart(to)
  for (let n = rowStart(to); n < rowStart(to) + rowLength(to); n++) {
    if (Math.abs(center(n) - center(i)) < Math.abs(center(best) - center(i)) - 1e-9) best = n
  }
  return best
}

/** Cursor de una cuadrícula (cuadrada, salvo que se indiquen filas) movido con la cruceta (no da la vuelta en los bordes). */
export function moveCursor(i, dir, size, rows = size) {
  const x = i % size
  const y = Math.floor(i / size)
  if (dir === 'left') return x > 0 ? i - 1 : i
  if (dir === 'right') return x < size - 1 ? i + 1 : i
  if (dir === 'up') return y > 0 ? i - size : i
  return y < rows - 1 ? i + size : i
}
