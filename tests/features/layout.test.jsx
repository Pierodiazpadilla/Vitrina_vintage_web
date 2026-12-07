import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from './helpers.jsx'

beforeEach(() => {
  localStorage.clear()
  delete document.documentElement.dataset.theme
})

describe('Layout y navbar', () => {
  it('muestra el logo real con alt "Vitrina Vintage"', () => {
    renderApp('/')
    // Sobre el header turquesa va siempre el logo de letras blancas; el del pie sigue el tema.
    expect(within(screen.getByRole('banner')).getByAltText('Vitrina Vintage')).toHaveAttribute('src', '/images/logo-dark.png')
    expect(within(screen.getByRole('contentinfo')).getByAltText('Vitrina Vintage')).toHaveAttribute('src', '/images/logo.png')
  })

  it('el botón de tema cambia a modo oscuro, cambia el logo y lo recuerda', async () => {
    renderApp('/')
    const toggle = screen.getByTestId('theme-switch')
    expect(toggle).toHaveAccessibleName('Activar modo oscuro')
    await userEvent.click(toggle)
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(within(screen.getByRole('contentinfo')).getByAltText('Vitrina Vintage')).toHaveAttribute('src', '/images/logo-dark.png')
    expect(within(screen.getByRole('banner')).getByAltText('Vitrina Vintage')).toHaveAttribute('src', '/images/logo-dark.png')
    expect(toggle).toHaveAccessibleName('Activar modo claro')
    expect(JSON.parse(localStorage.getItem('vv:theme:v1'))).toBe('dark')
    await userEvent.click(toggle)
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(within(screen.getByRole('contentinfo')).getByAltText('Vitrina Vintage')).toHaveAttribute('src', '/images/logo.png')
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
    await userEvent.click(within(card).getByRole('button', { name: 'Agregar al carrito' }))
    expect(screen.getByTestId('cart-count')).toHaveTextContent('1')
  })

  it('sin botón flotante de WhatsApp: el contacto general es "Contactar" del header', () => {
    renderApp('/')
    expect(screen.queryByRole('link', { name: 'Escríbenos por WhatsApp' })).toBeNull()
    const contact = within(screen.getByRole('banner')).getByRole('link', { name: 'Contactar por WhatsApp' })
    expect(contact).toHaveTextContent('Contactar')
    expect(contact.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/51941392619\?text=/)
  })

  it('navegación de texto: Inicio, Preventas, Colecciones ▾, Ofertas y Políticas', async () => {
    renderApp('/')
    const nav = screen.getByRole('navigation', { name: 'Menú principal' })
    const top = [...nav.querySelector('ul').children].map((li) => li.firstElementChild.textContent)
    expect(top).toEqual(['Inicio', 'Preventas', 'Colecciones', 'Ofertas', 'Políticas'])
    await userEvent.click(within(nav).getByRole('link', { name: 'Preventas' }))
    expect(screen.getByTestId('location').textContent).toMatch(/preorder=1/)
    expect(within(nav).getByRole('link', { name: 'Políticas' })).toHaveAttribute('href', '/politicas')
  })

  it('"Colecciones" despliega las 7 colecciones y se cierra al elegir una', async () => {
    renderApp('/')
    const nav = screen.getByRole('navigation', { name: 'Menú principal' })
    const toggle = within(nav).getByRole('button', { name: 'Colecciones' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    const menu = nav.querySelector('#nav-collections')
    expect(within(menu).getAllByRole('link').map((a) => a.textContent)).toEqual([
      'Dragon Ball', 'Pokémon', 'Caballeros del Zodiaco', 'Digimon', 'Mundiales y Fútbol', 'Variados', 'Anime',
    ])
    await userEvent.click(within(menu).getByRole('link', { name: 'Digimon' }))
    expect(screen.getByTestId('location').textContent).toMatch(/cat=digimon/)
    expect(nav.querySelector('#nav-collections')).toBeNull()
  })

  it('en móvil, ☰ abre un menú con los mismos destinos', async () => {
    renderApp('/')
    await userEvent.click(screen.getByRole('button', { name: 'Abrir menú' }))
    const menu = document.getElementById('mobile-menu')
    expect(within(menu).getByRole('link', { name: 'Inicio' })).toHaveAttribute('href', '/')
    expect(within(menu).getByRole('link', { name: 'Anime' })).toBeInTheDocument()
    expect(within(menu).getByRole('link', { name: 'Contactar por WhatsApp' })).toBeInTheDocument()
    await userEvent.click(within(menu).getByRole('link', { name: 'Ofertas' }))
    expect(document.getElementById('mobile-menu')).toBeNull()
  })

  it('el footer enlaza a la guía de políticas', () => {
    renderApp('/')
    expect(within(screen.getByRole('contentinfo')).getByRole('link', { name: 'Guía de compra y envíos' })).toHaveAttribute('href', '/politicas')
  })
})
