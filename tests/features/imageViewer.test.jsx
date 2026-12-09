import { createEvent, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LocaleProvider } from '../../src/lib/locale.jsx'
import ImageViewer, {
  IDENTITY, MAX_SCALE, MIN_SCALE, TAP_SCALE, clampView, wheelPixels, zoomAt,
} from '../../src/features/product/ImageViewer.jsx'
import { renderApp } from './helpers.jsx'

// jsdom no trae PointerEvent: sin esto los eventos de puntero no llevan clientX / pointerId
if (typeof globalThis.PointerEvent === 'undefined') {
  globalThis.PointerEvent = class PointerEvent extends MouseEvent {
    constructor(type, init = {}) {
      super(type, init)
      this.pointerId = init.pointerId ?? 1
      this.pointerType = init.pointerType ?? 'mouse'
    }
  }
}

const IMAGES = [
  { full: '/a-full.webp', thumb: '/a-thumb.webp', w: 1000, h: 1000 },
  { full: '/b-full.webp', thumb: '/b-thumb.webp', w: 1000, h: 1000 },
  { full: '/c-full.webp', thumb: '/c-thumb.webp', w: 1000, h: 1000 },
]
const BOX = { left: 0, top: 0, width: 400, height: 400, right: 400, bottom: 400, x: 0, y: 0 }

function renderViewer(props = {}) {
  const onClose = vi.fn()
  render(
    <LocaleProvider>
      <ImageViewer images={IMAGES} title="Álbum Mundial" onClose={onClose} {...props} />
    </LocaleProvider>,
  )
  const stage = screen.getByTestId('viewer-stage')
  stage.getBoundingClientRect = () => BOX
  return { onClose, stage, viewer: screen.getByRole('dialog', { name: 'Imagen ampliada de Álbum Mundial' }) }
}

const scale = (stage) => Number(stage.dataset.scale)
const transform = (stage) => stage.firstElementChild.style.transform
const shown = () => screen.getByRole('img', { name: /Álbum Mundial/ })

beforeEach(() => localStorage.clear())

describe('zoom: funciones puras', () => {
  it('zoomAt mantiene el punto bajo el puntero', () => {
    const v = zoomAt(IDENTITY, 100, 300, 2, 400, 400)
    expect(v).toEqual({ scale: 2, x: -100, y: -300 })
    // el punto (100, 300) de la foto sigue en (100, 300) de la pantalla
    expect((100 - v.x) / v.scale).toBe(100)
    expect((300 - v.y) / v.scale).toBe(300)
  })

  it('zoomAt topa la escala entre MIN y MAX y clampView no deja ver fuera de la foto', () => {
    expect(zoomAt(IDENTITY, 200, 200, 99, 400, 400).scale).toBe(MAX_SCALE)
    expect(zoomAt({ scale: 2, x: -100, y: -100 }, 200, 200, 0.1, 400, 400)).toEqual({ scale: MIN_SCALE, x: 0, y: 0 })
    expect(clampView({ scale: 2, x: 50, y: -900 }, 400, 400)).toEqual({ scale: 2, x: 0, y: -400 })
  })

  it('wheelPixels convierte líneas y páginas a píxeles', () => {
    expect(wheelPixels({ deltaY: 3, deltaMode: 1 })).toBe(48)
    expect(wheelPixels({ deltaY: -100, deltaMode: 0 })).toBe(-100)
    expect(wheelPixels({ deltaY: 1, deltaMode: 2 })).toBe(400)
  })
})

