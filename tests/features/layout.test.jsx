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

  it('header: aviso de envíos con globo terráqueo; footer: mascota grande con el texto al costado', () => {
    renderApp('/')
    const notes = within(screen.getByRole('banner')).getAllByTestId('shipping-note')
    expect(notes.length).toBeGreaterThan(0)
    for (const note of notes) {
      expect(note).toHaveTextContent('Envíos nacionales e internacionales')
      expect(note.querySelector('svg')).not.toBeNull()
    }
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
    for (const name of ['Facebook', 'Instagram', 'TikTok']) {
      const link = social.getByRole('link', { name })
      expect(link).toHaveTextContent('')
      expect(link.querySelector('svg')).not.toBeNull()
    }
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
