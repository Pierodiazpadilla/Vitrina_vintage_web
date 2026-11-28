import { appendUnique, makeCover, moveItem, removeAt, removedImages, storagePathsOf } from '../../src/shared/imageList.js'

const img = (p) => ({ path: `products/X/${p}`, full: `/${p}-full.webp`, thumb: `/${p}-thumb.webp` })
const paths = (list) => list.map((i) => i.path.split('/').at(-1))

describe('imageList', () => {
  const list = [img('a'), img('b'), img('c'), img('d')]

  it('moveItem mueve una posición y no se sale de los bordes', () => {
    expect(paths(moveItem(list, 2, -1))).toEqual(['a', 'c', 'b', 'd'])
    expect(paths(moveItem(list, 0, 1))).toEqual(['b', 'a', 'c', 'd'])
    expect(moveItem(list, 0, -1)).toBe(list)
    expect(moveItem(list, 3, 1)).toBe(list)
  })

  it('makeCover lleva la foto al inicio sin desordenar el resto', () => {
    expect(paths(makeCover(list, 2))).toEqual(['c', 'a', 'b', 'd'])
    expect(makeCover(list, 0)).toBe(list)
    expect(makeCover(list, 9)).toBe(list)
  })

  it('removeAt quita solo esa foto y no muta la original', () => {
    expect(paths(removeAt(list, 1))).toEqual(['a', 'c', 'd'])
    expect(list).toHaveLength(4)
  })

  it('storagePathsOf da full + thumb webp e ignora fotos sin path', () => {
    expect(storagePathsOf([img('a'), { full: '/legacy.jpg' }])).toEqual(['products/X/a-full.webp', 'products/X/a-thumb.webp'])
    expect(storagePathsOf(undefined)).toEqual([])
  })

  it('removedImages compara por path', () => {
    expect(paths(removedImages(list, [img('b'), img('d')]))).toEqual(['a', 'c'])
    expect(removedImages(list, list)).toEqual([])
    expect(removedImages(null, list)).toEqual([])
  })

  it('appendUnique no repite paths', () => {
    expect(paths(appendUnique([img('a')], [img('a'), img('b'), img('b')]))).toEqual(['a', 'b'])
  })
})