describe('Visor de imagen ampliada', () => {
  it('rueda: acerca hacia el puntero, evita el scroll de la página y aleja hasta el tamaño original', () => {
    const { stage } = renderViewer()
    const wheel = createEvent.wheel(stage, { deltaY: -400, clientX: 100, clientY: 100, cancelable: true })
    fireEvent(stage, wheel)
    expect(wheel.defaultPrevented).toBe(true)
    const s = Number(transform(stage).match(/scale\(([\d.]+)\)/)[1])
    expect(s).toBeGreaterThan(1.5)
    // el punto (100, 100) queda fijo: translate = 100 − 100·s
    const [x, y] = transform(stage).match(/-?[\d.]+px/g).map(parseFloat)
    expect(x).toBeCloseTo(100 - 100 * s, 1)
    expect(y).toBeCloseTo(100 - 100 * s, 1)
    for (let i = 0; i < 5; i++) fireEvent.wheel(stage, { deltaY: 600, clientX: 100, clientY: 100 })
    expect(scale(stage)).toBe(1)
    expect(transform(stage)).toContain('translate3d(0px, 0px, 0)')
  })

  it('arrastrar mueve la foto ampliada (sin salirse del marco)', () => {
    const { stage } = renderViewer()
    fireEvent.doubleClick(stage, { clientX: 200, clientY: 200 })
    expect(scale(stage)).toBe(TAP_SCALE)
    const before = transform(stage)
    fireEvent.pointerDown(stage, { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 200, clientY: 200 })
    fireEvent.pointerMove(stage, { pointerId: 1, pointerType: 'mouse', clientX: 250, clientY: 180 })
    expect(transform(stage)).not.toBe(before)
    fireEvent.pointerMove(stage, { pointerId: 1, pointerType: 'mouse', clientX: 5000, clientY: 5000 })
    expect(transform(stage)).toContain('translate3d(0px, 0px, 0)')
    fireEvent.pointerUp(stage, { pointerId: 1, pointerType: 'mouse', clientX: 5000, clientY: 5000 })
    // doble clic vuelve al tamaño original
    fireEvent.doubleClick(stage, { clientX: 200, clientY: 200 })
    expect(scale(stage)).toBe(1)
  })

  it('doble toque en el celular alterna el zoom en ese punto', () => {
    const { stage } = renderViewer()
    const tap = () => {
      fireEvent.pointerDown(stage, { pointerId: 7, pointerType: 'touch', clientX: 120, clientY: 80 })
      fireEvent.pointerUp(stage, { pointerId: 7, pointerType: 'touch', clientX: 120, clientY: 80 })
    }
    tap()
    expect(scale(stage)).toBe(1)
    tap()
    expect(scale(stage)).toBe(TAP_SCALE)
  })

  it('flechas, miniaturas y teclado cambian de foto sin cerrar; el zoom se reinicia', async () => {
    const { stage, onClose, viewer } = renderViewer({ start: 1 })
    expect(shown()).toHaveAttribute('src', '/b-full.webp')
    expect(within(viewer).getByTestId('viewer-counter')).toHaveTextContent('2/3')
    fireEvent.doubleClick(stage, { clientX: 10, clientY: 10 })
    await userEvent.click(within(viewer).getByRole('button', { name: 'Foto siguiente' }))
    expect(shown()).toHaveAttribute('src', '/c-full.webp')
    expect(scale(stage)).toBe(1)
    await userEvent.click(within(viewer).getByRole('button', { name: 'Foto siguiente' }))
    expect(shown()).toHaveAttribute('src', '/a-full.webp')
    const thumbs = within(within(viewer).getByRole('list', { name: 'Elegir foto' })).getAllByRole('button')
    expect(thumbs).toHaveLength(3)
    await userEvent.click(within(viewer).getByRole('button', { name: 'Ver foto 3' }))
    expect(shown()).toHaveAttribute('src', '/c-full.webp')
    expect(within(viewer).getByRole('button', { name: 'Ver foto 3' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.keyboard('{ArrowLeft}')
    expect(shown()).toHaveAttribute('src', '/b-full.webp')
    await userEvent.keyboard('+')
    expect(scale(stage)).toBeGreaterThan(1)
    await userEvent.keyboard('0')
    expect(scale(stage)).toBe(1)
    expect(onClose).not.toHaveBeenCalled()
    await userEvent.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('una sola foto: sin flechas ni miniaturas', () => {
    const { viewer } = renderViewer({ images: IMAGES.slice(0, 1) })
    expect(within(viewer).queryByRole('button', { name: 'Foto siguiente' })).toBeNull()
    expect(within(viewer).queryByRole('list', { name: 'Elegir foto' })).toBeNull()
    expect(shown()).toHaveAccessibleName('Álbum Mundial')
  })

  it('botones de zoom: + acerca, − y "tamaño original" vuelven', async () => {
    const { stage, viewer } = renderViewer()
    expect(within(viewer).getByRole('button', { name: 'Alejar' })).toBeDisabled()
    await userEvent.click(within(viewer).getByRole('button', { name: 'Acercar' }))
    expect(scale(stage)).toBe(1.5)
    expect(within(viewer).getByTestId('viewer-zoom')).toHaveTextContent('150%')
    await userEvent.click(within(viewer).getByRole('button', { name: 'Tamaño original' }))
    expect(scale(stage)).toBe(1)
  })

  it('anti-copia: sin clic derecho, sin arrastrar y sin selección, sin bloquear la rueda', () => {
    const { stage } = renderViewer()
    const img = shown()
    expect(img).toHaveAttribute('draggable', 'false')
    expect(img).toHaveClass('select-none', 'vv-protect')
    expect(stage).toHaveClass('vv-protect', 'select-none', 'touch-none')
    for (const target of [img, stage]) {
      const menu = createEvent.contextMenu(target, { cancelable: true })
      fireEvent(target, menu)
      expect(menu.defaultPrevented).toBe(true)
      const drag = createEvent.dragStart(target, { cancelable: true })
      fireEvent(target, drag)
      expect(drag.defaultPrevented).toBe(true)
    }
    fireEvent.wheel(stage, { deltaY: -300, clientX: 200, clientY: 200 })
    expect(scale(stage)).toBeGreaterThan(1)
  })

  it('el foco queda en "Cerrar" y vuelve al botón que lo abrió', async () => {
    renderApp('/p/vr1149')
    const lupa = screen.getByTestId('gallery-zoom')
    await userEvent.click(lupa)
    expect(screen.getByRole('button', { name: 'Cerrar imagen ampliada' })).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByTestId('image-viewer')).toBeNull()
    expect(lupa).toHaveFocus()
  })

  it('dentro de la vista rápida, Escape cierra solo el visor (la ficha sigue abierta)', async () => {
    renderApp('/')
    const card = screen.getByTestId('card-VR1149')
    await userEvent.click(within(card).getByRole('link', { name: /^Ver detalles de/ }))
    const quick = await screen.findByTestId('quickview')
    await userEvent.click(within(quick).getByTestId('gallery-zoom'))
    expect(screen.getByTestId('image-viewer')).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByTestId('image-viewer')).toBeNull()
    expect(screen.getByTestId('quickview')).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByTestId('quickview')).toBeNull()
  })
})
