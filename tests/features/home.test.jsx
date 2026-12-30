import { turnOn } from './arcadeHelpers.jsx'
import { readFileSync } from 'node:fs'
import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from './helpers.jsx'
import { PRODUCTS } from '../fixtures/products.js'
import { FILTERS_HIDDEN_KEY } from '../../src/pages/Home.jsx'

const grid = () => screen.getByRole('region', { name: 'CATÁLOGO' })
const cardCodes = () => within(grid()).queryAllByTestId(/^card-/).map((el) => el.dataset.testid.slice(5))

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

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
    await userEvent.click(within(aside).getByRole('checkbox', { name: /^Remasterizado/ }))
    expect(screen.getByTestId('location').textContent).toMatch(/orig=remasterizado/)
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

  it('pagina el catálogo de a 20 y cambiar un filtro vuelve a la página 1', async () => {
    const many = Array.from({ length: 24 }, (_, i) => ({
      ...PRODUCTS[0], id: `id-X${i}`, code: `X${String(i).padStart(3, '0')}`, published_at: `2026-11-${String(10 + (i % 18)).padStart(2, '0')}T10:00:00Z`,
    }))
    renderApp('/', { products: many })
    expect(cardCodes()).toHaveLength(20)
    const pager = within(grid()).getByRole('navigation', { name: 'Páginas del catálogo' })
    expect(within(pager).getByRole('button', { name: 'Página 1' })).toHaveAttribute('aria-current', 'page')
    await userEvent.click(within(pager).getByRole('button', { name: 'Página siguiente' }))
    expect(cardCodes()).toHaveLength(4)
    expect(screen.getByTestId('location').textContent).toMatch(/page=2/)
    expect(within(pager).getByText('Página 2 de 2')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /^Filtros/ }))
    await userEvent.click(within(screen.getByRole('complementary', { name: 'Filtros' })).getByRole('checkbox', { name: /^Original/ }))
    expect(screen.getByTestId('location').textContent).not.toMatch(/page=/)
  })
})

