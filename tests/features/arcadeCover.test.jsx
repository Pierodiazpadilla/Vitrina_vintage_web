// Portada de la consola, encendido, botones A / B, casita y Eco de Luz (el juego 15).
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Arcade, { GAMES } from '../../src/features/arcade/Arcade.jsx'
import { BOOT_MS, BOOT_PHASES, COVER_IMAGE, COVER_LAYERS, SKIP_GUARD, spiral } from '../../src/features/arcade/ConsoleCover.jsx'
import { SOUNDS, soundLength } from '../../src/features/arcade/retroAudio.js'
import { cue } from '../../src/features/arcade/vin.js'
import { forgetRecords } from '../../src/features/arcade/records.js'
import * as echo from '../../src/features/arcade/logic/echo.js'
import { MESSAGES } from '../../src/shared/i18n/index.js'
import { renderOn, turnOn } from './arcadeHelpers.jsx'

const status = () => screen.getByTestId('arcade-screen').dataset.status
const action = () => screen.getByTestId('arcade-action')
const second = () => screen.getByTestId('arcade-second')
const down = (el) => fireEvent.pointerDown(el, { button: 0 })
const key = (k, target = document.activeElement) => fireEvent.keyDown(target, { key: k })
const tick = (ms) => act(() => vi.advanceTimersByTime(ms))
const home = () => document.querySelector('[data-icon="home"]')

