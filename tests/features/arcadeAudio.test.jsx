// Sonido de JUGAR: volumen y silencio guardados, sintetizador con un AudioContext falso, y Vin en sincronía.
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { MESSAGES } from '../../src/shared/i18n/index.js'
import { renderOn, turnOn } from './arcadeHelpers.jsx'

let audio, vin, Arcade, contexts

class FakeContext {
  constructor() {
    this.state = FakeContext.initial
    this.currentTime = 0
    this.oscillators = []
    this.gains = []
    this.resume = vi.fn(async () => {
      await null // como el navegador: nunca se desbloquea al instante
      if (FakeContext.unlock) this.state = 'running'
    })
    contexts.push(this)
  }
  node(extra) { return { connect: vi.fn(), ...extra } }
  createGain() {
    const g = this.node({ gain: { value: 1, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() } })
    this.gains.push(g)
    return g
  }
  createBiquadFilter() { return this.node({ frequency: {} }) }
  createOscillator() {
    const o = this.node({ frequency: {}, start: vi.fn(), stop: vi.fn() })
    this.oscillators.push(o)
    return o
  }
}

/** Módulos frescos: como recargar la página. */
async function load({ context = FakeContext, initial = 'running', unlock = true } = {}) {
  vi.resetModules()
  contexts = []
  Object.assign(FakeContext, { initial, unlock })
  vi.stubGlobal('AudioContext', context)
  audio = await import('../../src/features/arcade/retroAudio.js')
  vin = await import('../../src/features/arcade/vin.js')
  Arcade = (await import('../../src/features/arcade/Arcade.jsx')).default
}

beforeEach(() => localStorage.clear())
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('volumen y silencio', () => {
  it('arranca a medio volumen y guarda cada cambio', async () => {
    await load()
    expect(audio.getSettings()).toEqual({ volume: 50, muted: false })
    audio.setVolume(80)
    audio.toggleMuted()
    expect(localStorage.getItem('vv:arcade:volume')).toBe('80')
    expect(localStorage.getItem('vv:arcade:muted')).toBe('true')
    await load()
    expect(audio.getSettings()).toEqual({ volume: 80, muted: true })
  })

  it('el volumen se limita a 0–100; moverlo quita el silencio; en 0 no suena y al activar vuelve a oírse', async () => {
    await load()
    audio.setVolume(250)
    expect(audio.getSettings().volume).toBe(100)
    audio.setVolume(NaN)
    expect(audio.getSettings().volume).toBe(100)
    audio.toggleMuted()
    audio.setVolume(-5)
    expect(audio.getSettings()).toEqual({ volume: 0, muted: false })
    expect(audio.isSilent()).toBe(true)
    audio.toggleMuted()
    expect(audio.getSettings()).toEqual({ volume: 50, muted: false })
  })

  it.each([['{roto', 'quizá'], ['"80"', '1'], ['null', 'null'], ['{"a":1}', '[]']])('tolera basura guardada: %s / %s', async (volume, muted) => {
    localStorage.setItem('vv:arcade:volume', volume)
    localStorage.setItem('vv:arcade:muted', muted)
    await load()
    expect(audio.getSettings()).toEqual({ volume: 50, muted: false })
  })

  it('con localStorage bloqueado sigue funcionando durante la visita', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('bloqueado') })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('lleno') })
    await load()
    expect(() => audio.setVolume(30)).not.toThrow()
    expect(audio.getSettings()).toEqual({ volume: 30, muted: false })
  })
})

