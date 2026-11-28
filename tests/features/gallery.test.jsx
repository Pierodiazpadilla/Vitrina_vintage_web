import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Gallery from '../../src/features/product/Gallery.jsx'
import { zoomOrigin, ZOOM } from '../../src/features/product/ZoomImage.jsx'

const images = [1, 2, 3].map((n) => ({ path: `p/${n}`, full: `/f${n}.webp`, thumb: `/t${n}.webp`, w: 1000, h: 1000 }))
const layer = () => screen.getByTestId('zoom-layer')
const rect = { left: 100, top: 50, width: 200, height: 400, right: 300, bottom: 450, x: 100, y: 50 }

function setup(imgs = images) {
  const utils = render(<Gallery images={imgs} title="Álbum" />)
  layer().getBoundingClientRect = () => rect
  return utils
}

const tap = (el, x, y) => {
  fireEvent.touchStart(el, { touches: [{ clientX: x, clientY: y }] })
  fireEvent.touchEnd(el, { changedTouches: [{ clientX: x, clientY: y }] })
}

describe('zoomOrigin', () => {
  it('convierte el punto a % de la caja y lo limita a 0–100', () => {
    expect(zoomOrigin(rect, 200, 250)).toEqual({ x: 50, y: 50 })
    expect(zoomOrigin(rect, 100, 50)).toEqual({ x: 0, y: 0 })
    expect(zoomOrigin(rect, 999, -5)).toEqual({ x: 100, y: 0 })
    expect(zoomOrigin({ left: 0, top: 0, width: 0, height: 0 }, 5, 5)).toEqual({ x: 50, y: 50 })
  })
})

describe('Galería con zoom', () => {
  it('miniaturas cambian la foto principal', async () => {
    setup()
    expect(screen.getByAltText('Álbum, foto 1 de 3')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Ver foto 3' }))
    expect(screen.getByAltText('Álbum, foto 3 de 3')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ver foto 3' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('flechas del teclado cambian de foto', () => {
    setup()
    fireEvent.keyDown(layer(), { key: 'ArrowRight' })
    expect(screen.getByAltText('Álbum, foto 2 de 3')).toBeInTheDocument()
    fireEvent.keyDown(layer(), { key: 'ArrowLeft' })
    fireEvent.keyDown(layer(), { key: 'ArrowLeft' })
    expect(screen.getByAltText('Álbum, foto 3 de 3')).toBeInTheDocument()
  })

  it('escritorio: el mouse amplía la foto grande siguiendo el cursor y al salir vuelve', () => {
    setup()
    fireEvent.mouseMove(layer(), { clientX: 150, clientY: 150 })
    expect(layer().dataset.zoomed).toBe('hover')
    expect(layer().style.backgroundImage).toContain('/f1.webp')
    expect(layer().style.backgroundSize).toBe(`${ZOOM * 100}%`)
    expect(layer().style.backgroundPosition).toBe('25% 25%')
    // las flechas siguen disponibles con zoom de mouse
    expect(screen.getByRole('button', { name: 'Foto siguiente' })).toBeInTheDocument()
    fireEvent.mouseLeave(layer())
    expect(layer().dataset.zoomed).toBeUndefined()
  })

  it('móvil: tocar amplía, arrastrar recorre sin cambiar de foto y otro toque reduce', () => {
    setup()
    tap(layer(), 200, 250)
    expect(layer().dataset.zoomed).toBe('tap')
    expect(screen.queryByRole('button', { name: 'Foto siguiente' })).toBeNull()
    // el mouse emulado tras el toque no cambia el modo
    fireEvent.mouseLeave(layer())
    expect(layer().dataset.zoomed).toBe('tap')
    // arrastre largo: recorre la foto, no cambia de foto
    fireEvent.touchStart(layer(), { touches: [{ clientX: 280, clientY: 250 }] })
    fireEvent.touchMove(layer(), { touches: [{ clientX: 120, clientY: 250 }] })
    fireEvent.touchEnd(layer(), { changedTouches: [{ clientX: 120, clientY: 250 }] })
    expect(layer().style.backgroundPosition).toBe('10% 50%')
    expect(screen.getByAltText('Álbum, foto 1 de 3')).toBeInTheDocument()
    tap(layer(), 200, 250)
    expect(layer().dataset.zoomed).toBeUndefined()
  })

  it('móvil sin zoom: deslizar cambia de foto', () => {
    setup()
    fireEvent.touchStart(layer(), { touches: [{ clientX: 280, clientY: 200 }] })
    fireEvent.touchMove(layer(), { touches: [{ clientX: 150, clientY: 200 }] })
    fireEvent.touchEnd(layer(), { changedTouches: [{ clientX: 150, clientY: 200 }] })
    expect(screen.getByAltText('Álbum, foto 2 de 3')).toBeInTheDocument()
    expect(layer().dataset.zoomed).toBeUndefined()
  })

  it('teclado: Enter amplía y Escape reduce', () => {
    setup()
    fireEvent.keyDown(layer(), { key: 'Enter' })
    expect(layer()).toHaveAttribute('aria-pressed', 'true')
    fireEvent.keyDown(layer(), { key: 'Escape' })
    expect(layer()).toHaveAttribute('aria-pressed', 'false')
  })

  it('protección: sin clic derecho ni arrastre en la capa ni en las fotos', () => {
    setup()
    expect(fireEvent.contextMenu(layer())).toBe(false) // preventDefault
    for (const img of screen.getAllByRole('img', { hidden: true })) {
      expect(img).toHaveAttribute('draggable', 'false')
      expect(img.className).toMatch(/select-none/)
      expect(fireEvent.contextMenu(img)).toBe(false)
    }
  })

  it('una sola foto: sin flechas ni miniaturas', () => {
    setup(images.slice(0, 1))
    expect(screen.queryByRole('button', { name: 'Foto siguiente' })).toBeNull()
    expect(screen.queryByRole('list', { name: 'Elegir foto' })).toBeNull()
    expect(screen.getByAltText('Álbum')).toBeInTheDocument()
  })
})