beforeEach(() => {
  localStorage.clear()
  forgetRecords()
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame'] })
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('Portada', () => {
  it('arranca con la imagen sola: sin menú, saludo ni marcador', () => {
    render(<Arcade />)
    expect(status()).toBe('cover')
    const img = screen.getByTestId('arcade-cover')
    expect(img).toHaveAttribute('src', COVER_IMAGE)
    expect(img).toHaveAttribute('draggable', 'false')
    expect(img).toHaveClass('select-none')
    expect(img).toHaveAccessibleName(/Juega & Colecciona/)
    expect(screen.queryAllByTestId(/^arcade-game-/)).toHaveLength(0)
    expect(screen.queryByTestId('vin-bar')).toBeNull()
    expect(screen.queryByText(/DIVIRTÁMONOS/)).toBeNull()
    expect(action()).toHaveTextContent(/^Jugar$/)
    expect(home()).toBeNull()
  })

  it('la imagen existe con ese nombre exacto, liviana', () => {
    expect(readdirSync('public/images')).toContain(COVER_IMAGE.split('/').pop())
    expect(readFileSync(`public${COVER_IMAGE}`).length).toBeLessThan(200 * 1024)
    expect(existsSync(`public${COVER_IMAGE}`)).toBe(true)
  })

  it.each([
    ['JUGAR', () => down(action())],
    ['tocar la pantalla', () => fireEvent.click(screen.getByTestId('arcade-screen'))],
    ['Enter', () => { screen.getByTestId('arcade').focus(); key('Enter') }],
    ['Espacio', () => { screen.getByTestId('arcade').focus(); key(' ') }],
  ])('%s la enciende', (_name, press) => {
    render(<Arcade />)
    press()
    expect(status()).toBe('boot')
  })

  it('sin foco en la consola, Enter y Espacio no la encienden; la cruceta no rompe nada', () => {
    render(<Arcade />)
    key('Enter', document.body)
    key(' ', document.body)
    for (const dir of ['up', 'down', 'left', 'right']) {
      const arm = document.querySelector(`.vv-dpad-arm[data-dir="${dir}"]`)
      down(arm)
      expect(arm).toHaveAttribute('data-pressed')
      fireEvent.pointerUp(arm)
    }
    expect(status()).toBe('cover')
  })

  it('Ampliar funciona en la portada (pointerdown)', () => {
    HTMLDialogElement.prototype.showModal = vi.fn(function open() {
      expect(this).toHaveAttribute('data-expanded') // fija antes de que el navegador enfoque: la página no salta
      this.setAttribute('open', '')
    })
    HTMLDialogElement.prototype.close = vi.fn(function close() { this.removeAttribute('open') })
    render(<Arcade />)
    down(document.querySelector('[data-icon="expand"]'))
    expect(screen.getByTestId('arcade')).toHaveAttribute('data-expanded')
    expect(status()).toBe('cover')
    down(document.querySelector('[data-icon="shrink"]'))
    expect(screen.getByTestId('arcade')).not.toHaveAttribute('data-expanded')
    delete HTMLDialogElement.prototype.showModal
    delete HTMLDialogElement.prototype.close
  })
})

describe('Portada en movimiento', () => {
  const css = readFileSync('src/features/arcade/arcade.css', 'utf8')
  const scene = () => screen.queryByTestId('arcade-scene')
  const load = () => scene().querySelectorAll('img').forEach((img) => fireEvent.load(img))

  it('las capas esperan a estar todas cargadas; un solo Vin y un solo título, decorativos', () => {
    render(<Arcade />)
    expect(scene()).not.toHaveAttribute('data-ready')
    const layers = [...scene().querySelectorAll('img')]
    expect(layers.map((i) => i.getAttribute('src'))).toEqual([COVER_LAYERS.back, COVER_LAYERS.vin, COVER_LAYERS.title])
    fireEvent.load(layers[0])
    fireEvent.load(layers[1])
    expect(scene()).not.toHaveAttribute('data-ready')
    fireEvent.load(layers[2])
    expect(scene()).toHaveAttribute('data-ready')
    expect(scene()).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getAllByRole('img')).toHaveLength(1)
  })

  it('sigue mientras no se juegue y se detiene al pulsar JUGAR; al volver a la portada, regresa', () => {
    render(<Arcade />)
    load()
    tick(60000)
    expect(status()).toBe('cover')
    expect(scene()).toBeInTheDocument()
    down(action())
    expect(status()).toBe('boot')
    expect(scene()).toBeNull()
    for (const [, ms] of BOOT_PHASES) tick(ms)
    expect(status()).toBe('menu')
    expect(screen.getAllByTestId(/^arcade-game-/)).toHaveLength(16)
    down(home())
    expect(scene()).toBeInTheDocument()
  })

  it('con prefers-reduced-motion queda la imagen fija y no se descargan las capas', () => {
    vi.stubGlobal('matchMedia', (q) => ({ matches: q.includes('reduce'), addEventListener() {}, removeEventListener() {} }))
    render(<Arcade />)
    expect(scene()).toBeNull()
    expect(screen.getByTestId('arcade-cover')).toHaveAttribute('src', COVER_IMAGE)
    expect(css).toMatch(/reduce\) \{ \.vv-arc-scene \{ display: none; \} \}/)
    expect(css).toMatch(/reduce\) \{ \.vv-arc-play \{ transition: none; \} \.vv-arc-play::after \{ animation: none; \} \}/)
  })

  it('solo anima transform y opacity', () => {
    for (const name of ['idle', 'title', 'glow', 'twinkle', 'ride', 'ring']) {
      const frames = css.match(new RegExp(`@keyframes vv-arc-${name} \\{(.*)\\}`))[1]
      expect([...frames.matchAll(/([a-z-]+):/g)].every(([, prop]) => ['transform', 'opacity'].includes(prop)), name).toBe(true)
    }
  })

  it('el piso es una carretera en perspectiva, con la velocidad en una sola variable y un bucle de una casilla', () => {
    const rule = (name) => css.match(new RegExp(`^\\.${name} \\{([^}]*)\\}`, 'm'))[1]
    expect(css.match(/--grid-speed:/g)).toHaveLength(1)
    expect(Number(rule('vv-arc-floor').match(/--grid-speed: ([\d.]+)/)[1])).toBeGreaterThan(1)
    expect(rule('vv-arc-floor')).toMatch(/perspective: \d/)
    expect(rule('vv-arc-grid')).toContain('animation: vv-arc-ride calc(1700ms / var(--grid-speed)) linear infinite')
    // se corre exactamente el alto de una casilla: sin costura
    expect(rule('vv-arc-grid')).toMatch(/background-size: \S+ var\(--deep\)/)
    expect(css).toMatch(/@keyframes vv-arc-ride \{ from \{ transform: rotateX\(72deg\); \} to \{ transform: rotateX\(72deg\) translateY\(var\(--deep\)\); \} \}/)
  })

  it('las tres capas pesan poco', () => {
    const total = Object.values(COVER_LAYERS).reduce((n, src) => n + readFileSync(`public${src}`).length, 0)
    expect(total).toBeLessThan(60 * 1024)
  })

  it('JUGAR es redondo, con al menos 84 px, y se hunde al tocarlo', () => {
    render(<Arcade />)
    expect(action()).toHaveClass('vv-arc-play')
    const rules = [...css.matchAll(/\.vv-arc-play \{([^}]*)\}/g)].map((m) => m[1])
    expect(rules[0]).toContain('border-radius: 50%')
    const sizes = rules.flatMap((r) => [...r.matchAll(/--size: (\d+)px/g)].map((m) => Number(m[1])))
    expect(sizes).toEqual([88, 96, 84])
    expect(css).toMatch(/\.vv-arc-play:active, \.vv-arc-play\[data-pressed\]/)
  })
})

