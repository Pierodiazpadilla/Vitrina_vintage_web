import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from './helpers.jsx'
import {
  TRANSLATE_SCRIPT_SRC, activeExtraLanguage, resetTranslateForTests, setTranslateCookie, translateEnv,
} from '../../src/lib/machineTranslate.js'

const script = () => document.querySelector(`script[src="${TRANSLATE_SCRIPT_SRC}"]`)
const anyGoogleScript = () => [...document.scripts].some((s) => /translate\.google|translate_a\/element/.test(s.src))
const clearCookie = () => { document.cookie = 'googtrans=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/' }
const header = () => within(screen.getByRole('banner'))

beforeEach(() => {
  localStorage.clear()
  clearCookie()
  resetTranslateForTests()
  translateEnv.reload = vi.fn()
  translateEnv.maxTries = 1
})
afterEach(() => {
  clearCookie()
  resetTranslateForTests()
})

describe('Idiomas extra con "+" (Google Translate bajo demanda)', () => {
  it('al abrir la tienda no se carga ningún script de traducción', () => {
    renderApp('/')
    expect(anyGoogleScript()).toBe(false)
    expect(document.getElementById('vv-google-translate')).toBeNull()
    expect(header().getByTestId('lang-more')).toHaveAccessibleName('Más idiomas')
  })

  it('"+" abre la lista con los idiomas propios y los extra; ES | EN y S/ | USD siguen igual', async () => {
    renderApp('/')
    await userEvent.click(header().getByTestId('lang-more'))
    const menu = header().getByTestId('more-languages')
    for (const name of ['Español', 'English', 'Português', 'Français', 'Italiano', 'Deutsch', '日本語', '中文', '한국어', 'Русский']) {
      expect(within(menu).getByRole('button', { name: new RegExp(name) })).toBeInTheDocument()
    }
    expect(anyGoogleScript()).toBe(false) // abrir la lista no carga nada
    expect(header().getByTestId('currency-switch').textContent).toBe('S/USD')
  })

  it('ES, EN y + van en una sola pastilla; S/ | USD en otra aparte', () => {
    renderApp('/')
    const group = header().getByTestId('lang-group')
    expect(group).toHaveAccessibleName('Idioma')
    expect(within(group).getByTestId('lang-switch')).toBeInTheDocument()
    expect(within(group).getByTestId('lang-more')).toHaveAttribute('title', 'Más idiomas')
    expect(within(group).queryByTestId('currency-switch')).toBeNull()
    expect(group.textContent).toBe('ESEN+')
    expect(header().getByTestId('currency-switch').closest('.vv-hdr-ctl')).not.toBe(group)
  })

  it('en el menú móvil la lista de "+" se abre debajo, dentro del menú', async () => {
    renderApp('/')
    await userEvent.click(screen.getByRole('button', { name: 'Abrir menú' }))
    const menu = within(document.getElementById('mobile-menu'))
    await userEvent.click(menu.getByTestId('lang-more'))
    expect(menu.getByTestId('more-languages')).toHaveClass('order-last', 'w-full')
    expect(menu.getByTestId('more-languages')).not.toHaveClass('absolute')
  })

  it('elegir un idioma extra inyecta el script y guarda la elección en la cookie googtrans', async () => {
    renderApp('/')
    await userEvent.click(header().getByTestId('lang-more'))
    await userEvent.click(within(header().getByTestId('more-languages')).getByRole('button', { name: 'Français' }))
    expect(script()).not.toBeNull()
    expect(document.getElementById('vv-google-translate')).toHaveClass('notranslate')
    expect(document.cookie).toContain('googtrans=/es/fr')
    expect(activeExtraLanguage()).toBe('fr')
    expect(header().getByTestId('lang-more')).toHaveAccessibleName('Más idiomas (traducido a Français)')
    expect(translateEnv.reload).not.toHaveBeenCalled()
    // React sigue funcionando si Google ya reemplazó un nodo de texto
    const parent = document.createElement('div')
    const orphan = document.createTextNode('x')
    expect(() => parent.removeChild(orphan)).not.toThrow()
  })

  it('volver a ES | EN borra la cookie y recarga para quitar la traducción', async () => {
    setTranslateCookie('es', 'de')
    renderApp('/')
    await waitFor(() => expect(script()).not.toBeNull()) // la elección previa se restaura al recargar
    await userEvent.click(header().getByTestId('lang-switch'))
    expect(document.cookie).not.toMatch(/googtrans=\/es\/de/)
    expect(activeExtraLanguage()).toBeNull()
    expect(translateEnv.reload).toHaveBeenCalledTimes(1)
    expect(localStorage.getItem('vv:lang:v1')).toBe('"es"') // vuelve al idioma propio que estaba, sin alternar
  })

  it('"English" en la lista vuelve a los textos propios en inglés', async () => {
    setTranslateCookie('es', 'ja')
    renderApp('/')
    await userEvent.click(header().getByTestId('lang-more'))
    await userEvent.click(within(header().getByTestId('more-languages')).getByRole('button', { name: /English/ }))
    expect(activeExtraLanguage()).toBeNull()
    expect(translateEnv.reload).toHaveBeenCalled()
    expect(localStorage.getItem('vv:lang:v1')).toBe('"en"')
  })

  it('sin traducción activa, ES | EN alterna como siempre y no recarga', async () => {
    renderApp('/')
    await userEvent.click(header().getByTestId('lang-switch'))
    expect(localStorage.getItem('vv:lang:v1')).toBe('"en"')
    expect(translateEnv.reload).not.toHaveBeenCalled()
    expect(anyGoogleScript()).toBe(false)
  })
})

describe('notranslate en textos clave', () => {
  it('controles de idioma y moneda, marca, precios y códigos', async () => {
    renderApp('/p/vr1149')
    expect(header().getByTestId('prefs')).toHaveClass('notranslate')
    expect(header().getByTestId('prefs')).toHaveAttribute('translate', 'no')
    expect(header().getByRole('link', { name: /Vitrina Vintage, ir al inicio/ })).toHaveClass('notranslate')
    expect(screen.getByTestId('footer-brand')).toHaveClass('notranslate')
    const code = await screen.findByTestId('product-code')
    expect(code).toHaveTextContent('VR1149')
    expect(code).toHaveClass('notranslate')
    const prices = screen.getAllByTestId('price')
    for (const p of prices) {
      for (const amount of p.querySelectorAll('span.font-bold, s')) expect(amount).toHaveClass('notranslate')
    }
  })
})
