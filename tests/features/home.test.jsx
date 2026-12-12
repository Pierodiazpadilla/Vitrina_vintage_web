import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from './helpers.jsx'
import { PRODUCTS } from '../fixtures/products.js'
import { heroProducts } from '../../src/features/catalog/Hero.jsx'

const grid = () => screen.getByRole('region', { name: 'CATÁLOGO' })
const cardCodes = () => within(grid()).queryAllByTestId(/^card-/).map((el) => el.dataset.testid.slice(5))

beforeEach(() => localStorage.clear())

describe('Home', () => {
  it('con ?q=db1082 solo se ve DB1082', () => {
    renderApp('/?q=db1082')
    expect(cardCodes()).toEqual(['DB1082'])
  })

  it('"Incluir vendidos / agotados" agrega los vendidos', async () => {
    renderApp('/')
    expect(cardCodes()).not.toContain('CZ0010')
    await userEvent.click(within(grid()).getByRole('checkbox', { name: 'Incluir vendidos / agotados' }))
    expect(cardCodes()).toContain('CZ0010')
    expect(cardCodes().at(-1)).toBe('CZ0010')
    expect(screen.getByTestId('location').textContent).toMatch(/sold=1/)
  })

  it('cambiar un filtro actualiza la URL y la grilla', async () => {
    renderApp('/')
    const aside = screen.getByRole('complementary', { name: 'Filtros' })
    await userEvent.click(within(aside).getByRole('radio', { name: 'Réplicas' }))
    expect(screen.getByTestId('location').textContent).toMatch(/orig=replica/)
    for (const code of cardCodes()) expect(PRODUCTS.find((p) => p.code === code).is_original).toBe(false)
  })

  it('quitar un chip de filtro activo lo saca de la URL', async () => {
    renderApp('/?cat=pokemon')
    expect(cardCodes()).toEqual(['PK1511'])
    await userEvent.click(screen.getByRole('button', { name: 'Quitar filtro Pokémon' }))
    expect(screen.getByTestId('location').textContent).not.toMatch(/cat=/)
  })

  it('estado vacío con la carita y "Limpiar filtros"', async () => {
    renderApp('/?q=zzzzzz')
    expect(screen.getByText('No hay productos con estos filtros')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }))
    expect(cardCodes().length).toBeGreaterThan(3)
  })

  it('el panel de filtros móvil muestra cuántos resultados hay', async () => {
    renderApp('/?cat=dragon-ball')
    await userEvent.click(screen.getByRole('button', { name: /^Filtros/ }))
    const dialog = screen.getByRole('dialog', { name: 'Filtros' })
    expect(within(dialog).getByRole('button', { name: /Ver 2 resultados/ })).toBeInTheDocument()
  })

  it('pagina el catálogo de a 16 y cambiar un filtro vuelve a la página 1', async () => {
    const many = Array.from({ length: 20 }, (_, i) => ({
      ...PRODUCTS[0], id: `id-X${i}`, code: `X${String(i).padStart(3, '0')}`, published_at: `2026-11-${String(10 + (i % 18)).padStart(2, '0')}T10:00:00Z`,
    }))
    renderApp('/', { products: many })
    expect(cardCodes()).toHaveLength(16)
    const pager = within(grid()).getByRole('navigation', { name: 'Páginas del catálogo' })
    expect(within(pager).getByRole('button', { name: 'Página 1' })).toHaveAttribute('aria-current', 'page')
    await userEvent.click(within(pager).getByRole('button', { name: 'Página siguiente' }))
    expect(cardCodes()).toHaveLength(4)
    expect(screen.getByTestId('location').textContent).toMatch(/page=2/)
    expect(within(pager).getByText('Página 2 de 2')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /^Filtros/ }))
    await userEvent.click(within(screen.getByRole('complementary', { name: 'Filtros' })).getByRole('radio', { name: 'Originales' }))
    expect(screen.getByTestId('location').textContent).not.toMatch(/page=/)
  })
})

