import { cleanVideoUrl, isBadVideoUrl, safeVideoUrl, videoPlatform } from '../../src/shared/video.js'

describe('enlace de video', () => {
  it.each([null, undefined, '', '   '])('vacío (%j) → null y no es un error', (v) => {
    expect(cleanVideoUrl(v)).toBeNull()
    expect(isBadVideoUrl(v)).toBe(false)
    expect(safeVideoUrl(v)).toBeNull()
  })
  it.each(['javascript:alert(1)', 'JavaScript:alert(1)', 'data:text/html,x', 'www.instagram.com/p/1', 'ftp://x.com', 'https://', 'https://a.com/x y', '//x.com'])('rechaza %s', (v) => {
    expect(isBadVideoUrl(v)).toBe(true)
    expect(safeVideoUrl(v)).toBeNull()
    expect(videoPlatform(v)).toBeNull()
  })
  it('recorta espacios alrededor', () => {
    expect(safeVideoUrl('  https://youtu.be/a ')).toBe('https://youtu.be/a')
  })
  it.each([
    ['https://www.instagram.com/reel/x', 'Instagram'], ['https://www.facebook.com/watch?v=1', 'Facebook'], ['https://m.facebook.com/x', 'Facebook'],
    ['https://fb.watch/x', 'Facebook'], ['https://vm.tiktok.com/x', 'TikTok'], ['https://youtu.be/x', 'YouTube'], ['HTTP://M.YOUTUBE.COM/watch?v=1', 'YouTube'],
    ['https://vimeo.com/1', null], ['https://notinstagram.com/x', null], ['https://instagram.com.evil.test/x', null],
  ])('%s → %s', (url, name) => {
    expect(videoPlatform(url)).toBe(name)
  })
})
