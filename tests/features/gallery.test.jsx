import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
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

describe('Fila de miniaturas con 5 fotos o más', () => {
  const many = (n) => Array.from({ length: n }, (_, i) => ({ path: `p/${i}`, full: `/f${i}.webp`, thumb: `/t${i}.webp`, w: 1000, h: 1000 }))
  const strip = () => screen.getByRole('list', { name: 'Elegir foto' })

  // jsdom no calcula medidas: una fila de `view` px con miniaturas de 64 px cada 72 px.
  function measure(list, view) {
    const n = list.children.length
    Object.defineProperty(list, 'clientWidth', { value: view, configurable: true })
    Object.defineProperty(list, 'scrollWidth', { value: Math.max(view, n * 72 - 8), configurable: true })
    list.getBoundingClientRect = () => ({ left: 16, width: view })
    ;[...list.children].forEach((li, i) => { li.getBoundingClientRect = () => ({ left: 16 + i * 72, width: 64 }) })
    list.scrollTo = vi.fn()
  }

  it.each([5, 7])('con %i fotos se desliza dentro de su contenedor, que puede encogerse', (n) => {
    const { container } = setup(many(n))
    expect(strip().children).toHaveLength(n)
    expect(strip()).toHaveClass('overflow-x-auto', 'max-w-full')
    for (const li of strip().children) expect(li).toHaveClass('shrink-0')
    // con 7, miniaturas más chicas solo en escritorio angosto
    for (const li of strip().children) expect(li.firstChild.classList.contains('lg:max-xl:h-14')).toBe(n > 6)
    expect(strip().firstChild.firstChild).toHaveClass('h-16', 'w-16')
    // la galería es una celda de grid: sin min-w-0 ensancha la página
    expect(container.firstChild).toHaveClass('min-w-0')
  })

  it('al cambiar de foto, la miniatura activa se lleva a la vista moviendo solo la fila', () => {
    setup(many(5))
    measure(strip(), 328)
    fireEvent.click(screen.getByRole('button', { name: 'Foto anterior' })) // de la 1 a la 5
    expect(strip().scrollTo).toHaveBeenCalledTimes(1)
    expect(strip().scrollTo.mock.calls[0][0].left).toBe(4 * 72 - (328 - 64) / 2)
  })

  it('si todas caben, la fila no se mueve', () => {
    setup(many(5))
    measure(strip(), 600)
    fireEvent.click(screen.getByRole('button', { name: 'Foto anterior' }))
    expect(strip().scrollTo).not.toHaveBeenCalled()
  })
})

describe('Miniaturas que cargan en blanco (Chrome con HTTP/3)', () => {
  const thumbs = () => [...screen.getByRole('list', { name: 'Elegir foto' }).querySelectorAll('img')]
  let alpha
  beforeEach(() => {
    alpha = 0
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ({
      drawImage: vi.fn(),
      getImageData: () => ({ data: new Uint8ClampedArray(64).fill(alpha) }),
    }))
    Object.defineProperty(HTMLImageElement.prototype, 'currentSrc', { configurable: true, get() { return this.src } })
  })
  afterEach(() => {
    vi.restoreAllMocks()
    delete HTMLImageElement.prototype.currentSrc
  })
  const load = (img) => act(async () => { fireEvent.load(img) })

  it('una foto en blanco se vuelve a pedir con otra URL; las demás no se tocan', async () => {
    setup()
    await load(thumbs()[1])
    await waitFor(() => expect(thumbs()[1]).toHaveAttribute('src', '/t2.webp?r=1'))
    expect(thumbs()[0]).toHaveAttribute('src', '/t1.webp')
    alpha = 255
    await load(thumbs()[1])
    expect(thumbs()[1]).toHaveAttribute('src', '/t2.webp?r=1')
  })

  it('una foto sana no se vuelve a pedir', async () => {
    alpha = 255
    setup()
    await load(thumbs()[0])
    expect(thumbs()[0]).toHaveAttribute('src', '/t1.webp')
  })

  it('deja de insistir tras dos reintentos', async () => {
    setup()
    for (let i = 0; i < 4; i++) await load(thumbs()[0])
    expect(thumbs()[0]).toHaveAttribute('src', '/t1.webp?r=2')
  })

  it('si el servidor no admite crossOrigin, la foto se carga sin él y no se comprueba', async () => {
    setup()
    expect(thumbs()[0]).toHaveAttribute('crossorigin', 'anonymous')
    fireEvent.error(thumbs()[0])
    expect(thumbs()[0]).not.toHaveAttribute('crossorigin')
    await load(thumbs()[0])
    expect(thumbs()[0]).toHaveAttribute('src', '/t1.webp')
  })
})