describe('sintetizador', () => {
  it.each([
    ['sin AudioContext (jsdom)', undefined],
    ['si el constructor falla', class { constructor() { throw new Error('límite') } }],
  ])('%s todos los efectos son inofensivos', async (_, context) => {
    await load({ context })
    for (const name of Object.keys(audio.SOUNDS)) expect(() => audio.playSound(name)).not.toThrow()
  })

  it('un solo contexto, una nota por oscilador y ondas square / triangle', async () => {
    await load()
    audio.playSound('eat')
    audio.playSound('move')
    expect(contexts).toHaveLength(1)
    const [ctx] = contexts
    expect(ctx.oscillators.map((o) => o.type)).toEqual(['square', 'square']) // el toque no tapa al punto
    ctx.currentTime = 5
    audio.playSound('move')
    expect(ctx.oscillators.at(-1).type).toBe('triangle')
  })

  it('monofónico: lo más importante corta a lo que suena', async () => {
    await load()
    audio.playSound('tap')
    const [first] = contexts[0].oscillators
    first.stop.mockClear()
    audio.playSound('over')
    expect(first.stop).toHaveBeenCalled()
    expect(contexts[0].oscillators).toHaveLength(1 + audio.SOUNDS.over.notes.length)
  })

  it('en silencio no crea sonido y el volumen llega al parlante', async () => {
    await load()
    audio.toggleMuted()
    audio.playSound('eat')
    expect(contexts).toHaveLength(0)
    audio.setVolume(100)
    audio.playSound('eat')
    const out = contexts[0].gains[0].gain
    const full = out.value
    audio.setVolume(50)
    expect(out.value).toBeCloseTo(full / 4)
    audio.toggleMuted()
    expect(out.value).toBe(0)
  })

  it('suspendido (iOS / Chrome): suena al desbloquearse; si sigue bloqueado, calla', async () => {
    await load({ initial: 'suspended' })
    audio.playSound('select')
    expect(contexts[0].oscillators).toHaveLength(0)
    await new Promise((r) => setTimeout(r))
    expect(contexts[0].resume).toHaveBeenCalled()
    expect(contexts[0].oscillators).toHaveLength(2)

    await load({ initial: 'suspended', unlock: false })
    audio.playSound('select')
    await new Promise((r) => setTimeout(r))
    expect(contexts[0].oscillators).toHaveLength(0)
    // el siguiente gesto vuelve a intentarlo
    const stop = audio.keepAudioAwake(document.body)
    contexts[0].resume.mockClear()
    fireEvent.pointerDown(document.body)
    expect(contexts[0].resume).toHaveBeenCalled()
    stop()
    contexts[0].resume.mockClear()
    fireEvent.pointerDown(document.body)
    expect(contexts[0].resume).not.toHaveBeenCalled()
  })

  it('un toque menor no reemplaza al saludo que espera el desbloqueo', async () => {
    await load({ initial: 'suspended' })
    audio.playSound('boot')
    audio.playSound('move')
    await new Promise((r) => setTimeout(r))
    expect(contexts[0].oscillators.map((o) => o.frequency.value)).toEqual(audio.SOUNDS.boot.notes.map(([f]) => f).filter(Boolean))
  })

  it('el sintetizador queda fuera del paquete inicial', () => {
    expect(readFileSync('src/features/catalog/Hero.jsx', 'utf8')).not.toMatch(/retroAudio|vin\.js|audioContext/)
  })
})

