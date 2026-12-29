// Pulido de JUGAR: saludo de Vin con el nombre de quien juega, ícono nuevo del Gusanito y Autopista ágil desde el nivel 1.
import { act, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import VinBar from '../../src/features/arcade/VinBar.jsx'
import Arcade from '../../src/features/arcade/Arcade.jsx'
import { cue, resetVin } from '../../src/features/arcade/vin.js'
import * as road from '../../src/features/arcade/logic/road.js'
import { CustomerProvider, staticCustomer } from '../../src/lib/customer.jsx'
import { getPlayerName } from '../../src/shared/customers.js'
import { translate } from '../../src/shared/i18n/index.js'
import { renderOn } from './arcadeHelpers.jsx'

const user = { id: 'u1', email: 'ana.ruiz@example.com', user_metadata: { full_name: 'Lucía Meta' } }
const bar = (customer) => <CustomerProvider value={staticCustomer(customer)}><VinBar /></CustomerProvider>
/** Vin dice "¡Vamos!" al elegir un juego (el primer toque solo enciende la consola). */
const go = () => act(() => {
  vi.useFakeTimers()
  cue('boot')
  vi.advanceTimersByTime(3000) // el saludo de encendido no se deja interrumpir
  cue('select')
})
const line = () => screen.getByTestId('vin-line')

afterEach(() => {
  resetVin()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('saludo de Vin', () => {
  it('invitado: "¡Vamos!" tal cual, sin nombre', () => {
    render(bar())
    go()
    expect(line()).toHaveTextContent(/^¡Vamos!$/)
    expect(screen.queryByTestId('vin-name')).toBeNull()
  })

  it('con alias: "¡Vamos, <alias>!", el nombre sin traducir y el saludo completo en title', () => {
    render(bar({ status: 'signed-in', user, profile: { alias: 'Rey Tazo', full_name: 'Ana Ruiz' } }))
    go()
    expect(line()).toHaveTextContent('¡Vamos, Rey Tazo!')
    expect(line()).toHaveAttribute('title', '¡Vamos, Rey Tazo!')
    const name = screen.getByTestId('vin-name')
    expect(name).toHaveTextContent(/^Rey Tazo$/)
    expect(name).toHaveAttribute('translate', 'no')
    expect(name).toHaveClass('notranslate', 'truncate', 'min-w-0')
  })

  it('sin alias: primer nombre del perfil; sin perfil aún: el de los datos de acceso', () => {
    const { rerender } = render(bar({ status: 'signed-in', user, profile: { alias: null, full_name: 'Ana Ruiz' } }))
    go()
    expect(line()).toHaveTextContent('¡Vamos, Ana!')
    rerender(bar({ status: 'signed-in', user, profile: null, profileReady: false }))
    expect(line()).toHaveTextContent('¡Vamos, Lucía!')
  })

  it('un alias largo se corta solo en el nombre: el volumen sigue en su sitio', () => {
    const alias = 'ReyDeLosAlbumesMundiales' // 24 caracteres, el máximo del alias
    render(bar({ status: 'signed-in', user, profile: { alias } }))
    go()
    expect(line()).toHaveAttribute('title', `¡Vamos, ${alias}!`)
    expect(line()).toHaveClass('flex', 'min-w-0')
    expect(within(line()).getByText('¡Vamos,', { exact: false })).toHaveClass('shrink-0')
    expect(screen.getByTestId('vin-name')).toHaveClass('truncate')
    expect(within(screen.getByTestId('vin-bar')).getByTestId('arcade-volume')).toBeInTheDocument()
  })

  it('reacciona al entrar, editar el alias y salir', () => {
    const { rerender } = render(bar())
    go()
    expect(line()).toHaveTextContent(/^¡Vamos!$/)
    rerender(bar({ status: 'signed-in', user, profile: { full_name: 'Ana Ruiz' } }))
    expect(line()).toHaveTextContent('¡Vamos, Ana!')
    rerender(bar({ status: 'signed-in', user, profile: { alias: 'Rey', full_name: 'Ana Ruiz' } }))
    expect(line()).toHaveTextContent('¡Vamos, Rey!')
    rerender(bar())
    expect(line()).toHaveTextContent(/^¡Vamos!$/)
  })

  it('las demás frases no llevan nombre', () => {
    render(bar({ status: 'signed-in', user, profile: { alias: 'Rey' } }))
    act(() => cue('boot'))
    expect(line()).toHaveTextContent(/^¡Hola! Soy Vin$/)
  })

  it('textos ES/EN y nombre: alias → primer nombre → datos de acceso; nunca el correo', () => {
    expect(translate('es', 'arcade.vin.goName', { name: 'Ana' })).toBe('¡Vamos, Ana!')
    expect(translate('en', 'arcade.vin.goName', { name: 'Ana' })).toBe("Let's go, Ana!")
    expect(translate('en', 'arcade.vin.go')).toBe("Let's go!")
    expect(getPlayerName({ user: null, profile: { alias: 'Rey' } })).toBe('')
    expect(getPlayerName({ user, profile: { alias: '  Rey \n Tazo ' } })).toBe('Rey Tazo')
    expect(getPlayerName({ user, profile: { full_name: 'Ana Ruiz' } })).toBe('Ana')
    expect(getPlayerName({ user, profile: null })).toBe('Lucía')
    expect(getPlayerName({ user: { id: 'u1', email: 'x@y.com' }, profile: null })).toBe('')
  })
})

const arcade = (customer) => <CustomerProvider value={staticCustomer(customer)}><Arcade products={[]} /></CustomerProvider>

describe('cabecera del menú', () => {
  it('en el menú no va la etiqueta VIN: solo "¡Hola! Soy Vin"; en la partida, sí', () => {
    renderOn(arcade())
    expect(screen.queryByTestId('vin-name-label')).toBeNull()
    expect(within(screen.getByTestId('vin-bar')).queryByText('VIN')).toBeNull()
    expect(line()).toHaveTextContent(/^¡Hola! Soy Vin$/)
    act(() => screen.getByTestId('arcade-game-snake').click())
    expect(screen.getByTestId('vin-name-label')).toHaveTextContent('VIN')
  })

  it('invitado: "¡DIVIRTÁMONOS!" y el subtítulo nuevo', () => {
    renderOn(arcade())
    expect(screen.getByRole('heading', { name: '¡DIVIRTÁMONOS!' })).toBeInTheDocument()
    expect(screen.queryByText('MINIJUEGOS', { selector: 'h2' })).toBeNull()
    expect(screen.queryByTestId('arcade-menu-name')).toBeNull()
    expect(screen.getByTestId('arcade-menu-line')).toHaveTextContent(/^¡Elige un juego y empecemos!$/)
  })

  it('con sesión: "¡DIVIRTÁMONOS <NOMBRE>!" en mayúsculas, el nombre sin traducir', () => {
    renderOn(arcade({ status: 'signed-in', user, profile: { alias: 'Rey Tazo' } }))
    const title = screen.getByTestId('arcade-menu-title')
    expect(title.tagName).toBe('H2')
    expect(title).toHaveTextContent('¡DIVIRTÁMONOS REY TAZO!')
    expect(title).toHaveAttribute('title', '¡DIVIRTÁMONOS REY TAZO!')
    const name = screen.getByTestId('arcade-menu-name')
    expect(name).toHaveAttribute('translate', 'no')
    expect(name).toHaveClass('notranslate', 'truncate', 'min-w-0')
  })

  it('sin alias usa el primer nombre; con solo correo, el título de invitado', () => {
    const { unmount } = renderOn(arcade({ status: 'signed-in', user, profile: { full_name: 'ángela Ruiz' } }))
    expect(screen.getByTestId('arcade-menu-title')).toHaveTextContent('¡DIVIRTÁMONOS ÁNGELA!')
    unmount()
    renderOn(arcade({ status: 'signed-in', user: { id: 'u2', email: 'x@y.com' }, profile: null }))
    expect(screen.getByTestId('arcade-menu-title')).toHaveTextContent(/^¡DIVIRTÁMONOS!$/)
  })

  it('un alias largo: título completo en title y una sola línea (flex + min-w-0)', () => {
    const alias = 'ReyDeLosAlbumesMundiales'
    renderOn(arcade({ status: 'signed-in', user, profile: { alias } }))
    const title = screen.getByTestId('arcade-menu-title')
    expect(title).toHaveAttribute('title', `¡DIVIRTÁMONOS ${alias.toUpperCase()}!`)
    expect(title).toHaveClass('flex', 'min-w-0')
    expect(screen.getByTestId('arcade-menu-name')).toHaveClass('truncate')
  })

  it('textos ES/EN', () => {
    expect(translate('es', 'arcade.fun')).toBe('¡DIVIRTÁMONOS!')
    expect(translate('en', 'arcade.fun')).toBe("LET'S HAVE FUN!")
    expect(translate('es', 'arcade.funName', { name: 'ANA' })).toBe('¡DIVIRTÁMONOS ANA!')
    expect(translate('en', 'arcade.funName', { name: 'ANA' })).toBe("LET'S HAVE FUN ANA!")
    expect(translate('es', 'arcade.pick')).toBe('¡Elige un juego y empecemos!')
    expect(translate('en', 'arcade.pick')).toBe("Pick a game and let's start!")
  })
})

describe('el nombre cortado queda pegado al cierre', () => {
  /** jsdom no mide: se simula un hueco de 100 px y letras de 10 px (el "…" también). */
  it('si no cabe, se escribe "…" a mano justo antes del "!"', () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function rect() {
      return { width: this.dataset.testid === 'vin-name' ? 0 : this.textContent.length * 10 }
    })
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function width() {
      return this.dataset.testid === 'vin-line' ? 200 : 0
    })
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ measureText: (s) => ({ width: Array.from(s).length * 10 }) })
    render(bar({ status: 'signed-in', user, profile: { alias: 'ReyDeLosAlbumesMundiales' } }))
    go()
    // 200 − "¡Vamos, " (80) − "!" (10) − 1 = 109 px → 9 letras + "…"
    expect(screen.getByTestId('vin-name')).toHaveTextContent(/^ReyDeLosA…$/)
    expect(line()).toHaveTextContent(/^¡Vamos, ReyDeLosA…!$/)
    expect(line()).toHaveAttribute('title', '¡Vamos, ReyDeLosAlbumesMundiales!')
  })
})

