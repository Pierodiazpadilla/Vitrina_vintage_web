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

describe('Banner sin recortes', () => {
  it('imagen entera (object-contain) sobre la misma imagen difuminada y decorativa', () => {
    renderCarousel([banner('a')])
    const main = screen.getByRole('img', { name: 'Banner a' })
    expect(main).toHaveClass('object-contain', 'h-full', 'w-full', 'relative', 'z-10')
    const backdrop = screen.getByTestId('banner-backdrop')
    expect(backdrop).toHaveAttribute('aria-hidden', 'true')
    expect(backdrop).toHaveAttribute('alt', '')
    expect(backdrop).toHaveClass('object-cover', 'scale-110', 'blur-2xl', 'brightness-75')
    expect(backdrop.getAttribute('src')).toBe(main.getAttribute('src'))
    expect(screen.getAllByRole('img')).toHaveLength(1)
  })

  it('"solid": sin capa difuminada, solo el marco azul marino', () => {
    renderCarousel([banner('a', { edge_style: 'solid' })])
    expect(screen.queryByTestId('banner-backdrop')).toBeNull()
    expect(screen.getByTestId('banner-image')).toHaveAttribute('data-edge', 'solid')
    expect(screen.getByTestId('banner-image').className).toMatch(/bg-\[var\(--color-brand-navy\)\]/)
  })

  it('"cover": una sola imagen que llena el marco, sin capas de relleno', () => {
    renderCarousel([banner('a', { edge_style: 'cover' })])
    expect(screen.queryByTestId('banner-backdrop')).toBeNull()
    expect(screen.getByTestId('banner-image').querySelectorAll('img')).toHaveLength(1)
    const img = screen.getByRole('img', { name: 'Banner a' })
    expect(img).toHaveClass('object-cover', 'object-center', 'h-full', 'w-full')
    expect(img).not.toHaveClass('object-contain')
  })

  it('show_text false: sin título, subtítulo ni sombra, pero con su nombre accesible', () => {
    renderCarousel([banner('a', { show_text: false, subtitle: 'Reserva ya', link_url: '/p/x' })])
    expect(screen.queryByTestId('banner-caption')).toBeNull()
    expect(screen.queryByText('Banner a')).toBeNull()
    expect(screen.queryByText('Reserva ya')).toBeNull()
    expect(screen.getByAltText('Banner a')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Banner a/ })).toHaveAttribute('href', '/p/x')
  })

  it('con texto visible, solo lo que no esté vacío; sin nada, tampoco sombra', () => {
    const { unmount } = renderCarousel([banner('a', { show_text: true })])
    expect(screen.getByTestId('banner-caption').children).toHaveLength(1)
    unmount()
    renderCarousel([banner('a', { title: null })])
    expect(screen.queryByTestId('banner-caption')).toBeNull()
  })

  it('un valor desconocido cae en desenfoque; el título queda por encima de las capas', () => {
    renderCarousel([banner('a', { edge_style: 'rainbow' })])
    expect(screen.getByTestId('banner-image')).toHaveAttribute('data-edge', 'blur')
    expect(screen.getByText('Banner a').parentElement).toHaveClass('z-20')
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

  it('banner principal a la izquierda y consola JUGAR a la derecha (mismo alto en PC), encima de "Explora tu vitrina"', () => {
    renderHome([banner('a'), banner('b')])
    const top = screen.getByTestId('home-top')
    expect(top.className).toMatch(/w-full px-4 md:px-6 lg:px-8/)
    expect(top.className).toContain('lg:grid-cols-[minmax(0,1fr)_340px]')
    expect(top.className).toContain('xl:grid-cols-[minmax(0,1fr)_380px]')
    expect(top.className).toContain('2xl:grid-cols-[minmax(0,1fr)_420px]')
    expect(top).toHaveClass('grid-cols-1', 'lg:items-stretch')
    const wrap = within(top).getByTestId('home-banners')
    const promo = within(wrap).getByRole('region', { name: 'Promociones' })
    const hero = within(top).getByTestId('hero')
    expect(wrap.compareDocumentPosition(hero) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy() // banner primero
    expect(screen.getAllByRole('region', { name: 'Promociones' })).toHaveLength(1)
    const intro = screen.getByTestId('home-intro')
    expect(top.compareDocumentPosition(intro) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // celular: alto fijo; PC: el de la fila (lo pone la consola). La imagen nunca se recorta
    const frame = within(promo).getByTestId('banner-frame')
    expect(frame.className).toMatch(/h-\[240px\] sm:h-\[340px\] lg:h-auto/)
    expect(frame.className).toMatch(/lg:min-h-0 lg:flex-1/)
    expect(frame.className).not.toMatch(/lg:h-\[440px\]/)
    expect(within(promo).getByRole('img', { name: 'Banner a' }).className).toMatch(/object-contain/)
    expect(within(promo).getByRole('img', { name: 'Banner a' }).className).not.toMatch(/object-cover/)
    expect(screen.queryByTestId('home-top-fallback')).toBeNull()
    // la página conserva su título
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Vitrina Vintage/)
  })

  it('el título del banner va superpuesto sobre la imagen, no en una franja aparte', () => {
    renderHome([banner('a', { subtitle: 'Reserva ya' })])
    const slide = within(screen.getByRole('region', { name: 'Promociones' })).getByTestId('banner-0')
    expect(within(slide).getByText('Reserva ya').closest('.absolute')).not.toBeNull()
  })

  it('sin banners activos: en PC un respaldo de marca al alto de la consola; la consola sigue entera', () => {
    renderHome([])
    expect(screen.queryByTestId('home-banners')).toBeNull()
    const top = screen.getByTestId('home-top')
    const fallback = within(top).getByTestId('home-top-fallback')
    expect(fallback).toHaveClass('hidden', 'lg:flex') // en celular no ocupa lugar
    expect(fallback).toHaveTextContent('COLECCIONISTAS COMO TÚ')
    expect(within(fallback).getByRole('link', { name: 'Ver el catálogo' })).toHaveAttribute('href', '#catalogo')
    expect(within(top).getByRole('region', { name: 'MINIJUEGOS' })).toBeInTheDocument()
    expect(within(screen.getByTestId('home-intro')).getByRole('heading', { name: 'EXPLORA TU VITRINA' })).toBeInTheDocument()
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
    renderAdmin('/admin/diseno/banners', { api })
    await screen.findByRole('heading', { name: 'BANNERS' }, { timeout: 5000 })
    return api
  }

  it('vista previa con los marcos de PC y celular, y la medida recomendada', async () => {
    await setup()
    const form = screen.getByRole('form', { name: 'Nuevo banner' })
    expect(form).toHaveTextContent('1920 × 1080 px')
    expect(form).toHaveTextContent('1180 × 830 px')
    expect(form).not.toHaveTextContent('720')
    fireEvent.change(screen.getByTestId('banner-file'), { target: { files: [new File(['x'], 'b.jpg', { type: 'image/jpeg' })] } })
    const preview = within(form).getByTestId('preview-pc')
    expect(within(preview).getByTestId('banner-preview')).toHaveClass('aspect-[957/568]')
    expect(within(within(form).getByTestId('preview-phone')).getByTestId('banner-preview')).toHaveClass('aspect-[328/240]')
    expect(within(preview).getByRole('img')).toHaveClass('object-contain')
    expect(within(preview).getByTestId('banner-backdrop')).toBeInTheDocument()
    await userEvent.click(within(form).getByRole('button', { name: 'Borde sólido azul marino' }))
    expect(within(form).getByRole('button', { name: 'Borde sólido azul marino' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(preview).queryByTestId('banner-backdrop')).toBeNull()
    expect(within(form).queryByRole('checkbox', { name: /Ver zona segura/ })).toBeNull()
    await userEvent.click(within(form).getByRole('button', { name: 'Llenar el marco' }))
    expect(within(preview).getByRole('img')).toHaveClass('object-cover')
    expect(within(form).queryByTestId('safe-zone')).toBeNull()
    await userEvent.click(within(form).getByRole('checkbox', { name: /Ver zona segura/ }))
    expect(within(form).getAllByTestId('safe-zone')).toHaveLength(2)
  })

  const openEdit = async (extra = {}) => {
    const api = await setup(fakeApi({ listBanners: vi.fn(async () => [banner('a', { subtitle: 'Sub', link_url: 'https://vitrina-vintage-web.vercel.app/p/10000122', ...extra })]) }))
    await userEvent.click(screen.getByRole('button', { name: 'Editar banner 1' }))
    return { api, form: within(screen.getByRole('form', { name: 'Editar banner 1' })) }
  }

  it('editar textos, enlace, encuadre y texto visible sin volver a subir la imagen; manda solo lo cambiado', async () => {
    const { api, form } = await openEdit()
    const title = form.getByLabelText('Título (opcional)')
    expect(title).toHaveValue('Banner a')
    await userEvent.clear(title)
    await userEvent.type(title, 'Nuevo título')
    expect(form.getByRole('status')).toHaveTextContent(/dirección antigua/)
    await userEvent.click(form.getByRole('button', { name: /Usar \/p\/10000122/ }))
    expect(form.getByLabelText('Enlace (opcional)')).toHaveValue('/p/10000122')
    expect(form.queryByRole('status')).toBeNull()
    await userEvent.click(form.getByRole('button', { name: 'Llenar el marco' }))
    await userEvent.click(form.getByRole('checkbox', { name: 'Mostrar texto sobre el banner' }))
    expect(form.queryByTestId('banner-caption')).toBeNull()
    await userEvent.click(form.getByRole('button', { name: 'Guardar cambios' }))
    await waitFor(() => expect(api.updateBanner).toHaveBeenCalledWith('a', { title: 'Nuevo título', link_url: '/p/10000122', edge_style: 'cover', show_text: false }))
    await waitFor(() => expect(screen.queryByRole('form', { name: 'Editar banner 1' })).toBeNull())
    expect(screen.getByTestId('banner-row-0')).toHaveTextContent('Nuevo título')
    expect(screen.getByTestId('banner-row-0')).toHaveTextContent('Texto oculto')
    expect(api.createBanner).not.toHaveBeenCalled()
  })

  it('el aviso de enlace no impide guardar; un enlace inválido sí, y cancelar no guarda nada', async () => {
    const { api, form } = await openEdit()
    await userEvent.type(form.getByLabelText('Subtítulo (opcional)'), '!')
    await userEvent.clear(form.getByLabelText('Enlace (opcional)'))
    await userEvent.type(form.getByLabelText('Enlace (opcional)'), 'javascript:x')
    await userEvent.click(form.getByRole('button', { name: 'Guardar cambios' }))
    expect(await form.findByRole('alert')).toHaveTextContent(/https/)
    await userEvent.click(form.getByRole('button', { name: 'Cancelar' }))
    expect(api.updateBanner).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Editar banner 1' }))
    const again = within(screen.getByRole('form', { name: 'Editar banner 1' }))
    await userEvent.type(again.getByLabelText('Subtítulo (opcional)'), '!')
    await userEvent.click(again.getByRole('button', { name: 'Guardar cambios' }))
    await waitFor(() => expect(api.updateBanner).toHaveBeenCalledWith('a', { subtitle: 'Sub!' }))
  })

  it('cambiar el borde de un banner existente lo guarda', async () => {
    const api = await setup()
    const row = within(screen.getByTestId('banner-row-0'))
    expect(row.getByRole('button', { name: 'Desenfoque del flyer' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(row.getByRole('button', { name: 'Borde sólido azul marino' }))
    await waitFor(() => expect(api.updateBanner).toHaveBeenCalledWith('a', { edge_style: 'solid' }))
    expect(await row.findByRole('button', { name: 'Borde sólido azul marino', pressed: true })).toBeInTheDocument()
  })

  it('aparece en la navegación del panel y lista los banners', async () => {
    await setup()
    expect(within(screen.getByRole('navigation', { name: 'Subpestañas de Diseño' })).getByRole('link', { name: 'Banners' })).toHaveAttribute('href', '/admin/diseno/banners')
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
      expect.objectContaining({ title: 'Preventa', link_url: '/?cat=mundiales', is_active: true, sort_order: 2, edge_style: 'blur', show_text: true }),
      expect.any(File),
    ))
    expect(await screen.findByTestId('banner-row-2')).toHaveTextContent('Preventa')
  })
})