describe('Consola "Nuevos ingresos"', () => {
  it('muestra los últimos publicados con stock, sin preventas', () => {
    expect(heroProducts(PRODUCTS).map((p) => p.code)).toEqual(['NA0001', 'SS0040', 'VR1149', 'DB1082', 'VR1111', 'PK1511', 'DG0018', 'TMP-3f9a1c2b'])
  })

  it('sin productos nuevos no se renderiza', () => {
    renderApp('/', { products: PRODUCTS.filter((p) => p.is_preorder) })
    expect(screen.queryByTestId('hero')).toBeNull()
  })

  it('título "NUEVOS INGRESOS" y la cruceta cambia de producto', async () => {
    renderApp('/')
    const hero = screen.getByTestId('hero')
    expect(within(hero).getByRole('heading', { name: 'NUEVOS INGRESOS' })).toBeInTheDocument()
    expect(within(hero).getByText('01/08')).toBeInTheDocument()
    await userEvent.click(within(hero).getByRole('button', { name: 'Producto siguiente' }))
    expect(within(hero).getByText('02/08')).toBeInTheDocument()
    expect(hero.querySelector('a[href*="wa.me"]')).toBeNull()
    // sin el botón de texto "Ver detalles": lupa y 3 rayitas sobre la pantalla
    expect(within(hero).queryByRole('link', { name: 'Ver detalles' })).toBeNull()
    const actions = within(hero).getByTestId('hero-photo-actions')
    expect(within(actions).getByRole('button', { name: /^Ampliar imagen de / })).toBeInTheDocument()
    expect(within(actions).getByRole('link', { name: /^Ver detalles de / })).toBeInTheDocument()
  })

  it('consola: la lupa abre el visor ampliado', async () => {
    renderApp('/')
    const hero = screen.getByTestId('hero')
    await userEvent.click(within(hero).getByRole('button', { name: /^Ampliar imagen de / }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })

  it('consola: pantalla cuadrada y COLECCIONAR con contador', async () => {
    renderApp('/')
    const hero = screen.getByTestId('hero')
    expect(hero.querySelector('.aspect-square img')).toHaveClass('h-full', 'w-full', 'object-contain')
    await userEvent.click(within(hero).getByRole('button', { name: 'COLECCIONAR' }))
    expect(within(hero).getByRole('group', { name: /en tus colecciones/ })).toHaveTextContent('1')
    expect(screen.getByTestId('cart-count')).toHaveTextContent('1')
  })
})

describe('Estantes de la portada', () => {
  const shelfIds = () => screen.queryAllByTestId(/^shelf-(?!card)/).map((el) => el.dataset.testid.slice(6))

  it('orden: catálogo → más solicitados → álbumes → tazos → cartas → otros → licenciadas; los vacíos no se ven', () => {
    const products = PRODUCTS.map((p) => {
      if (p.code === 'DB1082') return { ...p, is_most_requested: true }
      if (p.code === 'VR1111') return { ...p, product_type: 'tazo' }
      if (p.code === 'PK1511') return { ...p, license_type: 'licenciado' }
      if (p.code === 'DG0018') return { ...p, product_type: 'otro' }
      return p
    })
    renderApp('/', { products })
    expect(shelfIds()).toEqual(['most-requested', 'albums', 'tazos', 'others', 'licensed'])
    const catalog = grid()
    const first = screen.getByTestId('shelf-most-requested')
    expect(catalog.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(within(first).getByRole('heading', { name: 'LOS MÁS SOLICITADOS' })).toBeInTheDocument()
    expect(within(first).getAllByTestId(/^shelf-card-/).map((el) => el.dataset.testid)).toEqual(['shelf-card-DB1082'])
    expect(within(screen.getByTestId('shelf-tazos')).getAllByTestId(/^shelf-card-/)).toHaveLength(1)
    // sin product_type cuenta como álbum; los vendidos no entran
    const albums = within(screen.getByTestId('shelf-albums')).getAllByTestId(/^shelf-card-/).map((el) => el.dataset.testid)
    expect(albums).toContain('shelf-card-NA0001')
    expect(albums).not.toContain('shelf-card-CZ0010')
  })

  it('sin "más solicitados" ni licenciados esos bloques se ocultan', () => {
    renderApp('/')
    expect(shelfIds()).toEqual(['albums'])
  })

  it('"Ver todos" lleva al catálogo filtrado por tipo', async () => {
    const products = PRODUCTS.map((p) => ({ ...p, product_type: 'carta' }))
    const { unmount } = renderApp('/', { products })
    const cards = screen.getByTestId('shelf-cards')
    const all = within(cards).getByRole('link', { name: /Ver todos \(\d+\)/ })
    unmount()
    expect(all.getAttribute('href')).toMatch(/type=carta/)
  })
})

describe('Filtro por tipo y "más solicitados" en la URL', () => {
  it('?type=tazo y ?most=1 filtran el catálogo y muestran su chip', () => {
    const products = PRODUCTS.map((p) => (p.code === 'VR1111' ? { ...p, product_type: 'tazo', is_most_requested: true } : p))
    renderApp('/?type=tazo&most=1', { products })
    expect(cardCodes()).toEqual(['VR1111'])
    expect(screen.getByRole('button', { name: 'Quitar filtro Tazos' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Quitar filtro Los más solicitados' })).toBeInTheDocument()
  })
})

describe('Explora la vitrina', () => {
  it('cada categoría tiene una foto distinta', async () => {
    const { categoryTiles } = await import('../../src/features/catalog/CategoryTiles.jsx')
    const { defaultCategories } = await import('../../src/lib/categories.js')
    const tiles = categoryTiles(PRODUCTS, defaultCategories())
    const keys = tiles.map((t) => t.cover?.full)
    expect(keys.every(Boolean)).toBe(true)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('reserva la única foto posible a quien no tiene otra', async () => {
    const { assignCovers } = await import('../../src/features/catalog/CategoryTiles.jsx')
    const a = { full: 'a' }
    const b = { full: 'b' }
    // la primera prefiere "a", pero la segunda solo tiene "a": la primera debe ceder y tomar "b"
    expect(assignCovers([[a, b], [a]]).map((x) => x.full)).toEqual(['b', 'a'])
    // sin fotos suficientes, la que sobra queda sin foto (nunca repetida)
    expect(assignCovers([[a], [a]]).map((x) => x?.full ?? null)).toEqual(['a', null])
  })

  it('las imágenes renderizadas no se repiten', () => {
    renderApp('/')
    const region = screen.getByRole('region', { name: 'EXPLORA TU VITRINA' })
    const srcs = [...region.querySelectorAll('img')].map((img) => img.getAttribute('src'))
    expect(new Set(srcs).size).toBe(srcs.length)
  })

  it('muestra solo las categorías de la base, con la imagen propia (image_url) si la tiene', () => {
    renderApp('/', {
      categories: [
        { id: 'c1', slug: 'futbol', name_es: 'Fútbol', sort_order: 1 },
        { id: 'c2', slug: 'tazos', name_es: 'Tazos', sort_order: 2, image_url: 'https://x.test/tazos.webp' },
      ],
    })
    const region = screen.getByRole('region', { name: 'EXPLORA TU VITRINA' })
    expect(within(region).getAllByRole('link').map((a) => a.getAttribute('aria-label'))).toEqual(['Fútbol', 'Tazos'])
    expect(screen.getByTestId('tile-tazos').querySelector('img').getAttribute('src')).toBe('https://x.test/tazos.webp')
  })

  it('las 6 categorías usan su ilustración de public/images/ (nombre exacto, /images/… codificado y versionado)', async () => {
    const { CATEGORY_IMAGES, CATEGORY_IMAGE_FILES, CATEGORY_IMAGES_VERSION } = await import('../../src/features/catalog/CategoryTiles.jsx')
    const { existsSync, readFileSync } = await import('node:fs')
    renderApp('/')
    const files = {
      'dragon-ball': 'DRAGON BALL.webp',
      pokemon: 'POKEMON.webp',
      'caballeros-del-zodiaco': 'CAB DEL ZODIACO.webp',
      digimon: 'DIGIMON.webp',
      futbol: 'FUTBOL.webp',
      variado: 'VARIADO.webp',
    }
    expect(CATEGORY_IMAGE_FILES).toEqual(files)
    for (const [slug, file] of Object.entries(files)) {
      // el archivo existe con esas mayúsculas (Cloudflare Pages distingue mayúsculas) y es un WebP de verdad
      expect(existsSync(`public/images/${file}`)).toBe(true)
      const head = readFileSync(`public/images/${file}`).subarray(0, 12)
      expect(head.toString('ascii', 0, 4) + head.toString('ascii', 8, 12)).toBe('RIFFWEBP')
      const src = `/images/${file.replaceAll(' ', '%20')}?v=${CATEGORY_IMAGES_VERSION}`
      expect(CATEGORY_IMAGES[slug]).toBe(src)
      expect(src).not.toContain('/public/')
      expect(screen.getByTestId(`tile-${slug}`).querySelector('img').getAttribute('src')).toBe(src)
    }
  })

  it('si una ilustración no carga, la tarjeta pasa a una foto de sus productos (nunca una imagen rota)', () => {
    renderApp('/')
    const tile = screen.getByTestId('tile-dragon-ball')
    const art = within(tile).getByTestId('tile-art')
    fireEvent.error(art)
    const img = tile.querySelector('img')
    expect(img).not.toBeNull()
    expect(img.getAttribute('src')).not.toContain('/images/DRAGON')
    expect(within(tile).queryByTestId('tile-art')).toBeNull()
    expect(within(tile).getByRole('link')).toHaveAccessibleName('Dragon Ball')
  })

  it('sin foto de respaldo, la ilustración rota se cambia por la carita ^ ^ con el nombre', () => {
    renderApp('/', { products: [] })
    const tile = screen.getByTestId('tile-digimon')
    fireEvent.error(within(tile).getByTestId('tile-art'))
    const placeholder = within(tile).getByTestId('tile-placeholder')
    expect(placeholder).toHaveTextContent('^ ^')
    expect(placeholder).toHaveTextContent('Digimon')
    expect(tile.querySelector('img')).toBeNull()
  })

  it('tarjetas solo con imagen y marco: sin nombre en texto ni contador, con aria-label', () => {
    renderApp('/')
    const region = screen.getByRole('region', { name: 'EXPLORA TU VITRINA' })
    const links = within(region).getAllByRole('link')
    expect(links.map((a) => a.getAttribute('aria-label'))).toEqual(['Dragon Ball', 'Pokémon', 'Caballeros del Zodiaco', 'Digimon', 'Fútbol', 'Variados'])
    for (const link of links) {
      expect(link.textContent).toBe('')
      expect(link).toHaveClass('vv-box', 'vv-lift', 'overflow-hidden')
      const img = link.querySelector('img')
      expect(img).toHaveClass('h-full', 'w-full', 'object-cover')
      expect(img).toHaveAttribute('alt', '')
      expect(img).toHaveAttribute('loading', 'lazy')
    }
    expect(within(region).queryByText(/productos?$/)).toBeNull()
    expect(within(region).queryByText('CABALL. DEL ZOD.')).toBeNull()
    expect(within(links[4].closest('li')).getByRole('link')).toHaveAttribute('href', expect.stringContaining('futbol'))
  })

  it('PC: título vertical entre consola y grilla (2 filas × 3) que toma el alto de la consola', () => {
    renderApp('/')
    const intro = screen.getByTestId('home-intro')
    expect(intro).toHaveClass('lg:items-stretch')
    expect(intro.className).toContain('lg:grid-cols-[minmax(252px,3fr)_9fr]')
    const [hero, explore] = [screen.getByTestId('hero'), screen.getByTestId('explore')]
    expect(hero.compareDocumentPosition(explore) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(explore).toHaveClass('lg:flex', 'lg:items-stretch')
    const title = screen.getByRole('heading', { name: 'EXPLORA TU VITRINA' })
    expect(title.className).toContain('lg:[writing-mode:vertical-rl]')
    expect(title).toHaveClass('lg:rotate-180')
    expect(explore.firstElementChild).toBe(title) // título antes de la grilla
    const grid = screen.getByTestId('explore-grid')
    expect(grid).toHaveClass('grid-cols-2', 'sm:grid-cols-3', 'gap-3', 'lg:gap-4', 'lg:flex-1')
    expect(grid.style.getPropertyValue('--tile-rows')).toBe('2')
  })

  it('consola: "NUEVOS INGRESOS" centrado en la franja superior', () => {
    renderApp('/')
    const heading = within(screen.getByTestId('hero')).getByRole('heading', { name: 'NUEVOS INGRESOS' })
    expect(heading).toHaveClass('justify-center')
    expect(within(heading).getByText('NUEVOS INGRESOS')).toHaveClass('mx-auto', 'text-center')
  })
})

describe('Filtros: subcategorías de Variados', () => {
  const variados = PRODUCTS.filter((p) => p.category === 'variado' && p.status === 'published')
  const withSubs = PRODUCTS.map((p) =>
    p.code === variados[0].code ? { ...p, subcategory_id: 'musicales' } : p.code === variados[1].code ? { ...p, subcategory_id: 'infantiles' } : p)

  it('muestra Musicales, TV y Películas e Infantiles anidadas bajo Variados, con su conteo', () => {
    renderApp('/', { products: withSubs })
    const aside = screen.getByRole('complementary', { name: /filtros/i })
    const subs = within(aside).getByTestId('subcats-variado')
    const labels = within(subs).getAllByRole('checkbox').map((c) => c.closest('label').textContent)
    expect(labels).toEqual(['Musicales1', 'TV y Películas0', 'Infantiles1'])
  })

  it('marcar una subcategoría filtra el catálogo y la pone en la URL; desmarca la categoría entera', async () => {
    renderApp('/?cat=variado', { products: withSubs })
    const aside = screen.getByRole('complementary', { name: /filtros/i })
    await userEvent.click(within(within(aside).getByTestId('subcats-variado')).getByRole('checkbox', { name: /Musicales/ }))
    expect(screen.getByTestId('location').textContent).toMatch(/sub=musicales/)
    expect(screen.getByTestId('location').textContent).not.toMatch(/cat=variado/)
    const results = screen.getByTestId('catalog-results')
    expect(within(results).getByTestId(`card-${variados[0].code}`)).toBeInTheDocument()
    expect(within(results).queryByTestId(`card-${variados[1].code}`)).toBeNull()
    expect(screen.getByRole('button', { name: /Quitar filtro Musicales|Musicales/ })).toBeInTheDocument()
  })

  it('"Incluir vendidos / agotados" reemplaza a "Mostrar vendidos"', () => {
    renderApp('/')
    expect(screen.getByRole('checkbox', { name: 'Incluir vendidos / agotados' })).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: 'Mostrar vendidos' })).toBeNull()
  })
})