describe('ícono del Gusanito', () => {
  it('el menú lo dibuja con cabeza, ojo, cuerpo segmentado y manzana en la cuadrícula de 16 px', () => {
    renderOn(<Arcade products={[]} />)
    const svg = screen.getByTestId('arcade-game-snake').querySelector('svg')
    expect(svg).toHaveAttribute('data-icon', 'snake')
    expect(svg).toHaveAttribute('viewBox', '0 0 16 16')
    expect(svg).toHaveAttribute('shape-rendering', 'crispEdges')
    const fills = [...svg.querySelectorAll('path')].map((p) => p.getAttribute('fill'))
    for (const color of ['--color-brand-navy', '--color-arcade-mint', '--color-brand-white', '--color-arcade-coral']) {
      expect(fills).toContain(`var(${color})`)
    }
    // sin hex sueltos: solo variables de la marca
    expect(fills.every((f) => f.startsWith('var(--'))).toBe(true)
  })
})

/** Jugador que en cada cuadro va, carril a carril, hacia el hueco libre más cercano de la fila que se le viene encima. */
function dodge(state) {
  const speed = road.roadSpeed(state.level)
  const ahead = state.cars.filter((c) => c.y < road.CAR.y + road.CAR.h)
  if (!ahead.length) return state
  const nearest = Math.max(...ahead.map((c) => c.y))
  const taken = new Set(ahead.filter((c) => c.y === nearest).map((c) => c.lane))
  const free = [0, 1, 2, 3].filter((l) => !taken.has(l))
  const target = free.reduce((a, b) => (Math.abs(b - state.lane) < Math.abs(a - state.lane) ? b : a))
  if (target === state.lane) return state
  const next = state.lane + Math.sign(target - state.lane)
  const hit = state.cars.some((c) => c.lane === next && c.y + speed + road.CAR.h > road.CAR.y + 1 && c.y + speed < road.CAR.y + road.CAR.h - 1)
  return hit ? state : road.toLane(state, next)
}