describe('Ocultar y mostrar filtros (PC)', () => {
  const aside = () => screen.queryByRole('complementary', { name: 'Filtros' })
  const list = () => within(grid()).getByTestId('product-grid')

  it('"Ocultar" va en la cabecera del panel, encima de Categoría, y no en la barra del orden', () => {
    renderApp('/')
    const hide = within(aside()).getByRole('button', { name: 'Ocultar filtros' })
    expect(hide).toHaveTextContent('« Ocultar')
    expect(hide).toHaveAttribute('aria-controls', aside().id)
    expect(hide).toHaveAttribute('aria-expanded', 'true')
    const heading = within(aside()).getByRole('heading', { name: 'Filtros' })
    expect(heading.parentElement).toBe(hide.parentElement)
    expect(hide.compareDocumentPosition(within(aside()).getByText('Categorías')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Ocultar filtros' })).toHaveLength(1)
    expect(screen.queryByRole('button', { name: /^Mostrar filtros/ })).toBeNull()
  })

  it('oculto: "Mostrar filtros" es lo primero de la barra; recuerda la preferencia y mueve el foco', async () => {
    const { unmount } = renderApp('/')
    expect(list()).toHaveClass('vv-cards', 'vv-cards-beside')
    await userEvent.click(screen.getByRole('button', { name: 'Ocultar filtros' }))
    expect(aside()).toBeNull()
    const show = screen.getByRole('button', { name: 'Mostrar filtros' })
    expect(show).toHaveFocus()
    expect(show).toHaveClass('hidden', 'lg:inline-flex')
    expect(show.parentElement.firstElementChild).toBe(show)
    expect(show.nextElementSibling).toHaveTextContent(/productos/)
    expect(show.parentElement.lastElementChild).toContainElement(within(grid()).getByRole('combobox', { name: 'Ordenar por' }))
    expect(list()).toHaveClass('vv-cards')
    expect(list()).not.toHaveClass('vv-cards-beside')
    expect(JSON.parse(sessionStorage.getItem(FILTERS_HIDDEN_KEY))).toBe(true)
    unmount()

    renderApp('/')
    expect(aside()).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Mostrar filtros' }))
    expect(within(aside()).getByRole('button', { name: 'Ocultar filtros' })).toHaveFocus()
    expect(JSON.parse(sessionStorage.getItem(FILTERS_HIDDEN_KEY))).toBe(false)
  })

  it('oculto muestra cuántos filtros hay activos y no los quita; el panel móvil sigue igual', async () => {
    renderApp('/?cat=dragon-ball&orig=original')
    const before = cardCodes()
    await userEvent.click(screen.getByRole('button', { name: 'Ocultar filtros' }))
    expect(screen.getByRole('button', { name: 'Mostrar filtros (2)' })).toBeInTheDocument()
    expect(cardCodes()).toEqual(before)
    await userEvent.click(screen.getByRole('button', { name: /^Filtros/ }))
    const sheet = screen.getByRole('dialog', { name: 'Filtros' })
    expect(within(sheet).getByRole('checkbox', { name: /^Original/ })).toBeChecked()
    expect(within(sheet).queryByRole('button', { name: 'Ocultar filtros' })).toBeNull()
  })
})

describe('Misma tarjeta en el catálogo y la portada', () => {
  const css = readFileSync('src/index.css', 'utf8')

  it('los 6 estantes usan la misma lista y la misma tarjeta que el catálogo', () => {
    const types = ['album', 'tazo', 'carta', 'otro']
    const products = PRODUCTS.filter((p) => p.status === 'published').map((p, i) => ({
      ...p, product_type: types[i % 4], is_most_requested: true, license_type: 'licenciado',
    }))
    renderApp('/', { products })
    const inCatalog = within(grid()).getAllByTestId(/^card-/)[0]
    for (const id of ['most-requested', 'albums', 'tazos', 'cards', 'others', 'licensed']) {
      const shelf = screen.getByTestId(`shelf-${id}`)
      expect(within(shelf).getByTestId('product-grid')).toHaveClass('vv-cards', { exact: true })
      for (const card of within(shelf).getAllByTestId(/^shelf-card-/)) {
        expect(card.className).toBe(inCatalog.className)
        expect(card.querySelector('.aspect-square').className).toBe(inCatalog.querySelector('.aspect-square').className)
      }
    }
  })

  it('CSS: 2, 3 (768 px), 4 (1024 px) y 5 columnas (1280 px); el panel de filtros ocupa exactamente una', () => {
    const block = css.slice(css.indexOf('  .vv-cards, .vv-catalog {'), css.indexOf('  .vv-scroll-x {'))
    const cols = (min) => {
      const media = block.split('@media (min-width: ').find((part) => part.startsWith(`${min}px`))
      return {
        page: Number(media.match(/\.vv-cards(?:, \.vv-catalog)? \{ --cols: (\d)/)[1]),
        beside: Number(media.match(/\.vv-cards-beside \{ --cols: (\d)/)?.[1]),
      }
    }
    expect(cols(768).page).toBe(3)
    expect(cols(1024)).toEqual({ page: 4, beside: 3 })
    expect(cols(1280)).toEqual({ page: 5, beside: 4 })
    // panel y tarjetas salen de la misma rejilla, con la misma separación
    expect(block.match(/grid-template-columns: repeat\(var\(--cols\), minmax\(0, 1fr\)\)/g)).toHaveLength(2)
    expect(block).toContain('column-gap: var(--gap)')
    expect(block).toContain('.vv-catalog > :last-child { grid-column: 2 / -1; }')
    expect(block).not.toMatch(/overflow-x|flex/)
  })

  it('estante: 5 tarjetas completas; las flechas cambian la fila y la última no repite productos', async () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ ...PRODUCTS[0], id: `s${i}`, code: `S${i}`, product_type: 'album', published_at: `2026-11-${30 - i}T10:00:00Z` }))
    renderApp('/', { products: many })
    const shelf = screen.getByTestId('shelf-albums')
    const codes = () => within(shelf).getAllByTestId(/^shelf-card-/).map((el) => Number(el.dataset.testid.slice(12)))
    const prev = within(shelf).getByRole('button', { name: 'Ver anteriores de ÁLBUMES' })
    const next = within(shelf).getByRole('button', { name: 'Ver más de ÁLBUMES' })
    expect(codes()).toEqual([0, 1, 2, 3, 4])
    expect(prev).toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(next)
    expect(codes()).toEqual([5, 6, 7, 8, 9])
    await userEvent.click(next)
    expect(codes()).toEqual([10, 11])
    expect(next).toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(prev)
    expect(codes()).toEqual([5, 6, 7, 8, 9])
    expect(within(shelf).getByRole('link', { name: 'Ver todos (12)' })).toBeInTheDocument()
  })

  it('un estante que cabe en una fila no lleva flechas', () => {
    renderApp('/', { products: PRODUCTS.slice(0, 3) })
    expect(screen.queryByTestId('row-arrows')).toBeNull()
  })
})

