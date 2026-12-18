import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { WHATSAPP_DISPLAY, WHATSAPP_NUMBER, YAPE_DISPLAY, YAPE_NUMBER } from '../../src/shared/contact.js'
import { waLink } from '../../src/shared/whatsapp.js'

const sources = readdirSync('src', { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && /\.jsx?$/.test(f.name))
  .map((f) => ({ name: f.name, text: readFileSync(join(f.parentPath ?? f.path, f.name), 'utf8') }))

describe('números de la tienda', () => {
  it('WhatsApp de atención y Yape de pagos, con su versión legible', () => {
    expect(WHATSAPP_NUMBER).toBe('51941392619')
    expect(YAPE_NUMBER).toBe('981753926')
    expect(`51${WHATSAPP_DISPLAY.replace(/ /g, '')}`).toBe(WHATSAPP_NUMBER)
    expect(YAPE_DISPLAY.replace(/ /g, '')).toBe(YAPE_NUMBER)
  })

  it('waLink va siempre al WhatsApp de atención, aunque le pasen otro número', () => {
    expect(waLink('x')).toBe('https://wa.me/51941392619?text=x')
    expect(waLink('x', YAPE_NUMBER)).toBe('https://wa.me/51941392619?text=x')
  })

  it('en el código, wa.me/ solo se arma en waLink y el número de Yape solo está en contact.js', () => {
    expect(sources.length).toBeGreaterThan(50)
    expect(sources.filter((f) => f.text.includes('https://wa.me/')).map((f) => f.name)).toEqual(['whatsapp.js'])
    expect(sources.filter((f) => /981 ?753 ?926/.test(f.text)).map((f) => f.name)).toEqual(['contact.js'])
  })
})