const seeded = (seed = 1) => () => {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}

describe('Autopista ágil desde el nivel 1', () => {
  it('el nivel 1 arranca más rápido que antes (0,5) y la curva sube pareja hasta el tope', () => {
    expect(road.roadSpeed(1)).toBeGreaterThanOrEqual(0.7)
    for (let level = 1; level < 20; level++) {
      const jump = road.roadSpeed(level + 1) - road.roadSpeed(level)
      expect(jump).toBeGreaterThanOrEqual(0)
      expect(jump).toBeLessThanOrEqual(0.06)
    }
    expect(road.roadSpeed(99)).toBe(road.MAX_SPEED)
    expect(road.doubleChance(1)).toBeGreaterThan(0.33)
    expect(road.doubleChance(99)).toBe(0.75)
  })

  it('el tráfico del nivel 1 aparece seguido: una fila por segundo o menos', () => {
    const rng = seeded(7)
    let s = road.newRoad()
    let rows = 0
    for (let i = 0; i < 60 * 10; i++) {
      const before = s.cars.length
      s = road.step(dodge(s), {}, rng)
      if (s.cars.length > before) rows++
    }
    expect(rows).toBeGreaterThanOrEqual(10)
  })

  it.each([1, 4, 8, 12])('nivel %i: siempre hay por dónde pasar (quien esquiva no choca nunca)', (level) => {
    const rng = seeded(level * 31)
    let s = { ...road.newRoad(), level, passed: (level - 1) * road.CARS_PER_LEVEL }
    for (let i = 0; i < 60 * 90; i++) {
      s = road.step(dodge(s), {}, rng)
      expect(s.lives).toBe(road.LIVES)
    }
    expect(s.passed).toBeGreaterThan(50)
  })

  it('ninguna fila tapa los 4 carriles, en ningún nivel', () => {
    const rng = seeded(11)
    let safe = 1
    for (let level = 1; level <= 15; level++) {
      for (let i = 0; i < 300; i++) {
        const row = road.trafficRow(safe, level, rng)
        expect(new Set(row.cars.map((c) => c.lane)).size).toBeLessThan(road.LANES)
        expect(row.cars.map((c) => c.lane)).not.toContain(row.safe)
        safe = row.safe
      }
    }
  })
})
