import { readFileSync } from 'node:fs'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { COMPLAINTS_BOOK_URL, REVIEW_LINKS, SOCIAL_LINKS } from '../../src/shared/brand.js'
import { YAPE_NUMBER } from '../../src/shared/contact.js'
import { PAYMENT_METHODS } from '../../src/shared/checkoutRules.js'
import { PAYMENT_BADGES, activePaymentBadges } from '../../src/shared/paymentBadges.js'
import { MESSAGES } from '../../src/shared/i18n/index.js'
import { POLICY_TABS, POLICY_TABS_EN } from '../../src/features/policies/content.js'
import { POLICY_ANCHORS } from '../../src/features/policies/PoliciesPage.jsx'
import { LANG_KEY } from '../../src/lib/locale.jsx'
import { renderApp } from './helpers.jsx'

const footer = () => within(screen.getByRole('contentinfo'))
afterEach(() => localStorage.clear())

describe('Footer', () => {
  it('franja de confianza, identidad desde 2018 y copyright', () => {
    renderApp('/')
    expect(within(screen.getByTestId('footer-trust')).getAllByRole('listitem').map((li) => li.textContent.trim()))
      .toEqual(['Envíos a todo el Perú', 'Envíos internacionales', 'Contigo desde el año 2018'])
    expect(screen.getByTestId('footer-brand')).toHaveTextContent('VITRINA VINTAGE')
    expect(footer().getByText('COLECCIONISTAS COMO TÚ')).toBeInTheDocument()
    expect(footer().getByText('Lima, Perú')).toBeInTheDocument()
    expect(footer().getByText('Desde 2018, compartimos tu pasión por el coleccionismo, reviviendo recuerdos, despertando emociones y conectando generaciones. Desde Perú para el mundo.')).toBeInTheDocument()
    expect(screen.getByTestId('footer-copyright').textContent).toBe(`© ${new Date().getFullYear()} Vitrina Vintage · Coleccionistas como tú`)
  })

  it('contacto: WhatsApp de atención (nunca el de Yape) y un solo correo', () => {
    renderApp('/')
    const links = within(screen.getByTestId('footer-contact')).getAllByRole('link')
    expect(links.map((a) => a.textContent.trim())).toEqual(['+51 941 392 619', 'somos@vitrinavintage.com'])
    expect(links[0].getAttribute('href')).toMatch(/^https:\/\/wa\.me\/51941392619/)
    expect(links[1]).toHaveAttribute('href', 'mailto:somos@vitrinavintage.com')
    expect(screen.getByRole('contentinfo').querySelectorAll('a[href^="mailto:"]')).toHaveLength(1)
    expect(screen.getByRole('contentinfo').innerHTML).not.toMatch(/contigo@|gerencia@|gmail/)
    expect(screen.getByRole('contentinfo').innerHTML).not.toContain(YAPE_NUMBER)
  })

  it('en PC los pagos y el © van bajo las 3 primeras columnas; contacto ocupa las dos filas, y el orden del DOM es el de móvil', () => {
    renderApp('/')
    const bottom = screen.getByTestId('footer-bottom')
    expect(bottom).toHaveClass('border-t', 'md:col-span-2', 'lg:col-span-3')
    expect(bottom).toContainElement(screen.getByTestId('footer-payments'))
    expect(bottom).toContainElement(screen.getByTestId('footer-copyright'))
    const contact = screen.getByTestId('footer-col-contact')
    expect(contact).toHaveClass('lg:col-start-4', 'lg:row-span-2')
    expect(contact).toContainElement(screen.getByTestId('footer-reviews'))
    const order = ['footer-about', 'footer-support', 'footer-company', 'footer-contact', 'footer-reviews', 'footer-payments', 'footer-copyright'].map((id) => screen.getByTestId(id))
    order.slice(1).forEach((el, i) => expect(order[i].compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy())
  })

  it('6 redes y reseñas en pestaña nueva; lo que no tiene URL real no se muestra', () => {
    renderApp('/')
    expect(SOCIAL_LINKS).toHaveLength(6)
    expect(within(screen.getByRole('list', { name: 'Redes sociales' })).getAllByRole('link')).toHaveLength(6)
    const reviews = within(screen.getByTestId('footer-reviews'))
    expect(reviews.getByRole('heading', { name: 'Conoce las experiencias de nuestros clientes' })).toBeInTheDocument()
    const links = reviews.getAllByRole('link')
    expect(reviews.getByText('Consulta las reseñas y calificaciones de coleccionistas nacionales e internacionales en:')).toBeInTheDocument()
    expect(links.map((a) => [a.textContent.trim(), a.getAttribute('href')])).toEqual([
      ['Google Maps', 'https://maps.app.goo.gl/V9sp58UsZpHXVPzq6'], ['Facebook', 'https://www.facebook.com/vitrinavintageperu/reviews'],
    ])
    // el ícono de "Síguenos" sigue en la página principal
    expect(screen.getByTestId('social-facebook')).toHaveAttribute('href', 'https://www.facebook.com/vitrinavintageperu')
    expect(REVIEW_LINKS.every((r) => r.url)).toBe(true)
    for (const a of links) {
      expect(a).toHaveAttribute('target', '_blank')
      expect(a).toHaveAttribute('rel', 'noopener noreferrer')
      expect(a.querySelector('svg')).not.toBeNull()
    }
    expect(links[0].querySelectorAll('path')).toHaveLength(5) // el pin multicolor
    expect(Boolean(footer().queryByRole('link', { name: 'Libro de Reclamaciones' }))).toBe(Boolean(COMPLAINTS_BOOK_URL))
    for (const a of footer().getAllByRole('link')) expect(a.getAttribute('href')).toMatch(/^(https:|mailto:|\/politicas#|#quienes-somos)/)
  })

  it('enlaces de políticas', () => {
    renderApp('/')
    const hrefs = (id) => within(screen.getByTestId(id)).getAllByRole('link').map((a) => [a.textContent.trim(), a.getAttribute('href')])
    expect(hrefs('footer-support')).toEqual([
      ['Guía de compra y envíos', '/politicas#guia'], ['¿Cómo funcionan las preventas?', '/politicas#preventas'],
      ['Métodos de pago', '/politicas#pagos'], ['Preguntas frecuentes', '/politicas#guia'], ['Cambios y devoluciones', '/politicas#cambios'],
    ])
    expect(hrefs('footer-company')).toEqual([
      ['Quiénes somos', '#quienes-somos'], ['Términos y condiciones', '/politicas#legal'],
      ['Política de privacidad', '/politicas#privacidad'], ['Política de cortesías', '/politicas#cortesias'],
    ])
    expect(document.getElementById('quienes-somos')).not.toBeNull()
  })

  it.each([['pagos', 'Pagos en Perú', 'Payments in Peru'], ['cambios', 'Cambios y cancelaciones', 'Exchanges and cancellations'],
    ['privacidad', '10. Privacidad, datos personales (Ley N° 29733) y cookies', '10. Privacy, personal data (Peruvian Law No. 29733) and cookies']])(
    '/politicas#%s abre su pestaña y baja a "%s"', async (hash, es, en) => {
      const { tab, block } = POLICY_ANCHORS[hash]
      expect(POLICY_TABS.find((t) => t.id === tab).blocks[block].title).toBe(es)
      expect(POLICY_TABS_EN.find((t) => t.id === tab).blocks[block].title).toBe(en)
      const scroll = vi.fn()
      const before = Element.prototype.scrollIntoView
      Element.prototype.scrollIntoView = scroll
      try {
        renderApp(`/politicas#${hash}`)
        const heading = await screen.findByRole('heading', { name: es }, { timeout: 5000 })
        await waitFor(() => expect(scroll.mock.contexts).toContain(heading.parentElement))
      } finally {
        Element.prototype.scrollIntoView = before
      }
    })

  it('"Quiénes somos" lleva al bloque de identidad sin cambiar la URL', async () => {
    renderApp('/?cat=pokemon')
    await userEvent.click(footer().getByRole('link', { name: 'Quiénes somos' }))
    expect(document.getElementById('quienes-somos')).toHaveFocus()
    expect(screen.getByTestId('location')).toHaveTextContent('/?cat=pokemon')
  })

  it('métodos de pago: 10 logotipos SVG locales, con aria-label y title, y sin métodos retirados', () => {
    renderApp('/')
    const badges = within(screen.getByTestId('footer-payments')).getAllByRole('img')
    expect(badges.map((b) => b.dataset.testid)).toEqual(['card', 'yape', 'plin', 'bcp', 'bbva', 'interbank', 'scotiabank', 'cash', 'paypal', 'western-union'].map((id) => `pay-${id}`))
    for (const b of badges) {
      expect(b.getAttribute('aria-label')).not.toMatch(/^footer\./)
      expect(b).toHaveAttribute('title', b.getAttribute('aria-label'))
      expect(b).toHaveTextContent('') // logotipo, no el nombre escrito
      const src = b.querySelector('img').getAttribute('src')
      expect(src).toMatch(/^\/images\/pagos\/[a-z-]+\.svg$/)
      const svg = readFileSync(`public${src}`, 'utf8')
      expect(svg).toMatch(/^<svg [^>]*viewBox=/)
      expect(svg).not.toMatch(/<text|<image|<script|https?:\/\/(?!www\.w3\.org)/)
    }
    expect(screen.getByTestId('footer-payments').textContent).not.toMatch(/Mercado Pago|Visa|Mastercard/i)
    expect(screen.getByRole('contentinfo').innerHTML).not.toMatch(/moneygram/i)
    // todo método del checkout tiene insignia, y retirar uno la quita
    expect(new Set(PAYMENT_BADGES.map((b) => b.method))).toEqual(new Set(PAYMENT_METHODS.map((m) => m.id)))
    expect(activePaymentBadges(PAYMENT_METHODS.filter((m) => m.id !== 'paypal')).map((b) => b.id)).not.toContain('paypal')
  })

  it('en inglés y con paridad exacta de claves', () => {
    localStorage.setItem(LANG_KEY, JSON.stringify('en'))
    renderApp('/')
    expect(footer().getByText('Since 2018, we share your passion for collecting—reliving memories, sparking emotions, and connecting generations. From Peru to the world.')).toBeInTheDocument()
    expect(screen.getByTestId('footer-trust')).toHaveTextContent('With you since 2018')
    expect(footer().getByRole('heading', { name: 'PAYMENT METHODS' })).toBeInTheDocument()
    expect(footer().getByText('Check reviews and ratings from local and international collectors on:')).toBeInTheDocument()
    const keys = (lang) => Object.keys(MESSAGES[lang]).filter((k) => k.startsWith('footer.')).sort()
    expect(keys('en')).toEqual(keys('es'))
    for (const k of keys('es')) expect(typeof MESSAGES.en[k]).toBe(typeof MESSAGES.es[k])
  })
})
