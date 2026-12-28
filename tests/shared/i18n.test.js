import { LANGS, MESSAGES, localized, translate, translator } from '../../src/shared/i18n/index.js'
import { categoryLabel, countryLabel, deliveryLabel, navLabel, paymentNote, tagLabel } from '../../src/shared/labels.js'
import { CATEGORIES } from '../../src/shared/catalogRules.js'
import { COUNTRIES, DELIVERY_OPTIONS, PAYMENT_METHODS, LOCATIONS } from '../../src/shared/checkoutRules.js'
import { TAG_LABELS } from '../../src/shared/labels.js'
import { NAV_ITEMS } from '../../src/shared/navigation.js'
import { buildOrderMessage, generalMessage, GENERAL_MESSAGE } from '../../src/shared/whatsapp.js'
import { buyState } from '../../src/features/catalog/productActions.js'
import { activeChips } from '../../src/features/catalog/Filters.jsx'
import { revalidateLines } from '../../src/features/cart/cartStore.js'
import { missingFields, INITIAL_CHECKOUT } from '../../src/features/cart/CheckoutForm.jsx'
import { PRODUCTS } from '../fixtures/products.js'

const byCode = (code) => PRODUCTS.find((p) => p.code === code)

describe('translate / translator', () => {
  it('traduce, interpola y cae al español y luego al texto de los datos', () => {
    expect(translate('en', 'cart.title')).toBe('MY COLLECTIONS')
    expect(translate('es', 'cart.title')).toBe('MIS COLECCIONES')
    expect(translate('en', 'count.products', { n: 1 })).toBe('1 product')
    expect(translate('es', 'count.products', { n: 3 })).toBe('3 productos')
    expect(translate('en', 'category.futbol', null, 'Fútbol')).toBe('Football')
    // en español no hay clave: se usa el texto que ya viene en los datos
    expect(translate('es', 'category.futbol', null, 'Fútbol')).toBe('Fútbol')
    expect(translate('en', 'no.existe', null, 'respaldo')).toBe('respaldo')
    expect(translate('en', 'no.existe')).toBe('no.existe')
  })

  it('las claves de cuenta, cupones y miembros tienen paridad exacta ES/EN', () => {
    const phase4 = (k) => /^(account|orders|address|members|coupon)./.test(k) || ['nav.guest', 'nav.guestLabel', 'nav.account', 'nav.accountLabel', 'summary.coupon', 'missing.coupon', 'wa.coupon'].includes(k)
    const es = Object.keys(MESSAGES.es).filter(phase4).sort()
    const en = Object.keys(MESSAGES.en).filter(phase4).sort()
    expect(es.length).toBeGreaterThan(50)
    expect(en).toEqual(es)
    for (const k of es) expect(typeof MESSAGES.en[k]).toBe(typeof MESSAGES.es[k])
  })

  it('las claves de "Separar" del panel tienen paridad exacta ES/EN', () => {
    const split = (k) => k.startsWith('admin.split.')
    const es = Object.keys(MESSAGES.es).filter(split).sort()
    expect(es).toHaveLength(6)
    expect(Object.keys(MESSAGES.en).filter(split).sort()).toEqual(es)
    for (const k of es) expect(typeof MESSAGES.en[k]).toBe(typeof MESSAGES.es[k])
    expect(translate('en', 'admin.split.done', { code: 'DB0106' })).toBe('Photo split into draft DB0106.')
  })

  it('las claves del checkout por destino tienen paridad exacta ES/EN', () => {
    const checkout = (k) => /^(checkout\.|missing\.|wa\.|document\.)/.test(k)
    const es = Object.keys(MESSAGES.es).filter(checkout).sort()
    expect(es).toEqual(expect.arrayContaining([
      'checkout.manualTitle', 'checkout.region', 'checkout.cityState', 'checkout.address', 'checkout.addressFull',
      'checkout.reference', 'checkout.postalCode', 'checkout.docId', 'checkout.agencyMode', 'checkout.mode.agencia',
      'checkout.mode.domicilio', 'checkout.agency', 'missing.region', 'missing.address', 'missing.agency',
      'missing.docId', 'missing.postalCode', 'wa.address', 'wa.agency', 'wa.docId', 'wa.phone', 'wa.email',
    ]))
    expect(Object.keys(MESSAGES.en).filter(checkout).sort()).toEqual(es)
    expect(translate('en', 'location.lima')).toBe('Lima & Callao')
    expect(MESSAGES.es['checkout.orWhatsApp']).toBeUndefined()
    expect(MESSAGES.en['payment.mercadopago.label']).toBeUndefined()
  })

  it('las claves de Izipay y de Pedidos tienen paridad exacta ES/EN', () => {
    const izipay = (k) => /^(izipay\.|admin\.orders\.)/.test(k) ||
      ['payment.izipay.label', 'payment.izipay.note', 'checkout.manualTitle', 'checkout.manualNotice', 'checkout.email', 'checkout.emailHelp', 'checkout.phone',
        'missing.email', 'missing.phone', 'missing.location', 'wa.paid', 'admin.nav.orders'].includes(k)
    const es = Object.keys(MESSAGES.es).filter(izipay).sort()
    expect(es.length).toBeGreaterThan(60)
    expect(Object.keys(MESSAGES.en).filter(izipay).sort()).toEqual(es)
    for (const k of es) expect(typeof MESSAGES.en[k]).toBe(typeof MESSAGES.es[k])
    expect(translate('en', 'izipay.pay', { amount: '$ 10.00 USD' })).toBe('Pay $ 10.00 USD')
  })

  it('un idioma desconocido usa español', () => {
    expect(translator('fr')('cart.title')).toBe('MIS COLECCIONES')
    expect(translator()('cart.title')).toBe('MIS COLECCIONES')
  })

  it('toda la interfaz en español tiene su versión en inglés', () => {
    expect(LANGS).toEqual(['es', 'en'])
    const missing = Object.keys(MESSAGES.es).filter((k) => !(k in MESSAGES.en))
    expect(missing).toEqual([])
  })

  it('los datos del catálogo y del checkout tienen etiqueta en inglés', () => {
    const t = translator('en')
    const es = translator('es')
    for (const slug of Object.keys(CATEGORIES)) expect(categoryLabel(t, slug)).not.toBe(`category.${slug}`)
    for (const tag of Object.keys(TAG_LABELS)) expect(tagLabel(t, tag)).not.toBe(TAG_LABELS[tag])
    for (const c of COUNTRIES) expect(MESSAGES.en[`country.${c.code}`]).toBeTruthy()
    for (const d of DELIVERY_OPTIONS) {
      for (const f of ['label', 'note', 'message']) expect(MESSAGES.en[`delivery.${d.id}.${f}`]).toBeTruthy()
    }
    for (const m of PAYMENT_METHODS) {
      expect(MESSAGES.en[`payment.${m.id}.label`]).toBeTruthy()
      if (m.note) expect(paymentNote(t, m)).toBe(MESSAGES.en[`payment.${m.id}.note`])
      else expect(paymentNote(t, m)).toBe(null)
    }
    for (const loc of LOCATIONS) expect(MESSAGES.en[`location.${loc}`]).toBeTruthy()
    for (const item of NAV_ITEMS) expect(navLabel(t, item)).not.toMatch(/^nav\./)
    // en español, las etiquetas salen de los datos
    expect(categoryLabel(es, 'variado')).toBe('Variados')
    expect(countryLabel(es, 'US')).toBe('Estados Unidos')
    expect(countryLabel(t, 'US')).toBe('United States')
    expect(deliveryLabel(es, DELIVERY_OPTIONS[0])).toBe(DELIVERY_OPTIONS[0].label)
  })
})