describe('Encendido', () => {
  it('prueba de pantalla → gusanito → inversión → menú, en 3 a 4 s', () => {
    expect(BOOT_MS).toBeGreaterThanOrEqual(3000)
    expect(BOOT_MS).toBeLessThanOrEqual(4000)
    render(<Arcade />)
    down(action())
    for (const [name, ms] of BOOT_PHASES) {
      expect(screen.getByTestId('arcade-boot')).toHaveAttribute('data-phase', name)
      if (name === 'test') expect(screen.getByTestId('arcade-boot')).toHaveTextContent('VITRINAVINTAGE')
      tick(ms)
    }
    expect(status()).toBe('menu')
    expect(screen.getByTestId('arcade')).toHaveFocus()
    expect(screen.getByTestId('vin-line')).toHaveTextContent('¡Hola! Soy Vin')
  })

  it('los sonidos caben en su fase', () => {
    for (const [name, ms] of BOOT_PHASES) expect(soundLength(`boot-${name}`)).toBeLessThanOrEqual(ms)
    expect(Object.keys(SOUNDS)).toEqual(expect.arrayContaining(['echo-up', 'echo-right', 'echo-down', 'echo-left', 'echo-a']))
  })

  it.each([
    ['un toque', () => down(screen.getByTestId('arcade-screen'))],
    ['el mismo botón', () => down(action())],
    ['cualquier tecla', () => key('x')],
    ['Enter', () => key('Enter')],
  ])('%s la salta y abre el menú, sin entrar a un juego', (_name, press) => {
    render(<Arcade />)
    down(action())
    press() // el mismo toque que la encendió no cuenta
    expect(status()).toBe('boot')
    tick(SKIP_GUARD + 10)
    act(press)
    expect(status()).toBe('menu')
    tick(BOOT_MS)
    expect(status()).toBe('menu')
    expect(vi.getTimerCount()).toBe(0)
  })

  it('con prefers-reduced-motion el menú abre al instante', () => {
    render(<Arcade />)
    turnOn()
    expect(status()).toBe('menu')
  })

  it('irse de la página a media animación no deja nada corriendo', () => {
    const { unmount } = render(<Arcade />)
    down(action())
    unmount()
    tick(1) // jsdom avisa el cambio de foco con un temporizador propio
    expect(vi.getTimerCount()).toBe(0)
  })

  it('el gusanito recorre cada casilla una vez, del borde al centro', () => {
    const order = spiral(10, 12)
    expect([...order].sort((a, b) => a - b)).toEqual(Array.from({ length: 120 }, (_, i) => i))
    expect(order.slice(0, 10)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
    expect(order[19]).toBe(10)
  })
})

describe('Mini Vin de la cabecera', () => {
  const css = readFileSync('src/features/arcade/arcade.css', 'utf8')
  it('se balancea sin parar; con prefers-reduced-motion, quieto', () => {
    expect(css).toMatch(/^\.vv-arc-sway \{[^}]*animation: vv-arc-sway [^;]* infinite;/m)
    expect(css.search(/reduce\) \{\s*\.vv-arc-hop, \.vv-arc-sway,[^{]*\{ animation: none; \}/)).toBeGreaterThan(css.indexOf('.vv-arc-sway {'))
  })

  it('una reacción repite el gesto de la imagen sin reiniciar el balanceo', () => {
    renderOn(<Arcade />)
    const sway = screen.getByTestId('vin-sway')
    const img = sway.querySelector('img')
    tick(2000)
    act(() => cue('win'))
    expect(screen.getByTestId('vin-sway')).toBe(sway)
    expect(sway.querySelector('img')).not.toBe(img)
  })
})

describe('Casita y botones A / B', () => {
  it('del juego al menú y del menú a la portada; récords, volumen y silencio intactos', () => {
    localStorage.setItem('vv:arcade:snake', '120')
    localStorage.setItem('vv:arcade:volume', '35')
    localStorage.setItem('vv:arcade:muted', 'true')
    renderOn(<Arcade />)
    for (const { id } of GAMES) {
      fireEvent.click(screen.getByTestId(`arcade-game-${id}`))
      down(action())
      tick(300)
      down(home())
      expect(status(), id).toBe('menu')
    }
    expect(home()).toHaveAccessibleName('Volver a la portada')
    down(home())
    expect(status()).toBe('cover')
    tick(2000)
    expect(vi.getTimerCount()).toBe(0)
    expect(['snake', 'volume', 'muted'].map((k) => localStorage.getItem(`vv:arcade:${k}`))).toEqual(['120', '35', 'true'])
    down(action())
    expect(status()).toBe('boot') // se puede volver a encender
  })

  it('B: ranking en el menú, Pausa jugando, Reiniciar en pausa y Menú al terminar', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.999)
    renderOn(<Arcade />)
    expect(second()).toHaveTextContent('Ranking')
    down(second())
    expect(screen.getByTestId('arcade-ranking-overlay')).toBeInTheDocument()
    down(second())
    expect(screen.queryByTestId('arcade-ranking-overlay')).toBeNull()
    fireEvent.click(screen.getByTestId('arcade-game-jump'))
    down(action())
    tick(500)
    const score = Number(screen.getByTestId('arcade-score').textContent)
    expect(second()).toHaveTextContent('Pausa')
    down(second())
    expect(status()).toBe('paused')
    expect(second()).toHaveTextContent('Reiniciar')
    down(second())
    expect(status()).toBe('playing')
    expect(Number(screen.getByTestId('arcade-score').textContent)).toBeLessThan(score)
    for (let i = 0; i < 100 && status() === 'playing'; i++) tick(200)
    expect(second()).toHaveTextContent('Menú')
    down(second())
    expect(status()).toBe('menu')
  })

  it('donde A ya pausa (Gusanito, Rebote, Come-Fichas), B no repite la pausa', () => {
    renderOn(<Arcade />)
    for (const id of ['snake', 'duel', 'maze']) {
      fireEvent.click(screen.getByTestId(`arcade-game-${id}`))
      down(action())
      expect(action()).toHaveTextContent('Pausa')
      expect(second()).toHaveTextContent('Ranking')
      down(home())
    }
  })
})

