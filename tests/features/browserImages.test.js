import { decodeImage, fitWithin, toWebpVariants } from '../../src/features/admin/browserImages.js'

function fakeEnv(width, height) {
  const canvases = []
  return {
    canvases,
    createImageBitmap: async () => ({ width, height, close: vi.fn() }),
    createCanvas: (w, h) => {
      const c = {
        width: w,
        height: h,
        getContext: () => ({ drawImage: vi.fn() }),
        toBlob: (cb, type, quality) => cb({ type, quality, w, h }),
      }
      canvases.push(c)
      return c
    },
  }
}

describe('browserImages', () => {
  it('3000×2000 → full 1200×800 y thumb 480×320 en webp', async () => {
    const env = fakeEnv(3000, 2000)
    const out = await toWebpVariants(new Blob(['x']), env)
    expect([out.w, out.h]).toEqual([1200, 800])
    expect(out.full).toMatchObject({ type: 'image/webp', quality: 0.8, w: 1200, h: 800 })
    expect(out.thumb).toMatchObject({ type: 'image/webp', quality: 0.75, w: 480, h: 320 })
  })

  it('no agranda fotos pequeñas y respeta las verticales', () => {
    expect(fitWithin(400, 300, 1200)).toEqual({ w: 400, h: 300 })
    expect(fitWithin(1000, 2000, 480)).toEqual({ w: 240, h: 480 })
  })
})

describe('browserImages — banners', () => {
  it('fullMax permite una versión grande más ancha (banners 1600)', async () => {
    const out = await toWebpVariants(new Blob(['x']), fakeEnv(3200, 1200), { fullMax: 1600 })
    expect([out.w, out.h]).toEqual([1600, 600])
  })
})

describe('browserImages — fotos del celular', () => {
  const failing = async () => { throw new Error('The source image could not be decoded.') }

  it('HEIC que el navegador no abre → error claro (no silencioso)', async () => {
    const heic = new File(['x'], 'IMG_0001.HEIC', { type: '' })
    await expect(toWebpVariants(heic, { ...fakeEnv(1, 1), createImageBitmap: failing, loadImage: failing }))
      .rejects.toThrow(/no se pudo leer «IMG_0001\.HEIC».*HEIC/i)
  })

  it('archivo dañado → error que nombra el archivo', async () => {
    const bad = new File(['x'], 'roto.jpg', { type: 'image/jpeg' })
    await expect(decodeImage(bad, { createImageBitmap: failing, loadImage: failing })).rejects.toThrow('No se pudo leer «roto.jpg»')
  })

  it('si createImageBitmap falla, prueba con <img> (Safari)', async () => {
    const close = vi.fn()
    const env = { ...fakeEnv(1, 1), createImageBitmap: failing, loadImage: async () => ({ source: {}, width: 2400, height: 1600, close }) }
    const out = await toWebpVariants(new File(['x'], 'a.heic'), env)
    expect([out.w, out.h]).toEqual([1200, 800])
    expect(close).toHaveBeenCalled()
  })

  it('navegador sin webp (devuelve PNG) → usa JPEG, nunca un PNG rotulado como webp', async () => {
    const env = fakeEnv(800, 600)
    const base = env.createCanvas
    env.createCanvas = (w, h) => ({ ...base(w, h), toBlob: (cb, type, q) => cb({ type: type === 'image/webp' ? 'image/png' : type, quality: q }) })
    const out = await toWebpVariants(new Blob(['x']), env)
    expect(out.full.type).toBe('image/jpeg')
    expect(out.thumb.type).toBe('image/jpeg')
  })
})