describe('Vin', () => {
  const line = () => screen.getByTestId('vin-line').textContent
  const mood = () => screen.getByTestId('vin-bar').querySelector('img').dataset.mood
  const status = () => screen.getByTestId('arcade-screen').dataset.status
  const press = (k) => fireEvent.keyDown(document.activeElement, { key: k })
  const tick = (ms) => act(() => vi.advanceTimersByTime(ms))

  it('saluda al abrir, acompaña la partida y se entristece al perder', async () => {
    await load()
    vi.spyOn(Math, 'random').mockReturnValue(0) // la comida, lejos de su camino
    vi.useFakeTimers()
    render(<Arcade />)
    expect(contexts).toHaveLength(0) // cargar no suena
    turnOn()
    expect(screen.queryByTestId('vin-name-label')).toBeNull() // en el menú Vin ya se presenta: sin la etiqueta VIN
    expect([mood(), line()]).toEqual(['hello', '¡Hola! Soy Vin'])
    fireEvent.click(screen.getByTestId('arcade-game-snake'))
    expect(contexts[0].oscillators.map((o) => o.frequency.value)).toEqual(audio.SOUNDS.boot.notes.map(([f]) => f).filter(Boolean))
    tick(900)
    press('Enter')
    expect([mood(), line()]).toEqual(['happy', '¡Vamos!'])
    press('p')
    expect(line()).toBe('Aquí te espero')
    press('p')
    tick(180 * 9)
    expect(status()).toBe('over')
    expect([mood(), line()]).toEqual(['sad', '¡Oh, no!'])
    tick(5000)
    expect(mood()).toBe('sad')
  })

  it('el último par no tapa la victoria y el récord tiene su fanfarria', async () => {
    await load()
    vi.spyOn(Math, 'random').mockReturnValue(0.999) // sin barajar: 0…7, 0…7
    renderOn(<Arcade />)
    fireEvent.click(screen.getByTestId('arcade-game-memory'))
    contexts[0].currentTime = 10
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 900) // el saludo ya terminó
    press('Enter')
    const cards = screen.getAllByTestId('memory-card')
    contexts[0].currentTime = 20
    fireEvent.click(cards[0])
    fireEvent.click(cards[8])
    expect(contexts[0].oscillators.slice(-3).map((o) => o.frequency.value)).toEqual(audio.SOUNDS.match.notes.map(([f]) => f))
    for (let i = 1; i < 8; i++) {
      fireEvent.click(cards[i])
      fireEvent.click(cards[i + 8])
    }
    expect(status()).toBe('won')
    expect([mood(), line()]).toEqual(['happy', '¡Qué récord!'])
    expect(contexts[0].oscillators.at(-1).frequency.value).toBe(2093)
  })

  it('al empezar otra partida se olvida el récord nuevo (no repite la fanfarria)', async () => {
    await load()
    const { useRecord } = await import('../../src/features/arcade/account.js')
    const { renderHook } = await import('@testing-library/react')
    const { result } = renderHook(() => useRecord('snake'))
    act(() => result.current.submit(50))
    expect(result.current.isNew).toBe(true)
    act(() => result.current.forgetNew())
    expect(result.current).toMatchObject({ isNew: false, record: 50 })
  })

  it('reacciona también en silencio y los toques de la cruceta no lo distraen', async () => {
    await load({ context: undefined })
    renderOn(<Arcade />)
    fireEvent.click(screen.getByTestId('arcade-mute'))
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 900)
    act(() => vin.cue('move'))
    expect(mood()).toBe('hello')
    act(() => vin.cue('over'))
    expect(mood()).toBe('sad')
  })

  it('control: el botón silencia, la barra baja a 0 y moverla reactiva; luego las flechas vuelven al juego', async () => {
    await load()
    renderOn(<Arcade />)
    const mute = screen.getByRole('button', { name: 'Silenciar' })
    const slider = screen.getByRole('slider', { name: 'Volumen' })
    expect(slider).toHaveValue('50')
    fireEvent.click(mute)
    expect(mute).toHaveAttribute('aria-pressed', 'true')
    expect(slider).toHaveValue('0')
    slider.focus()
    fireEvent.change(slider, { target: { value: '75' } })
    expect(mute).toHaveAttribute('aria-pressed', 'false')
    expect(slider).toHaveAttribute('aria-valuetext', '75 %')
    fireEvent.pointerUp(slider)
    expect(screen.getByTestId('arcade')).toHaveFocus()
  })

  it('textos de JUGAR con paridad exacta ES/EN, y cada frase existe', () => {
    const keys = (l) => Object.keys(MESSAGES[l]).filter((k) => k.startsWith('arcade.')).sort()
    expect(keys('en')).toEqual(keys('es'))
    const source = readFileSync('src/features/arcade/vin.js', 'utf8')
    const lines = [...source.matchAll(/^ {2}\w+: \['\w+', '(\w+)'\]/gm)].map((m) => m[1])
    expect(lines.length).toBeGreaterThan(10)
    for (const l of [...lines, 'cheer']) expect(MESSAGES.es[`arcade.vin.${l}`]).toBeTruthy()
  })
})
