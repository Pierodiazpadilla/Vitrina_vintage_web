import { screen, within } from '@testing-library/react'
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

  it('header: insignia de envíos (imagen) en la fila del logo; footer: mascota grande con el texto al costado', () => {
    renderApp('/')
    const header = screen.getByRole('banner')
    const notes = within(header).getAllByTestId('shipping-note')
    expect(notes).toHaveLength(2) // móvil/tablet (fila del logo) y PC (junto al buscador)
    for (const note of notes) {
      const img = note.querySelector('img')
      expect(img).toHaveAttribute('src', '/images/Recurso%20154.webp')
      expect(img).toHaveAccessibleName('Envíos nacionales e internacionales')
      expect(img).toHaveClass('object-contain')
    }
    const [mobile, desktop] = notes
    expect(mobile).toHaveClass('flex-1', 'min-w-0', 'lg:hidden')
    expect(mobile.querySelector('img')).toHaveClass('max-h-9')
    expect(desktop).toHaveClass('shrink-0')
    // PC: insignia y navegación en una franja que baja a una 2.ª línea en laptops (1024–1699 px) y sube a la
    // misma línea del buscador desde 1700 px; el buscador tiene prioridad de ancho (flex-1, mínimo 220 px)
    const strip = within(header).getByTestId('nav-strip')
    expect(strip).toContainElement(desktop)
    expect(strip).toContainElement(within(header).getByRole('navigation', { name: 'Menú principal' }))
    expect(strip).toHaveClass('hidden', 'lg:flex', 'w-full', 'order-last', 'min-[1700px]:contents')
    expect(header.querySelector('form')).toHaveClass('flex-1', 'min-w-[220px]')
    // el aviso ya no ocupa una tercera fila bajo el buscador
    const logoRow = within(header).getByRole('link', { name: 'Vitrina Vintage, ir al inicio' }).parentElement
    expect(logoRow).toContainElement(mobile)
    expect(logoRow).toContainElement(desktop)
    const about = screen.getByTestId('footer-about')
    expect(about).toHaveClass('flex', 'items-center')
    expect(about.firstElementChild).toBe(screen.getByTestId('footer-mascot'))
    expect(about.querySelector('p')).not.toBeNull()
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

  it('navegación en la misma línea: Preventas, Colecciones ▾ y Ofertas', async () => {
    renderApp('/')
    const nav = screen.getByRole('navigation', { name: 'Menú principal' })
    const top = [...nav.querySelector('ul').children].map((li) => li.firstElementChild.textContent)
    expect(top).toEqual(['Preventas', 'Colecciones', 'Ofertas'])
    // se ven en MAYÚSCULAS (PREVENTAS · COLECCIONES ▾ · OFERTAS) sin cambiar el nombre accesible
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
    expect(within(menu).getByRole('link', { name: 'Fútbol' })).toBeInTheDocument()
    expect(within(menu).queryByRole('link', { name: 'Políticas' })).toBeNull()
    await userEvent.click(within(menu).getByRole('link', { name: 'Ofertas' }))
    expect(document.getElementById('mobile-menu')).toBeNull()
  })

  it('el footer enlaza a Términos y condiciones / Políticas y a la guía', () => {
    renderApp('/')
    const footer = within(screen.getByRole('contentinfo'))
    expect(footer.getByRole('link', { name: 'Términos y condiciones / Políticas' })).toHaveAttribute('href', '/politicas')
    expect(footer.getByRole('link', { name: 'Guía de compra y envíos' })).toHaveAttribute('href', '/politicas')
    expect(footer.getAllByText(/5 días/).length).toBeGreaterThan(0)
  })
})