describe('Eco de Luz: reglas', () => {
  const first = () => 0 // siempre «arriba»
  const toInput = (s) => { let g = s; for (let i = 0; i < 5000 && g.phase !== 'input'; i++) g = echo.step(g); return g }
  /** Repite bien la secuencia completa. */
  const repeat = (s) => s.sequence.reduce((g, l) => echo.press(g, l), s)

  it('muestra cada luz con su nota y luego cede el turno; mientras tanto no cuenta lo que se pulse', () => {
    const s = echo.newEcho(first)
    expect(echo.press(s, 'left')).toBe(s)
    const seen = []
    let g = { ...s, sequence: ['up', 'up', 'left'] }
    for (let i = 0; g.phase === 'show' && i < 5000; i++) {
      const next = echo.step(g)
      if (next.beeps > g.beeps) seen.push(next.lit)
      g = next
    }
    expect(seen).toEqual(['up', 'up', 'left'])
    expect(g).toMatchObject({ phase: 'input', lit: null, index: 0 })
    expect(echo.step(g)).toBe(g) // esperando a quien juega no se redibuja
  })

  it('acertar la ronda suma 10 × nivel y alarga la secuencia', () => {
    let g = toInput(echo.newEcho())
    for (let round = 1; round <= 8; round++) {
      expect(g.sequence).toHaveLength(round)
      const before = g.score
      g = repeat(g)
      expect(g.score - before).toBe(10 * round)
      expect(g.round).toBe(round + 1)
      g = toInput(g)
    }
    expect(g.lives).toBe(3)
  })

  it('un error cuesta una vida, enseña la correcta y repite la misma secuencia; a la tercera termina', () => {
    let g = toInput(echo.newEcho(first))
    for (const lives of [2, 1]) {
      g = echo.press(g, 'down')
      expect(g).toMatchObject({ lives, phase: 'miss', lit: 'up', status: 'playing' })
      g = toInput(g)
      expect(g.sequence).toEqual(['up'])
    }
    g = echo.press(g, 'down')
    expect(g).toMatchObject({ lives: 0, status: 'over' })
    expect(echo.step(g)).toBe(g)
  })

  it('el centro entra en el nivel 5 (antes ni cuenta como error); nunca tres iguales seguidas', () => {
    const g = toInput(echo.newEcho(first))
    expect(echo.press(g, 'a')).toBe(g)
    expect(echo.lightsFor(4)).not.toContain('a')
    expect(echo.lightsFor(5)).toContain('a')
    let seq = []
    for (let r = 1; r <= 200; r++) seq = echo.grow(seq, r)
    expect(seq.some((l, i) => l === seq[i + 1] && l === seq[i + 2])).toBe(false)
    expect(echo.beat(1)).toBeGreaterThan(echo.beat(8))
    expect(echo.beat(99)).toBe(18)
  })
})

