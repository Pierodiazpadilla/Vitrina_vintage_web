import { EMBEDDED_FORM_HTML, IZIPAY_HOST_ID, mountKrypton } from '../../src/features/cart/IzipayCheckout.jsx'
import { KRYPTON_SRC, KRYPTON_THEME_CSS, KRYPTON_THEME_JS, loadKrypton } from '../../src/features/cart/izipayClient.js'

function fakeKR(over = {}) {
  const calls = []
  const step = (name, value) => vi.fn(async (...args) => { calls.push([name, ...args]); return value })
  const kr = {
    calls,
    removeForms: step('removeForms'),
    setFormConfig: step('setFormConfig'),
    onSubmit: vi.fn(),
    onError: vi.fn(),
    attachForm: step('attachForm', { result: { formId: 'F9' } }),
    showForm: step('showForm'),
    ...over,
  }
  return kr
}

describe('mountKrypton', () => {
  const opts = { formToken: 'tok', language: 'es-PE', onSubmit: () => false, onError: () => {} }

  it('limpia, configura, registra handlers, adjunta al host y muestra', async () => {
    const kr = fakeKR()
    expect(await mountKrypton(kr, opts)).toBe(true)
    expect(kr.calls).toEqual([
      ['removeForms'],
      ['setFormConfig', { formToken: 'tok', 'kr-language': 'es-PE' }],
      ['attachForm', `#${IZIPAY_HOST_ID}`],
      ['showForm', 'F9'],
    ])
    expect(kr.onSubmit).toHaveBeenCalledWith(opts.onSubmit)
    expect(kr.onError).toHaveBeenCalledWith(opts.onError)
  })

  it('sin attachForm usa renderElements sobre el mismo host', async () => {
    const renderElements = vi.fn(async () => {})
    const kr = fakeKR({ attachForm: undefined, renderElements })
    await mountKrypton(kr, opts)
    expect(renderElements).toHaveBeenCalledWith('#izipay-form-host')
  })

  it('un montaje que ya no está vigente (StrictMode) se detiene antes de configurar', async () => {
    const kr = fakeKR()
    expect(await mountKrypton(kr, { ...opts, isAlive: () => false })).toBe(false)
    expect(kr.setFormConfig).not.toHaveBeenCalled()
    expect(kr.attachForm).not.toHaveBeenCalled()
  })

  it('propaga los errores de KR para mostrarlos', async () => {
    const kr = fakeKR({ setFormConfig: vi.fn(async () => { throw new Error('CLIENT_101') }) })
    await expect(mountKrypton(kr, opts)).rejects.toThrow('CLIENT_101')
  })

  it('la estructura embebida trae los campos obligatorios', () => {
    const div = document.createElement('div')
    div.innerHTML = EMBEDDED_FORM_HTML
    const embedded = div.querySelector('.kr-embedded')
    expect([...embedded.children].map((c) => c.className)).toEqual(['kr-pan', 'kr-expiry', 'kr-security-code', 'kr-payment-button', 'kr-form-error'])
  })
})

describe('loadKrypton', () => {
  afterEach(() => {
    document.head.innerHTML = ''
    delete window.KR
  })

  it('carga en orden: CSS clásico → kr-payment-form.min.js con kr-public-key → classic.js', async () => {
    const promise = loadKrypton('12345:testpublickey_abc')
    expect(document.head.querySelector(`link[href="${KRYPTON_THEME_CSS}"]`)).not.toBeNull()
    const main = document.head.querySelector(`script[src="${KRYPTON_SRC}"]`)
    expect(main.getAttribute('kr-public-key')).toBe('12345:testpublickey_abc')
    // classic.js aún no: espera a que cargue el SDK
    expect(document.head.querySelector(`script[src="${KRYPTON_THEME_JS}"]`)).toBeNull()
    window.KR = { ok: true }
    main.dispatchEvent(new Event('load'))
    await vi.waitFor(() => expect(document.head.querySelector(`script[src="${KRYPTON_THEME_JS}"]`)).not.toBeNull())
    const scripts = [...document.head.querySelectorAll('script')].map((s) => s.getAttribute('src'))
    expect(scripts).toEqual([KRYPTON_SRC, KRYPTON_THEME_JS])
    document.head.querySelector(`script[src="${KRYPTON_THEME_JS}"]`).dispatchEvent(new Event('load'))
    await expect(promise).resolves.toEqual({ ok: true })
  })

  it('sin clave pública no carga nada', async () => {
    await expect(loadKrypton('')).rejects.toMatchObject({ code: 'not_configured' })
    expect(document.head.querySelector('script')).toBeNull()
  })
})
