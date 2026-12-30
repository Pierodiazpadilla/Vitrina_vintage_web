import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from './helpers.jsx'

beforeEach(() => {
  localStorage.clear()
  delete document.documentElement.dataset.theme
})

describe('Layout y navbar', () => {
  it('el logo del header es el enlace a Inicio; el footer lleva la mascota en vez del logo', () => {
    renderApp('/')
    // Sobre el header turquesa va siempre el logo de letras blancas
    const logo = within(screen.getByRole('banner')).getByAltText('Vitrina Vintage')
    expect(logo).toHaveAttribute('src', '/images/logo-dark.png')
    expect(logo.closest('a')).toHaveAttribute('href', '/')
    const footer = within(screen.getByRole('contentinfo'))
    expect(footer.queryByAltText('Vitrina Vintage')).toBeNull()
    expect(footer.getByTestId('footer-mascot').getAttribute('src')).toMatch(/MASCOTA%20navidad/)
  })

  it('header: la insignia de envíos va siempre pegada a la derecha del buscador; ≡ hasta 1339 px', () => {
    renderApp('/')
    const header = screen.getByRole('banner')
    const note = within(header).getByTestId('shipping-note')
    expect(within(header).getAllByTestId('shipping-note')).toHaveLength(1)
    const img = note.querySelector('img')
    expect(img).toHaveAttribute('src', '/images/Recurso%20154.webp?v=2')
    expect(img).toHaveAccessibleName('Envíos nacionales e internacionales')
    expect(img).toHaveClass('h-8', 'sm:h-9', 'xl:h-10', 'w-auto', 'object-contain')
    expect(note).toHaveClass('shrink-0')
    // mismo grupo que el buscador, inmediatamente a su derecha
    const group = within(header).getByTestId('search-group')
    const form = within(group).getByRole('search')
    expect(form.nextElementSibling).toBe(note)
    expect(form).toHaveClass('flex-1', 'min-w-0')
    // móvil: el grupo baja a su propia fila a todo el ancho; desde 768 px comparte la única línea
    expect(group).toHaveClass('order-last', 'w-full', 'md:order-none', 'md:flex-1', 'md:min-w-[180px]')
    expect(group.parentElement).toHaveClass('flex-wrap', 'md:flex-nowrap')
    // navegación en línea solo desde 1340 px; antes, el ≡
    expect(within(header).getByRole('navigation', { name: 'Menú principal' })).toHaveClass('hidden', 'min-[1340px]:block')
    expect(within(header).getByRole('button', { name: 'Abrir menú' })).toHaveClass('min-[1340px]:hidden')
    // controles compactos: idioma/moneda, tema, cuenta, favoritos y carrito en la fila del logo
    const controls = within(header).getByTestId('header-controls')
    for (const id of ['prefs', 'theme-switch', 'account-link', 'favorites-link', 'cart-count']) {
      expect(controls).toContainElement(within(header).getByTestId(id))
    }
    expect(screen.getAllByRole('searchbox')).toHaveLength(1)
    expect(screen.getByRole('searchbox')).toHaveAttribute('placeholder', '¿Qué colección buscas?')
    const about = screen.getByTestId('footer-about')
    expect(about).toHaveClass('flex', 'items-center')
    expect(about.firstElementChild).toBe(screen.getByTestId('footer-mascot'))
    expect(about.querySelector('p')).not.toBeNull()
  })

  describe('lupa de la insignia de envíos', () => {
    const badge = () => within(screen.getByTestId('shipping-note')).getByRole('button', { name: 'Ampliar insignia: envíos nacionales e internacionales' })
    const expectNormal = () => {
      expect(badge()).toHaveAttribute('aria-expanded', 'false')
      expect(badge()).toHaveClass('cursor-zoom-in')
      expect(badge()).not.toHaveClass('scale-[1.3]')
      expect(badge()).not.toHaveClass('z-20')
      expect(badge().style.boxShadow).toBe('') // fondo y contorno, solo ampliada
    }
    const expectZoomed = () => {
      expect(badge()).toHaveAttribute('aria-expanded', 'true')
      expect(badge()).toHaveClass('scale-[1.3]', 'z-20', 'cursor-zoom-out')
      expect(badge()).not.toHaveClass('cursor-zoom-in')
      expect(badge().style.boxShadow).not.toBe('')
    }
    beforeEach(() => { renderApp('/') })

    it('pasar el cursor solo muestra la lupa; el clic amplía 30 % y al salir vuelve a lo normal', async () => {
      expect(badge()).toHaveAttribute('type', 'button')
      expect(badge()).toHaveClass('transition-transform', 'duration-200', 'ease-out')
      await userEvent.hover(badge())
      expectNormal()
      await userEvent.click(badge())
      expectZoomed()
      await userEvent.unhover(badge())
      expectNormal()
    })

    it('un segundo clic la reduce', async () => {
      await userEvent.click(badge())
      expectZoomed()
      await userEvent.click(badge())
      expectNormal()
    })

    it('se amplía con el teclado y se cierra con Escape o al perder el foco', async () => {
      badge().focus()
      await userEvent.keyboard('{Enter}')
      expectZoomed()
      await userEvent.keyboard('{Escape}')
      expectNormal()
      await userEvent.keyboard('{Enter}')
      expectZoomed()
      await userEvent.tab()
      expectNormal()
    })

    it('en táctil se cierra al tocar fuera, aunque el botón no tenga el foco', async () => {
      await userEvent.pointer({ keys: '[TouchA]', target: badge() })
      expectZoomed()
      fireEvent.pointerDown(badge())
      expectZoomed() // tocarla de nuevo lo resuelve el clic, no el toque fuera
      fireEvent.pointerDown(document.body)
      expectNormal()
    })
  })

  it('la mascota del footer sigue la versión elegida en /admin', () => {
    renderApp('/', { settings: { usd_exchange_rate: 3.75, mascot_variant: 'normal' } })
    expect(screen.getByTestId('footer-mascot').getAttribute('src')).toMatch(/MASCOTA%20normal/)
  })

  it('redes del footer: solo íconos (sin texto) con nombre accesible', () => {
    renderApp('/')
    const social = within(screen.getByRole('list', { name: 'Redes sociales' }))
    for (const name of ['Facebook', 'Instagram', 'TikTok', 'YouTube', 'Threads', 'X']) {
      const link = social.getByRole('link', { name })
      expect(link).toHaveTextContent('')
      expect(link.querySelector('svg')).not.toBeNull()
      expect(link).toHaveAttribute('target', '_blank')
      expect(link).toHaveAttribute('rel', 'noopener noreferrer')
      expect(link).toHaveClass('vv-social', 'h-11', 'w-11')
    }
    expect(social.getByRole('link', { name: 'YouTube' })).toHaveAttribute('href', 'https://www.youtube.com/@VitrinaVintage')
    expect(social.getByRole('link', { name: 'Threads' })).toHaveAttribute('href', 'https://www.threads.com/@vitrinavintageperu')
    expect(social.getByRole('link', { name: 'X' })).toHaveAttribute('href', 'https://x.com/vitrinavintagep?s=11')
    expect(screen.getByRole('list', { name: 'Redes sociales' })).toHaveClass('flex-wrap')
  })

  it('el botón de tema cambia a modo oscuro, cambia el logo y lo recuerda', async () => {
    renderApp('/')
    const toggle = screen.getByTestId('theme-switch')
    expect(toggle).toHaveAccessibleName('Activar modo oscuro')
    await userEvent.click(toggle)
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(within(screen.getByRole('banner')).getByAltText('Vitrina Vintage')).toHaveAttribute('src', '/images/logo-dark.png')
    expect(toggle).toHaveAccessibleName('Activar modo claro')
    expect(JSON.parse(localStorage.getItem('vv:theme:v1'))).toBe('dark')
    await userEvent.click(toggle)
    expect(document.documentElement.dataset.theme).toBe('light')
  })

  it('el buscador navega a /?q=… al presionar Enter', async () => {
    renderApp('/politicas')
    const [box] = screen.getAllByRole('searchbox')
    await userEvent.type(box, 'db1082{Enter}')
    expect(screen.getByTestId('location').textContent).toMatch(/^\/\?q=db1082/)
  })

  it('el contador de la lista muestra la cantidad', async () => {
    renderApp('/')
    expect(screen.getByTestId('cart-count')).toHaveTextContent('0')
    const card = screen.getByTestId('card-VR1111')
    await userEvent.click(within(card).getByRole('button', { name: 'COLECCIONAR' }))
    expect(screen.getByTestId('cart-count')).toHaveTextContent('1')
  })

  it('WhatsApp ya no está en el header: va como botón flotante junto a la mascota', () => {
    renderApp('/')
    const header = within(screen.getByRole('banner'))
    expect(header.queryByRole('link', { name: 'Contactar por WhatsApp' })).toBeNull()
    expect(header.queryByRole('link', { name: 'Políticas' })).toBeNull()
    expect(header.queryByRole('link', { name: 'Inicio' })).toBeNull()
    const fab = screen.getByTestId('whatsapp-fab')
    expect(fab).toHaveAccessibleName('Contactar por WhatsApp')
    expect(fab.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/51941392619\?text=/)
  })

  it('el carrito del header es solo el ícono con el contador (sin "Mi lista")', () => {
    renderApp('/')
    const cart = within(screen.getByRole('banner')).getByRole('button', { name: /Mis colecciones,/ })
    expect(cart).toHaveTextContent(/^0$/)
    expect(cart.querySelector('svg')).not.toBeNull()
  })

  it('navegación en la misma línea: Preventas, Ofertas y Colecciones ▾', async () => {
    renderApp('/')
    const nav = screen.getByRole('navigation', { name: 'Menú principal' })
    const top = [...nav.querySelector('ul').children].map((li) => li.firstElementChild.textContent)
    expect(top).toEqual(['Preventas', 'Ofertas', 'Colecciones'])
    // se ven en MAYÚSCULAS (PREVENTAS · OFERTAS · COLECCIONES ▾) sin cambiar el nombre accesible
    for (const li of nav.querySelector('ul').children) expect(li.firstElementChild).toHaveClass('uppercase')
    await userEvent.click(within(nav).getByRole('link', { name: 'Preventas' }))
    expect(screen.getByTestId('location').textContent).toMatch(/preorder=1/)
  })

  it('"Colecciones" sale de las categorías de la base (orden y nombre en el idioma)', async () => {
    renderApp('/', {
      categories: [
        { id: 'b', slug: 'tazos', name_es: 'Tazos', name_en: 'Pogs', sort_order: 5 },
        { id: 'a', slug: 'futbol', name_es: 'Fútbol', name_en: 'Football', sort_order: 1 },
      ],
    })
    const nav = screen.getByRole('navigation', { name: 'Menú principal' })
    await userEvent.click(within(nav).getByRole('button', { name: 'Colecciones' }))
    const menu = nav.querySelector('#nav-collections')
    expect(within(menu).getAllByRole('link').map((a) => a.textContent)).toEqual(['Fútbol', 'Tazos'])
    expect(within(menu).getByRole('link', { name: 'Tazos' }).getAttribute('href')).toMatch(/cat=tazos/)
  })

  it('"Colecciones" despliega las 6 colecciones y se cierra al elegir una', async () => {
    renderApp('/')
    const nav = screen.getByRole('navigation', { name: 'Menú principal' })
    const toggle = within(nav).getByRole('button', { name: 'Colecciones' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    const menu = nav.querySelector('#nav-collections')
    expect(within(menu).getAllByRole('link').map((a) => a.textContent)).toEqual([
      'Dragon Ball', 'Pokémon', 'Caballeros del Zodiaco', 'Digimon', 'Fútbol', 'Variados',
    ])
    await userEvent.click(within(menu).getByRole('link', { name: 'Digimon' }))
    expect(screen.getByTestId('location').textContent).toMatch(/cat=digimon/)
    expect(nav.querySelector('#nav-collections')).toBeNull()
  })

  it('en móvil, ☰ abre un menú con los mismos destinos', async () => {
    renderApp('/')
    await userEvent.click(screen.getByRole('button', { name: 'Abrir menú' }))
    const menu = document.getElementById('mobile-menu')
    expect(within(menu).queryByRole('link', { name: 'Inicio' })).toBeNull()
    expect(within(menu).getAllByRole('link').slice(0, 3).map((a) => a.textContent)).toEqual(['Preventas', 'Ofertas', 'Dragon Ball'])
    expect(within(menu).getByRole('link', { name: 'Fútbol' })).toBeInTheDocument()
    expect(within(menu).queryByRole('link', { name: 'Políticas' })).toBeNull()
    await userEvent.click(within(menu).getByRole('link', { name: 'Ofertas' }))
    expect(document.getElementById('mobile-menu')).toBeNull()
  })

})