describe('Eco de Luz en la consola', () => {
  const lit = () => document.querySelector('[data-lit]')?.dataset.light
  it('se juega con cruceta, teclado y tocando las luces; guarda el récord y Vin reacciona', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0) // arriba, arriba, derecha…
    renderOn(<Arcade />)
    tick(2000)
    fireEvent.click(screen.getByTestId('arcade-game-echo'))
    down(action())
    fireEvent.pointerUp(action())
    expect(screen.getByTestId('echo-turn')).toHaveTextContent('¡Mira!')
    const wait = () => { for (let i = 0; i < 200 && screen.getByTestId('echo-turn').textContent !== '¡Tu turno!'; i++) tick(50) }
    wait()
    down(document.querySelector('.vv-dpad-arm[data-dir="up"]'))
    expect(screen.getByTestId('arcade-score')).toHaveTextContent('10')
    expect(screen.getByTestId('vin-line')).toHaveTextContent('¡Otro nivel!')
    wait()
    key('ArrowUp')
    expect(lit()).toBe('up')
    down(screen.getByTestId('echo-up'))
    expect(screen.getByTestId('arcade-score')).toHaveTextContent('30')
    wait()
    key('p')
    expect(status()).toBe('paused')
    key('p')
    for (let i = 0; i < 3; i++) { down(screen.getByTestId('echo-left')); wait() }
    expect(status()).toBe('over')
    expect(localStorage.getItem('vv:arcade:echo')).toBe('30')
    expect(screen.getByTestId('arcade-notice')).toHaveTextContent('¡Nuevo récord!')
  })

  it('un récord roto o un almacenamiento bloqueado no lo rompen', () => {
    localStorage.setItem('vv:arcade:echo', '{roto')
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('lleno') })
    renderOn(<Arcade />)
    fireEvent.click(screen.getByTestId('arcade-game-echo'))
    down(action())
    expect(status()).toBe('playing')
  })

  it('textos ES/EN de la portada, los botones y el juego', () => {
    for (const k of ['cover', 'coverAlt', 'booting', 'restartShort', 'menuShort', 'echo', 'echo.hint', 'echo.light', 'echo.watch', 'echo.turn', 'echo.miss']) {
      for (const l of ['es', 'en']) expect(MESSAGES[l][`arcade.${k}`], `${l} ${k}`).toBeTruthy()
    }
  })
})