describe('Consola de minijuegos', () => {
  it('arranca en la portada y JUGAR abre el menú de 15 juegos, sin la pestaña NUEVOS INGRESOS ni el carrusel', async () => {
    renderApp('/')
    const hero = screen.getByTestId('hero')
    await within(hero).findByTestId('arcade', undefined, { timeout: 3000 })
    expect(within(hero).getByTestId('arcade-cover')).toHaveAttribute('src', '/images/portadaconsola.webp')
    expect(within(hero).queryByTestId(/^arcade-game-/)).toBeNull()
    turnOn()
    expect(within(hero).getAllByTestId(/^arcade-game-/)).toHaveLength(15)
    expect(within(hero).getByRole('heading', { name: '¡DIVIRTÁMONOS!' })).toBeInTheDocument()
    expect(screen.queryByText('NUEVOS INGRESOS')).toBeNull()
    expect(within(hero).queryByRole('button', { name: 'JUGAR' })).toBeNull()
    expect(within(hero).queryByRole('button', { name: 'COLECCIONAR' })).toBeNull()
  })

  it('no depende del catálogo: también está mientras carga o sin productos', async () => {
    renderApp('/', { products: [], loading: true })
    expect(await within(screen.getByTestId('hero')).findByTestId('arcade', undefined, { timeout: 3000 })).toBeInTheDocument()
  })
})

