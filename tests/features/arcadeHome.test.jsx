// Casita de la consola: vuelve al menú desde cualquier estado y no deja nada corriendo.
import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Arcade from '../../src/features/arcade/Arcade.jsx'
import { forgetRecords } from '../../src/features/arcade/records.js'
import { renderOn } from './arcadeHelpers.jsx'

const status = () => screen.getByTestId('arcade-screen').dataset.status
const home = () => screen.getByRole('button', { name: 'Volver al menú de juegos' })
const action = () => screen.getByTestId('arcade-action')
const press = (key) => fireEvent.keyDown(document.activeElement, { key })
const tick = (ms) => act(() => vi.advanceTimersByTime(ms))
/** Lo que llega de verdad cuando el dedo roza el borde, se mueve o hay otro en la cruceta: sin click. */
const touchWithoutClick = (el) => {
  fireEvent.pointerDown(el, { button: 0, pointerType: 'touch' })
  fireEvent.pointerCancel(el, { pointerType: 'touch' })
}

const REACH = {
  playing: () => press('Enter'),
  paused: () => { press('Enter'); press('p') },
  over: () => { press('Enter'); tick(180 * 9) },
  won: () => {
    press('Enter')
    const cards = screen.getAllByTestId('memory-card')
    for (let i = 0; i < 8; i++) { fireEvent.click(cards[i]); fireEvent.click(cards[i + 8]) }
  },
}

beforeEach(() => {
  localStorage.clear()
  forgetRecords()
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0.999) // Memoria sin barajar
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe.each(['playing', 'paused', 'over', 'won'])('casita desde %s', (state) => {
  const reach = () => {
    renderOn(<Arcade />)
    fireEvent.click(screen.getByTestId(`arcade-game-${state === 'won' ? 'memory' : 'snake'}`))
    REACH[state]()
    expect(status()).toBe(state)
  }

  it('responde al toque aunque el navegador no mande el click', () => {
    reach()
    touchWithoutClick(home())
    expect(status()).toBe('menu')
  })

  it('responde al click y limpia temporizadores, pausa, texto del botón y a Vin', () => {
    reach()
    fireEvent.click(home())
    expect(status()).toBe('menu')
    expect(action()).toHaveTextContent('Jugar')
    expect(screen.getByTestId('vin-line')).toHaveTextContent('¡Hola! Soy Vin')
    tick(0)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('responde a Enter y Espacio con el foco puesto', async () => {
    for (const key of ['{Enter}', ' ']) {
      reach()
      vi.useRealTimers()
      home().focus()
      await userEvent.keyboard(key)
      expect(status()).toBe('menu')
      document.body.innerHTML = ''
      vi.useFakeTimers()
    }
  })
})
