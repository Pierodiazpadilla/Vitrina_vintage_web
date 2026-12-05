import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../../src/App.jsx'
import BannerCarousel, { AUTOPLAY_MS } from '../../src/features/catalog/BannerCarousel.jsx'
import { BANNERS_CACHE_KEY, fetchActiveBanners } from '../../src/lib/banners.js'
import { PRODUCTS } from '../fixtures/products.js'
import { fakeApi, renderAdmin } from './adminHelpers.jsx'

const banner = (id, extra = {}) => ({ id, title: `Banner ${id}`, subtitle: null, image_url: `/${id}.webp`, link_url: null, is_active: true, sort_order: 0, ...extra })

const renderCarousel = (banners) => render(<MemoryRouter><BannerCarousel banners={banners} /></MemoryRouter>)
const visibleSlide = () => screen.getAllByTestId(/^banner-\d/).find((li) => !li.hidden)

beforeEach(() => localStorage.clear())

describe('BannerCarousel', () => {
  it('sin banners no ocupa espacio', () => {
    const { container } = renderCarousel([])
    expect(container).toBeEmptyDOMElement()
  })

  it('un banner: sin controles; enlace interno con Link y externo en pestaña nueva', () => {
    renderCarousel([banner('a', { link_url: '/p/db1082', subtitle: 'Solo esta semana' })])
    expect(screen.queryByRole('button', { name: 'Banner siguiente' })).toBeNull()
    const link = screen.getByRole('link', { name: /Banner a/ })
    expect(link).toHaveAttribute('href', '/p/db1082')
    expect(link).not.toHaveAttribute('target')
    expect(screen.getByText('Solo esta semana')).toBeInTheDocument()
    const img = screen.getByAltText('Banner a')
    expect(img).toHaveAttribute('draggable', 'false')
    expect(fireEvent.contextMenu(img)).toBe(false)
  })

  it('varios: flechas, puntos y deslizar', async () => {
    renderCarousel([banner('a', { link_url: 'https://instagram.com/x' }), banner('b'), banner('c')])
    expect(within(visibleSlide()).getByRole('link')).toHaveAttribute('target', '_blank')
    await userEvent.click(screen.getByRole('button', { name: 'Banner siguiente' }))
    expect(within(visibleSlide()).getByAltText('Banner b')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Ver banner 3' }))
    expect(within(visibleSlide()).getByAltText('Banner c')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ver banner 3' })).toHaveAttribute('aria-current', 'true')
    const box = screen.getByTestId('banner-frame')
    fireEvent.touchStart(box, { touches: [{ clientX: 300 }] })
    fireEvent.touchEnd(box, { changedTouches: [{ clientX: 100 }] })
    expect(within(visibleSlide()).getByAltText('Banner a')).toBeInTheDocument()
  })

  it('avanza solo cada AUTOPLAY_MS y se pausa con el mouse encima', () => {
    vi.useFakeTimers()
    try {
      renderCarousel([banner('a'), banner('b')])
      act(() => vi.advanceTimersByTime(AUTOPLAY_MS))
      expect(within(visibleSlide()).getByAltText('Banner b')).toBeInTheDocument()
      fireEvent.mouseEnter(screen.getByTestId('banner-frame'))
      act(() => vi.advanceTimersByTime(AUTOPLAY_MS * 3))
      expect(within(visibleSlide()).getByAltText('Banner b')).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('respeta prefers-reduced-motion: no avanza solo', () => {
    vi.useFakeTimers()
    globalThis.matchMedia = vi.fn(() => ({ matches: true }))
    try {
      renderCarousel([banner('a'), banner('b')])
      act(() => vi.advanceTimersByTime(AUTOPLAY_MS * 2))
      expect(within(visibleSlide()).getByAltText('Banner a')).toBeInTheDocument()
    } finally {
      delete globalThis.matchMedia
      vi.useRealTimers()
    }
  })
})

describe('Portada con banners', () => {
  const renderHome = (banners) => render(
    <MemoryRouter initialEntries={['/']}>
      <App catalog={{ products: PRODUCTS, loading: false, error: null }} banners={banners} />
    </MemoryRouter>,
  )

  it('muestra el carrusel arriba del catálogo cuando hay banners activos', () => {
    renderHome([banner('a')])
    const promo = screen.getByRole('region', { name: 'Promociones' })
    const catalog = screen.getByRole('region', { name: 'CATÁLOGO' })
    expect(promo.compareDocumentPosition(catalog) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('sin banners no hay sección de promociones', () => {
    renderHome(undefined)
    expect(screen.queryByRole('region', { name: 'Promociones' })).toBeNull()
  })

  it('bento: el banner va arriba junto a la consola, antes de "Explora la vitrina", y una sola vez', () => {
    renderHome([banner('a'), banner('b')])
    const bento = screen.getByTestId('hero-bento')
    const promo = within(bento).getByRole('region', { name: 'Promociones' })
    const consoleBox = within(bento).getByTestId('hero')
    expect(promo.compareDocumentPosition(consoleBox) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getAllByRole('region', { name: 'Promociones' })).toHaveLength(1)
    const explore = screen.getByRole('heading', { name: /explora la vitrina/i })
    expect(bento.compareDocumentPosition(explore) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // marco 16:9 en móvil; en escritorio toma el alto de la consola y la imagen lo cubre entero
    expect(within(promo).getByTestId('banner-frame').className).toMatch(/aspect-video.*lg:aspect-auto/)
    expect(within(promo).getAllByRole('img')[0].className).toMatch(/h-full w-full.*object-cover/)
    expect(promo.className).toMatch(/lg:col-span-8/)
    expect(consoleBox.className).toMatch(/lg:col-span-4/)
    // sin cuadro blanco de presentación, pero la página conserva su título
    expect(screen.queryByTestId('hero-intro')).toBeNull()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/preventas|destacados/i)
  })

  it('el título del banner va superpuesto sobre la imagen, no en una franja aparte', () => {
    renderHome([banner('a', { subtitle: 'Reserva ya' })])
    const slide = within(screen.getByRole('region', { name: 'Promociones' })).getByTestId('banner-0')
    expect(within(slide).getByText('Reserva ya').closest('.absolute')).not.toBeNull()
  })

  it('sin banners activos la presentación de preventas ocupa la columna izquierda', () => {
    renderHome([])
    const intro = within(screen.getByTestId('hero-bento')).getByTestId('hero-intro')
    expect(intro.className).toMatch(/lg:col-span-8/)
    expect(within(intro).getByRole('heading', { level: 1 })).toBeInTheDocument()
  })
})

describe('fetchActiveBanners', () => {
  it('pide solo activos y los ordena; sin cliente → []', async () => {
    const ops = []
    const q = new Proxy({}, {
      get: (_t, prop) => (prop === 'then'
        ? (res) => res({ data: [banner('b', { sort_order: 2 }), banner('a', { sort_order: 1 })], error: null })
        : (...args) => { ops.push([prop, ...args]); return q }),
    })
    const list = await fetchActiveBanners({ from: (t) => { ops.push(['from', t]); return q } })
    expect(list.map((b) => b.id)).toEqual(['a', 'b'])
    expect(ops).toContainEqual(['from', 'banners'])
    expect(ops).toContainEqual(['eq', 'is_active', true])
    expect(await fetchActiveBanners(null)).toEqual([])
    expect(BANNERS_CACHE_KEY).toMatch(/^vv:/)
  })
})

describe('Admin → Banners', () => {
  const rows = [banner('a', { sort_order: 0 }), banner('b', { sort_order: 1, is_active: false })]

  beforeEach(() => {
    globalThis.URL.createObjectURL = vi.fn(() => 'blob:x')
    globalThis.URL.revokeObjectURL = vi.fn()
  })

  async function setup(api = fakeApi({ listBanners: vi.fn(async () => rows.map((r) => ({ ...r }))) })) {
    renderAdmin('/admin/banners', { api })
    await screen.findByRole('heading', { name: 'BANNERS' }, { timeout: 5000 })
    return api
  }

  it('aparece en la navegación del panel y lista los banners', async () => {
    await setup()
    expect(within(screen.getByRole('navigation', { name: 'Panel' })).getByRole('link', { name: 'Banners' })).toHaveAttribute('href', '/admin/banners')
    expect(screen.getByTestId('banner-row-0')).toHaveTextContent('Activo')
    expect(screen.getByTestId('banner-row-1')).toHaveTextContent('Inactivo')
  })

  it('reordenar manda solo los cambios de sort_order', async () => {
    const api = await setup()
    await userEvent.click(screen.getByRole('button', { name: 'Mover banner 2 antes' }))
    await waitFor(() => expect(api.reorderBanners).toHaveBeenCalledWith([{ id: 'b', sort_order: 0 }, { id: 'a', sort_order: 1 }]))
    expect(screen.getByTestId('banner-row-0')).toHaveTextContent('Banner b')
  })

  it('activar / desactivar', async () => {
    const api = await setup()
    await userEvent.click(within(screen.getByTestId('banner-row-1')).getByRole('button', { name: 'Activar' }))
    await waitFor(() => expect(api.updateBanner).toHaveBeenCalledWith('b', { is_active: true }))
    expect(await within(screen.getByTestId('banner-row-1')).findByText(/Activo/)).toBeInTheDocument()
  })

  it('eliminar pide confirmación', async () => {
    const api = await setup()
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    await userEvent.click(within(screen.getByTestId('banner-row-0')).getByRole('button', { name: 'Eliminar' }))
    expect(api.deleteBanner).not.toHaveBeenCalled()
    confirm.mockReturnValue(true)
    await userEvent.click(within(screen.getByTestId('banner-row-0')).getByRole('button', { name: 'Eliminar' }))
    await waitFor(() => expect(api.deleteBanner).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' })))
    await waitFor(() => expect(screen.queryByText('Banner a')).toBeNull())
    confirm.mockRestore()
  })

  it('subir: exige imagen, valida el enlace y crea al final de la lista', async () => {
    const api = await setup()
    const form = screen.getByRole('form', { name: 'Nuevo banner' })
    await userEvent.click(within(form).getByRole('button', { name: 'Subir banner' }))
    expect(within(form).getByRole('alert')).toHaveTextContent('Elige una imagen')
    fireEvent.change(screen.getByTestId('banner-file'), { target: { files: [new File(['x'], 'b.jpg', { type: 'image/jpeg' })] } })
    await userEvent.type(within(form).getByLabelText('Título (opcional)'), 'Preventa')
    await userEvent.type(within(form).getByLabelText('Enlace (opcional)'), 'javascript:x')
    await userEvent.click(within(form).getByRole('button', { name: 'Subir banner' }))
    expect(within(form).getByRole('alert')).toHaveTextContent(/https/)
    expect(api.createBanner).not.toHaveBeenCalled()
    await userEvent.clear(within(form).getByLabelText('Enlace (opcional)'))
    await userEvent.type(within(form).getByLabelText('Enlace (opcional)'), '/?cat=mundiales')
    await userEvent.click(within(form).getByRole('button', { name: 'Subir banner' }))
    await waitFor(() => expect(api.createBanner).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Preventa', link_url: '/?cat=mundiales', is_active: true, sort_order: 2 }),
      expect.any(File),
    ))
    expect(await screen.findByTestId('banner-row-2')).toHaveTextContent('Preventa')
  })
})
