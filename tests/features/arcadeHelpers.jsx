import { render, fireEvent, screen } from '@testing-library/react'

/** JUGAR desde la portada, sin esperar la animación (como con prefers-reduced-motion). */
export function turnOn() {
  const before = globalThis.matchMedia
  globalThis.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} })
  try {
    fireEvent.pointerDown(screen.getByTestId('arcade-action'), { button: 0 })
  } finally {
    globalThis.matchMedia = before
  }
}

/** Dibuja la consola y la deja en el menú de juegos. */
export function renderOn(ui) {
  const utils = render(ui)
  turnOn()
  return utils
}
