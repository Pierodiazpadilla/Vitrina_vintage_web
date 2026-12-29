// Consola de minijuegos: carga diferida, controles reales (cruceta, botón, teclado) y los cuatro primeros juegos.
import { readFileSync } from 'node:fs'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderApp } from './helpers.jsx'
import Arcade from '../../src/features/arcade/Arcade.jsx'
import { RESTART_GUARD } from '../../src/features/arcade/ArcadeFrame.jsx'
import { forgetRecords } from '../../src/features/arcade/records.js'
import { BRAND } from '../../src/shared/brand.js'
import { renderOn, turnOn } from './arcadeHelpers.jsx'

// La consola llega por import() diferido: con la computadora cargada, 1 s (lo normal) a veces no alcanza
const LAZY = { timeout: 3000 }
const arm = (dir) => document.querySelector(`.vv-dpad-arm[data-dir="${dir}"]`)
const action = () => screen.getByTestId('arcade-action')
const status = () => screen.getByTestId('arcade-screen').dataset.status
const key = (k, target = document.activeElement) => fireEvent.keyDown(target, { key: k })
const keyUp = (k) => fireEvent.keyUp(document.activeElement, { key: k })
const tap = (el) => {
  fireEvent.pointerDown(el, { button: 0 })
  fireEvent.pointerUp(el)
  fireEvent.click(el)
}
const tick = (ms) => act(() => vi.advanceTimersByTime(ms))
const head = () => {
  const { left, top } = screen.getByTestId('snake-head').style
  return [left, top].map((v) => Math.round(parseFloat(v) / (100 / 15)))
}
const openGame = (id) => {
  renderOn(<Arcade products={[]} />)
  fireEvent.click(screen.getByTestId(`arcade-game-${id}`))
}

beforeEach(() => {
  localStorage.clear()
  forgetRecords()
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  delete navigator.vibrate
})