describe('localized: textos de producto con fallback', () => {
  const p = { title: 'Álbum Mundial', title_en: 'World Cup album', extras: 'Póster', extras_en: '   ', condition: 'Sellado', condition_en: null }

  it('en inglés usa *_en cuando hay texto', () => {
    expect(localized(p, 'title', 'en')).toBe('World Cup album')
  })

  it('sin traducción cargada (null, vacía o solo espacios) cae al español', () => {
    expect(localized(p, 'extras', 'en')).toBe('Póster')
    expect(localized(p, 'condition', 'en')).toBe('Sellado')
    expect(localized({ title: 'Solo español' }, 'title', 'en')).toBe('Solo español')
  })

  it('en español siempre el español', () => {
    expect(localized(p, 'title', 'es')).toBe('Álbum Mundial')
    expect(localized(p, 'title')).toBe('Álbum Mundial')
    expect(localized(null, 'title', 'en')).toBe('')
  })
})

describe('WhatsApp en inglés y en dólares', () => {
  const EN_USD = { lang: 'en', currency: 'USD', rate: 3.75 }
  const order = (extra = {}) => ({
    lines: [{ product: { ...byCode('DB1082'), title_en: 'Dragon Ball Z 3 albums' }, variant: null, qty: 1 }],
    location: 'extranjero',
    country: 'US',
    deliveryId: 'dhl',
    paymentId: 'paypal',
    name: 'Ana',
    city: 'Miami',
    acceptedPolicies: true,
    ...extra,
  })

  it('el mensaje general sigue igual en español y se traduce en inglés', () => {
    expect(GENERAL_MESSAGE).toBe(generalMessage('es'))
    expect(generalMessage('en')).toBe('Hi *Vitrina Vintage*, I have a question about an album in the catalog.')
  })

  it('pedido: título en inglés, montos en USD, recargos convertidos y total en soles como referencia', () => {
    const msg = buildOrderMessage(order(), EN_USD)
    expect(msg).toContain("I'd like to place this order:")
    expect(msg).toContain('- [DB1082] Dragon Ball Z 3 albums (x1) — $ 66.67 USD')
    // PayPal en América: 8 % de S/ 250 = S/ 20 → $ 5.33 USD; total S/ 270 → $ 72.00 + $10 fijos = $ 82.00 USD
    expect(msg).toContain('*Subtotal:* $ 66.67 USD')
    expect(msg).toContain('*Payment fee:* $ 5.33 USD (PayPal +8%) + $10 USD fixed PayPal fee')
    expect(msg).toContain('*Total:* $ 82.00 USD (S/ 270.00)')
    expect(msg).toContain('*Delivery:* DHL international — Miami, United States (shipping to be quoted, about $55–80 USD)')
    expect(msg).toContain('*Customer:* Ana')
    expect(msg).toContain('I accept the purchase, shipping and pre-order policies (claims period: 5 days).')
    expect(msg).not.toMatch(/S\/ 250/)
  })

  it('en español y soles el pedido no cambia (sin referencia extra)', () => {
    const msg = buildOrderMessage(order())
    expect(msg).toContain('- [DB1082] Dragon Ball Z 3 álbum (x1) — S/ 250.00')
    expect(msg).toContain('*Total:* S/ 270.00 + $10 USD')
  })

  it('buyState: agregar, elegir versión, precio por confirmar o agotado', () => {
    expect(buyState(byCode('VR1111'))).toBe('add')
    expect(buyState(byCode('TMP-3f9a1c2b'))).toBe('choose')
    expect(buyState(byCode('PV0001'))).toBe('pending')
    expect(buyState(byCode('CZ0010'))).toBe('sold')
  })

  it('las claves nuevas de cabecera y acciones tienen paridad exacta ES/EN', () => {
    const phase1 = ['nav.main', 'nav.collections', 'nav.contactAria', 'nav.openMenu', 'nav.closeMenu',
      'card.collect', 'card.pricePending', 'card.comingSoon', 'card.soldOut', 'card.details', 'card.zoomShort', 'viewer.open', 'viewer.close', 'mascot.write']
    for (const k of phase1) {
      expect(typeof MESSAGES.es[k]).toBe('string')
      expect(typeof MESSAGES.en[k]).toBe('string')
    }
    expect(translate('en', 'card.collect')).toBe('COLLECT')
    expect(translate('es', 'card.collect')).toBe('COLECCIONAR')
    // lo que se quitó (WhatsApp por producto y botón flotante) no queda en ningún idioma
    // Fase 2: el header ya no tiene Inicio, Contactar, Políticas ni el texto "Mi lista"
    for (const gone of ['wa.float', 'action.pedir.label', 'hero.cta.pedir', 'card.add', 'card.inList', 'card.addToCart', 'card.addShort', 'card.inCart', 'nav.homeLink', 'nav.contact', 'nav.policies', 'nav.myList']) {
      expect(MESSAGES.es[gone]).toBeUndefined()
      expect(MESSAGES.en[gone]).toBeUndefined()
    }
  })
})

describe('textos derivados en inglés', () => {
  it('chips de filtros con precio en USD', () => {
    const chips = activeChips({ cat: ['futbol'], min: 75, preorder: true }, { lang: 'en', currency: 'USD', rate: 3.75 })
    expect(chips.map((c) => c.label)).toEqual(['Football', 'Pre-orders only', 'From $ 20 USD'])
    expect(activeChips({ min: 50 }).map((c) => c.label)).toEqual(['Desde S/ 50'])
  })

  it('avisos de la lista y campos faltantes', () => {
    const t = translator('en')
    const { notices } = revalidateLines([{ code: 'NOPE', variant: null, qty: 1 }], PRODUCTS, t)
    expect(notices).toEqual(['NOPE is no longer available'])
    // Izipay viene elegido: se piden nombre, celular y correo
    expect(missingFields(INITIAL_CHECKOUT, t)).toEqual(['meeting point', 'name', 'a valid mobile number', 'a valid email', 'accept the policies'])
    expect(missingFields(INITIAL_CHECKOUT)).toContain('celular válido')
  })
})