describe('Estantes de la portada', () => {
  const shelfIds = () => screen.queryAllByTestId(/^shelf-(?!card)/).map((el) => el.dataset.testid.slice(6))

  it('orden: destacados → catálogo → campaña → más solicitados → álbumes → tazos → cartas → otros → licenciadas; los vacíos no se ven', () => {
    const products = PRODUCTS.map((p) => {
      if (p.code === 'DB1082') return { ...p, is_most_requested: true }
      if (p.code === 'VR1111') return { ...p, product_type: 'tazo' }
      if (p.code === 'PK1511') return { ...p, license_type: 'licenciado' }
      if (p.code === 'DG0018') return { ...p, product_type: 'otro' }
      return p
    })
    renderApp('/', { products })
    expect(shelfIds()).toEqual(['featured', 'promo', 'most-requested', 'albums', 'tazos', 'others', 'licensed'])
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
    expect(shelfIds()).toEqual(['featured', 'promo', 'albums'])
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

  it('las 6 categorías usan su ilustración vertical de public/images/categorias/ (nombre exacto, codificado y versionado)', async () => {
    const { CATEGORY_IMAGES, CATEGORY_IMAGE_FILES, CATEGORY_IMAGES_VERSION } = await import('../../src/features/catalog/CategoryTiles.jsx')
    const { existsSync, readFileSync, readdirSync } = await import('node:fs')
    renderApp('/')
    const files = {
      'dragon-ball': 'Dragon ball.webp',
      pokemon: 'Pokemon.webp',
      'caballeros-del-zodiaco': 'Caballeros del zodiaco.webp',
      digimon: 'Digimon.webp',
      futbol: 'Futbol.webp',
      variado: 'Variado.webp',
    }
    expect(CATEGORY_IMAGE_FILES).toEqual(files)
    expect(CATEGORY_IMAGES_VERSION).toBe('v2-600x1217')
    // mayúsculas exactas: el nombre del disco es idéntico (Cloudflare Pages distingue mayúsculas)
    expect(readdirSync('public/images/categorias').sort()).toEqual(Object.values(files).sort())
    for (const [slug, file] of Object.entries(files)) {
      const disk = `public/images/categorias/${file}`
      expect(existsSync(disk)).toBe(true)
      const bytes = readFileSync(disk)
      expect(bytes.toString('ascii', 0, 4) + bytes.toString('ascii', 8, 12)).toBe('RIFFWEBP')
      expect(bytes.length).toBeLessThan(200 * 1024) // optimizadas (antes 0.6–1.7 MB)
      const src = `/images/categorias/${encodeURIComponent(file)}?v=${CATEGORY_IMAGES_VERSION}`
      if (file.includes(' ')) expect(src).toContain('%20')
      expect(CATEGORY_IMAGES[slug]).toBe(src)
      expect(src).not.toContain('/public/')
      const img = screen.getByTestId(`tile-${slug}`).querySelector('img')
      expect(img.getAttribute('src')).toBe(src)
      expect(img).toHaveAttribute('width', '600')
      expect(img).toHaveAttribute('height', '1217')
    }
  })

  it('una imagen propia de la categoría (categories.image_url) tiene prioridad sobre la ilustración local', () => {
    renderApp('/', {
      categories: [
        { id: 'c1', slug: 'pokemon', name_es: 'Pokémon', sort_order: 1, image_url: 'https://x.supabase.co/storage/v1/object/public/catalog/categories/pokemon-1.webp' },
        { id: 'c2', slug: 'digimon', name_es: 'Digimon', sort_order: 2 },
      ],
    })
    expect(screen.getByTestId('tile-pokemon').querySelector('img').getAttribute('src')).toContain('/categories/pokemon-1.webp')
    expect(screen.getByTestId('tile-digimon').querySelector('img').getAttribute('src')).toContain('/images/categorias/Digimon.webp')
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

  it('título horizontal arriba y una fila de 6 tarjetas verticales iguales (2 · 3 · 6 columnas), debajo de banner + consola', async () => {
    const { CATEGORY_ASPECT_CLASS } = await import('../../src/shared/categoryImage.js')
    renderApp('/')
    const top = screen.getByTestId('home-top')
    const explore = screen.getByTestId('explore')
    expect(top.compareDocumentPosition(explore) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const title = screen.getByRole('heading', { name: 'EXPLORA TU VITRINA' })
    expect(title.className).not.toContain('writing-mode')
    expect(title).not.toHaveClass('lg:rotate-180')
    expect(explore.firstElementChild).toContainElement(title) // título antes de la grilla
    const grid = screen.getByTestId('explore-grid')
    expect(grid).toHaveClass('grid-cols-2', 'sm:grid-cols-3', 'lg:grid-cols-6', 'gap-3', 'lg:gap-4')
    expect(CATEGORY_ASPECT_CLASS).toBe('aspect-[600/1217]')
    const links = within(grid).getAllByRole('link')
    expect(links).toHaveLength(6)
    for (const link of links) expect(link).toHaveClass(CATEGORY_ASPECT_CLASS, 'w-full', 'vv-box')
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