describe('La consola en la portada', () => {
  beforeEach(() => vi.useRealTimers())
  afterEach(() => {
    vi.unstubAllGlobals()
    delete Element.prototype.scrollIntoView
  })

  it('los juegos solo se importan de forma diferida', () => {
    const hero = readFileSync('src/features/catalog/Hero.jsx', 'utf8')
    expect(hero).toMatch(/lazy\(\(\) => import\('\.\.\/arcade\/Arcade\.jsx'\)/)
    expect(hero).not.toMatch(/^import .*arcade/m)
  })

  it.each(['christmas', 'normal'])('usa la mascota activa de la tienda: %s', async (variant) => {
    renderApp('/', { settings: { mascot_variant: variant } })
    await screen.findByTestId('arcade', undefined, LAZY)
    turnOn()
    expect(screen.getAllByTestId('arcade-mascot')[0]).toHaveAttribute('src', BRAND.mascots[variant])
  })

  it('al cargar no mueve la página, no toma el foco y no abre el audio; al elegir un juego sí se encuadra', async () => {
    const Context = vi.fn()
    vi.stubGlobal('AudioContext', Context)
    Element.prototype.scrollIntoView = vi.fn()
    renderApp('/')
    const arcade = await screen.findByTestId('arcade', undefined, LAZY)
    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled()
    expect(document.body).toHaveFocus()
    expect(Context).not.toHaveBeenCalled()
    arcade.closest('section').getBoundingClientRect = () => ({ top: 400, bottom: 1000 })
    turnOn()
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledTimes(1)
    await userEvent.click(screen.getByTestId('arcade-game-snake'))
    expect(arcade).toHaveFocus()
    expect(Context).toHaveBeenCalled()
  })

  it('los botones flotantes se esconden solo con una partida activa o en pausa a la vista', () => {
    const live = new Set()
    const see = (intersectionRatio) => act(() => live.forEach((fn) => fn([{ intersectionRatio, isIntersecting: intersectionRatio > 0 }])))
    vi.stubGlobal('IntersectionObserver', class {
      constructor(fn) { this.fn = fn }
      observe() { live.add(this.fn) }
      disconnect() { live.delete(this.fn) }
    })
    const hidden = () => document.documentElement.hasAttribute('data-arcade')
    openGame('snake')
    expect(live.size).toBe(0) // ni en el menú ni antes de empezar
    key('Enter')
    see(1)
    expect(hidden()).toBe(true)
    key('p')
    see(1)
    expect(hidden()).toBe(true)
    see(0.2)
    expect(hidden()).toBe(false)
    see(1)
    fireEvent.click(screen.getByRole('button', { name: 'Volver al menú de juegos' }))
    expect(hidden()).toBe(false)
    expect(live.size).toBe(0)
  })

  it('el menú se recorre con la cruceta en 3 columnas y 5 filas completas', () => {
    renderOn(<Arcade />)
    const selected = () => screen.getAllByTestId(/^arcade-game-/).findIndex((b) => b.dataset.selected)
    expect(selected()).toBe(0)
    tap(arm('right'))
    expect(selected()).toBe(1)
    for (let i = 0; i < 4; i++) tap(arm('down'))
    expect(selected()).toBe(13)
    tap(arm('right'))
    expect(selected()).toBe(14)
    tap(arm('right'))
    expect(selected()).toBe(14)
    tap(arm('down'))
    expect(selected()).toBe(14)
    tap(arm('up'))
    expect(selected()).toBe(11)
  })
})

describe('Cruceta y teclado', () => {
  const CASES = [['up', 'ArrowUp', 'w', [6, 6]], ['down', 'ArrowDown', 's', [6, 8]], ['right', 'ArrowRight', 'd', [7, 7]]]

  it.each(CASES)('Gusanito: %s con la cruceta, %s y %s', (dir, arrow, letter, expected) => {
    for (const press of [() => tap(arm(dir)), () => key(arrow), () => key(letter)]) {
      openGame('snake')
      tap(action())
      press()
      tick(180)
      expect(head()).toEqual(expected)
      document.body.innerHTML = ''
    }
  })

  it('izquierda: con la cruceta y con A, tras subir', () => {
    for (const press of [() => tap(arm('left')), () => key('a')]) {
      openGame('snake')
      tap(action())
      tap(arm('up'))
      press()
      tick(360)
      expect(head()).toEqual([5, 6])
      document.body.innerHTML = ''
    }
  })

  it('dos giros en el mismo paso no se pierden y el de 180° se ignora', () => {
    openGame('snake')
    tap(action())
    tap(arm('left'))
    tick(180)
    expect(head()).toEqual([7, 7])
    tap(arm('up'))
    tap(arm('right'))
    tick(360)
    expect(head()).toEqual([8, 6])
  })

  it('cada brazo es un botón que responde en pointerdown, vibra y bloquea el menú contextual', () => {
    navigator.vibrate = vi.fn()
    openGame('mines')
    tap(action())
    for (const dir of ['up', 'down', 'left', 'right']) {
      const el = arm(dir)
      expect(el).toHaveAttribute('type', 'button')
      expect(el).toHaveAccessibleName()
      expect(fireEvent.contextMenu(el)).toBe(false)
      navigator.vibrate.mockClear()
      fireEvent.pointerDown(el, { button: 0 })
      expect(el).toHaveAttribute('data-pressed')
      expect(navigator.vibrate).toHaveBeenCalledWith(10)
      fireEvent.pointerUp(el)
      expect(el).not.toHaveAttribute('data-pressed')
    }
  })

  it('una vibración que falla no rompe el toque', () => {
    navigator.vibrate = () => { throw new Error('bloqueada') }
    openGame('snake')
    tap(action())
    expect(status()).toBe('playing')
  })

  it('el teclado hunde el brazo y el botón inferior, y los suelta', () => {
    openGame('mines')
    tap(action())
    for (const [k, dir] of [['ArrowUp', 'up'], ['s', 'down'], ['A', 'left'], ['ArrowRight', 'right']]) {
      key(k)
      expect(arm(dir)).toHaveAttribute('data-pressed')
      keyUp(k)
      expect(arm(dir)).not.toHaveAttribute('data-pressed')
    }
    key(' ')
    expect(action()).toHaveAttribute('data-pressed')
    keyUp(' ')
    expect(action()).not.toHaveAttribute('data-pressed')
  })

  it('flechas y Espacio solo se bloquean con una partida activa y fuera de los campos', () => {
    openGame('snake')
    // fireEvent devuelve false cuando hubo preventDefault()
    expect(key('ArrowDown')).toBe(true)
    key(' ')
    expect(status()).toBe('playing')
    expect(key('ArrowDown')).toBe(false)
    expect(key('a')).toBe(false)
    for (const tag of ['input', 'textarea', 'select']) {
      const field = document.body.appendChild(document.createElement(tag))
      expect(key('ArrowDown', field)).toBe(true)
      expect(key(' ', field)).toBe(true)
    }
    key('p')
    expect(status()).toBe('paused')
    expect(key('ArrowDown')).toBe(true)
  })

  it('P pausa, Espacio continúa y Esc vuelve al menú', () => {
    openGame('snake')
    key('Enter')
    key('p')
    expect(status()).toBe('paused')
    const at = head()
    tick(2000)
    expect(head()).toEqual(at)
    key(' ')
    expect(status()).toBe('playing')
    key('Escape')
    expect(status()).toBe('menu')
  })

  it('enfocar otra cosa de la página pausa la partida', () => {
    openGame('snake')
    tap(action())
    const search = document.body.appendChild(document.createElement('input'))
    act(() => search.focus())
    expect(status()).toBe('paused')
  })

  it('el final no se salta con un toque apurado; luego Reintentar empieza de nuevo', () => {
    openGame('snake')
    tap(action())
    tick(180 * 9)
    expect(status()).toBe('over')
    tap(action())
    expect(status()).toBe('over')
    tick(RESTART_GUARD + 1)
    expect(action()).toHaveTextContent('Reintentar')
    tap(action())
    expect(status()).toBe('playing')
    expect(head()).toEqual([6, 7])
  })

  it('deslizar el dedo sobre el tablero gira', () => {
    openGame('snake')
    tap(action())
    const board = screen.getByTestId('snake-board')
    fireEvent.pointerDown(board, { clientX: 100, clientY: 100 })
    fireEvent.pointerMove(board, { clientX: 102, clientY: 70 })
    tick(180)
    expect(head()).toEqual([6, 6])
  })
})

describe('Bloques, Buscaminas y Memoria', () => {
  const column = () => {
    const i = [...screen.getByTestId('blocks-board').children].findIndex((c) => c.dataset.type && !c.dataset.ghost)
    return i % 10
  }

  it('Bloques: mantener ← repite el movimiento hasta soltar; el botón baja de golpe', () => {
    openGame('blocks')
    tap(action())
    const start = column()
    fireEvent.pointerDown(arm('left'), { button: 0 })
    expect(column()).toBe(start - 1)
    tick(190 + 60)
    expect(column()).toBe(start - 2)
    fireEvent.pointerLeave(arm('left'))
    tick(300)
    expect(column()).toBe(start - 2)
    expect(action()).toHaveTextContent('Bajar de golpe')
    tap(action())
    expect(Number(screen.getByTestId('arcade-score').textContent)).toBeGreaterThan(0)
  })

  it('Buscaminas: selector Abrir / Bandera, clic derecho y cursor con la cruceta', () => {
    openGame('mines')
    tap(action())
    const cells = screen.getAllByTestId('mines-cell')
    expect(cells).toHaveLength(64)
    fireEvent.contextMenu(cells[0])
    expect(cells[0]).toHaveAccessibleName(/con bandera/)
    expect(screen.getByTestId('mines-left')).toHaveTextContent('9')
    fireEvent.click(screen.getByRole('button', { name: 'Bandera' }))
    fireEvent.click(cells[1])
    expect(screen.getByTestId('mines-left')).toHaveTextContent('8')
    tap(arm('right'))
    expect(cells[2]).toHaveAttribute('data-cursor')
    tap(action())
    expect(cells[2]).toHaveAccessibleName(/con bandera/)
    fireEvent.click(within(screen.getByRole('group', { name: 'Al tocar una casilla' })).getByRole('button', { name: 'Abrir' }))
    fireEvent.click(cells[36])
    expect(cells[36]).toHaveAccessibleName(/libre/)
    fireEvent.click(screen.getByRole('button', { name: 'Reiniciar partida' }))
    expect(screen.getByTestId('mines-left')).toHaveTextContent('10')
  })

  it('Memoria: se juega entera con cruceta y botón, y guarda el récord', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.999) // sin barajar: 0…7, 0…7
    openGame('memory')
    tap(action())
    const cards = screen.getAllByTestId('memory-card')
    expect(cards).toHaveLength(16)
    tap(action()) // carta 1
    expect(cards[0]).toHaveAttribute('data-face', '0')
    tap(arm('down'))
    tap(action()) // carta 5: distinta
    expect(screen.getByTestId('memory-moves')).toHaveTextContent('1')
    tick(900)
    expect(cards[0]).not.toHaveAttribute('data-face')
    for (let i = 0; i < 8; i++) {
      fireEvent.click(cards[i])
      fireEvent.click(cards[i + 8])
    }
    expect(status()).toBe('won')
    expect(localStorage.getItem('vv:arcade:memory')).toBe('9')
    expect(screen.getByTestId('arcade-notice')).toHaveTextContent('¡Nuevo récord!')
  })
})
