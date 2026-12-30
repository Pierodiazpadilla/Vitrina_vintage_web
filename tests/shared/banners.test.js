import { activeBanners, changedOrder, isInternalLink, linkHint, normalizeLink, safeZoneIn, storagePathFromUrl, withSortOrder } from '../../src/shared/banners.js'

describe('banners', () => {
  it('normalizeLink acepta rutas internas y http(s), completa www. y vacía → null', () => {
    expect(normalizeLink('')).toBeNull()
    expect(normalizeLink('  ')).toBeNull()
    expect(normalizeLink(null)).toBeNull()
    expect(normalizeLink(' /?cat=mundiales ')).toBe('/?cat=mundiales')
    expect(normalizeLink('/p/db1082')).toBe('/p/db1082')
    expect(normalizeLink('https://instagram.com/vitrina')).toBe('https://instagram.com/vitrina')
    expect(normalizeLink('www.tiktok.com/@x')).toBe('https://www.tiktok.com/@x')
  })

  it.each(['javascript:alert(1)', 'data:text/html,x', '//evil.com', 'ftp://x.com', 'hola'])('normalizeLink rechaza %s', (bad) => {
    expect(() => normalizeLink(bad)).toThrow(/\/|https/)
  })

  it('isInternalLink', () => {
    expect(isInternalLink('/p/x')).toBe(true)
    expect(isInternalLink('//x.com')).toBe(false)
    expect(isInternalLink('https://x.com')).toBe(false)
    expect(isInternalLink(null)).toBe(false)
  })

  it('linkHint avisa de copias viejas de la tienda y del dominio propio, con la ruta interna', () => {
    expect(linkHint('https://vitrina-vintage-web.vercel.app/p/10000122')).toEqual({ kind: 'old', path: '/p/10000122' })
    expect(linkHint('http://localhost:5173/?cat=futbol')).toEqual({ kind: 'old', path: '/?cat=futbol' })
    expect(linkHint('www.vitrinavintage.com/p/db1082')).toEqual({ kind: 'own', path: '/p/db1082' })
    for (const ok of ['', null, '/p/db1082', 'https://www.instagram.com/reel/x', 'https://notvercel.app.com/x', 'https://']) expect(linkHint(ok)).toBeNull()
  })

  it('la zona segura cabe entera en los marcos medidos de la portada', () => {
    for (const [w, h] of [[324, 236], [354, 236], [716, 336], [577, 524], [793, 564], [953, 564], [1393, 604]]) {
      const { width, height } = safeZoneIn(w / h)
      expect(width).toBeLessThan(100)
      expect(height).toBeLessThan(100)
    }
    expect(safeZoneIn(16 / 9).width).toBeCloseTo((1180 / 1920) * 100)
  })

  it('activeBanners filtra inactivos / sin imagen y ordena por sort_order', () => {
    const list = [
      { id: 'c', is_active: true, image_url: '/c', sort_order: 2 },
      { id: 'off', is_active: false, image_url: '/x', sort_order: 0 },
      { id: 'a', is_active: true, image_url: '/a', sort_order: 0 },
      { id: 'noimg', is_active: true, image_url: '', sort_order: 1 },
    ]
    expect(activeBanners(list).map((b) => b.id)).toEqual(['a', 'c'])
    expect(activeBanners('basura')).toEqual([])
  })

  it('withSortOrder + changedOrder solo devuelven las filas que cambian', () => {
    const before = [{ id: 'a', sort_order: 0 }, { id: 'b', sort_order: 1 }, { id: 'c', sort_order: 2 }]
    const after = withSortOrder([before[1], before[0], before[2]])
    expect(after.map((b) => b.sort_order)).toEqual([0, 1, 2])
    expect(changedOrder(before, after)).toEqual([{ id: 'b', sort_order: 0 }, { id: 'a', sort_order: 1 }])
  })

  it('storagePathFromUrl saca la ruta dentro del bucket', () => {
    const url = 'https://abc.supabase.co/storage/v1/object/public/catalog/banners/x%20y.webp?t=1'
    expect(storagePathFromUrl(url, 'catalog')).toBe('banners/x y.webp')
    expect(storagePathFromUrl('https://otro.com/a.webp', 'catalog')).toBeNull()
    expect(storagePathFromUrl(null, 'catalog')).toBeNull()
  })
})
