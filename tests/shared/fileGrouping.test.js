import { groupCatalogFiles, normalizeBaseName, prefixOf, sortPhotos, splitByBanner } from '../../src/shared/fileGrouping.js'
import { normalizeText } from '../../src/shared/text.js'

describe('normalizeText', () => {
  it('removes accents, lowercases and collapses spaces, also for NFD input', () => {
    expect(normalizeText('  POKÉMON   Licenciado ')).toBe('pokemon licenciado')
    expect(normalizeText('Álbum Tapa Dura')).toBe('album tapa dura')
  })
  it('tolerates null/undefined', () => {
    expect(normalizeText(null)).toBe('')
    expect(normalizeText(undefined)).toBe('')
  })
})

describe('normalizeBaseName', () => {
  it.each([
    ['VITRINAdblic (16)a.jpg', { key: 'vitrinadblic (16)', photoIndex: 'a' }],
    ['VITRINAdblic (16)b.jpg', { key: 'vitrinadblic (16)', photoIndex: 'b' }],
    ['VITRINAcabdz (0)c.png', { key: 'vitrinacabdz (0)', photoIndex: 'c' }],
    ['VITRINAvarm (0)C.jpg', { key: 'vitrinavarm (0)', photoIndex: 'c' }],
    ['VITRINAvarlicm (10)4.jpg.jpg', { key: 'vitrinavarlicm (10)', photoIndex: '4' }],
    ['VITRINAdblic (1)b.jpg.jpg', { key: 'vitrinadblic (1)', photoIndex: 'b' }],
    ['VITRINAdblic (24).jpg', { key: 'vitrinadblic (24)', photoIndex: null }],
    ['VITRINAdblic (19)A.jpg', { key: 'vitrinadblic (19)', photoIndex: 'a' }],
    ['VITRINAfut (16)a1.jpg', { key: 'vitrinafut (16)', photoIndex: 'a1' }],
    ['VITRINAfut (11)bcd.jpg', { key: 'vitrinafut (11)', photoIndex: 'bcd' }],
    ['VITRINAvarm (0)A15.jpg', { key: 'vitrinavarm (0)', photoIndex: 'a15' }],
    ['VITRINApokemon (11.1).jpg', { key: 'vitrinapokemon (11.1)', photoIndex: null }],
    ['Mundial USA_a.jpg', { key: 'mundial usa', photoIndex: 'a' }],
    ['Mundial USA_b.jpg', { key: 'mundial usa', photoIndex: 'b' }],
    ['mundial1a.jpg', { key: 'mundial1', photoIndex: 'a' }],
    ['mundial1b.jpg', { key: 'mundial1', photoIndex: 'b' }],
    ['Mundial USA 1994.jpg', { key: 'mundial usa 1994', photoIndex: null }],
  ])('%s', (file, expected) => {
    expect(normalizeBaseName(file)).toEqual(expected)
  })

  it('handles upper-case extensions', () => {
    expect(normalizeBaseName('VITRINAdigimon (2).JPG').key).toBe('vitrinadigimon (2)')
    expect(normalizeBaseName('VITRINAdigimon (2).jpeg').key).toBe('vitrinadigimon (2)')
  })

  it('accepts paths and only uses the file name', () => {
    expect(normalizeBaseName('_1 DRAGON BALL/LICENCIADOS/VITRINAdblic (7).jpg').key).toBe('vitrinadblic (7)')
    expect(normalizeBaseName('_1 DRAGON BALL\\LICENCIADOS\\VITRINAdblic (7).jpg').key).toBe('vitrinadblic (7)')
  })
})

describe('prefixOf', () => {
  it('extracts the prefix between VITRINA and the parenthesis', () => {
    expect(prefixOf('vitrinavarlicm (10)')).toBe('varlicm')
    expect(prefixOf('vitrinadblic (24)')).toBe('dblic')
  })
  it('returns empty string for non-catalog names', () => {
    expect(prefixOf('bienvenido')).toBe('')
  })
})

describe('sortPhotos', () => {
  it('puts the main photo first, then alphanumeric', () => {
    expect(sortPhotos([{ photoIndex: 'b' }, { photoIndex: null }, { photoIndex: 'a' }]).map((p) => p.photoIndex))
      .toEqual([null, 'a', 'b'])
  })
  it('does not mutate the input', () => {
    const input = [{ photoIndex: 'b' }, { photoIndex: 'a' }]
    sortPhotos(input)
    expect(input[0].photoIndex).toBe('b')
  })
})

const FUT = '_5 FUTBOL'
const DESC = '_ 35__ DESC'
const f = (relPath, md5 = relPath) => ({ relPath, md5 })
const keysOf = (groups) => groups.map((g) => g.files.map((x) => x.relPath.split('/').pop()))

describe('groupCatalogFiles (agrupación estricta)', () => {
  it('(16)a y (16)b de la misma carpeta SÍ son un producto', () => {
    const groups = groupCatalogFiles([f(`${FUT}/VITRINAfut (16)a.jpg`), f(`${FUT}/VITRINAfut (16)b.jpg`)])
    expect(keysOf(groups)).toEqual([['VITRINAfut (16)a.jpg', 'VITRINAfut (16)b.jpg']])
    expect(groups[0].key).toBe(`${FUT}/vitrinafut (16)`)
  })

  it('dos álbumes distintos de "Mundial USA" NO se agrupan', () => {
    const groups = groupCatalogFiles([
      f(`${FUT}/Mundial USA 1994.jpg`),
      f(`${FUT}/Mundial USA 1994 Panini.jpg`),
      f(`${FUT}/VITRINAfut (1).jpg`),
      f(`${FUT}/VITRINAfut (2).jpg`),
    ])
    expect(groups).toHaveLength(4)
    expect(groups.every((g) => g.files.length === 1)).toBe(true)
  })

  it('_a/_b y 1a/1b se agrupan solo con su mismo identificador', () => {
    const groups = groupCatalogFiles([
      f(`${FUT}/Mundial USA_a.jpg`), f(`${FUT}/Mundial USA_b.jpg`),
      f(`${FUT}/mundial1a.jpg`), f(`${FUT}/mundial1b.jpg`), f(`${FUT}/mundial2a.jpg`),
    ])
    expect(keysOf(groups)).toEqual([['Mundial USA_a.jpg', 'Mundial USA_b.jpg'], ['mundial1a.jpg', 'mundial1b.jpg'], ['mundial2a.jpg']])
  })

  it('el mismo nombre en dos subcarpetas normales son productos distintos', () => {
    const groups = groupCatalogFiles([
      f('_6 VARIADO/LICENCIADOS/MODERNAS , VIGENTES/VITRINAvarm (24).png'),
      f('_6 VARIADO/SIN LICENCIA/MODERNAS/VITRINAvarm (24).jpg'),
      f(`${FUT}/VITRINAfut (16)a.jpg`),
      f('_6 VARIADO/SIN LICENCIA/MODERNAS/VITRINAfut (16)b.jpg'),
    ])
    expect(groups).toHaveLength(4)
    expect(groups.some((g) => g.crossFolder)).toBe(false)
  })

  it('la carpeta de descuento se une a su única gemela y la misma imagen no se duplica', () => {
    const groups = groupCatalogFiles([
      f('_1 DRAGON BALL/LICENCIADOS/VITRINAdblic (24).jpg', 'same'),
      f(`${DESC}/VITRINAdblic (24).jpg`, 'same'),
      f('_1 DRAGON BALL/LICENCIADOS/VITRINAdblic (28).jpg', 'x'),
      f(`${DESC}/VITRINAdblic (28).jpg`, 'y'),
    ])
    expect(groups).toHaveLength(2)
    const g24 = groups.find((g) => g.base === 'vitrinadblic (24)')
    expect(g24.files).toHaveLength(1)
    expect(g24.relPaths).toHaveLength(2)
    expect(g24.crossFolder).toBe(true)
    const g28 = groups.find((g) => g.base === 'vitrinadblic (28)')
    expect(g28.files.map((x) => x.discount)).toEqual([false, true])
  })

  it('sin gemela única (0 o varias) la foto de descuento queda sola', () => {
    const groups = groupCatalogFiles([
      f(`${DESC}/VITRINAvarlic (32).jpg`),
      f(`${DESC}/VITRINAvarm (24).jpg`),
      f('_6 VARIADO/LICENCIADOS/MODERNAS , VIGENTES/VITRINAvarm (24).png'),
      f('_6 VARIADO/SIN LICENCIA/MODERNAS/VITRINAvarm (24).jpg'),
    ])
    expect(groups).toHaveLength(4)
    expect(groups.some((g) => g.crossFolder)).toBe(false)
  })
})

describe('splitByBanner (freno de seguridad por OCR)', () => {
  const group = (names, folder = FUT) => groupCatalogFiles(names.map((n) => f(`${folder}/${n}`)))[0]
  const p = (code, price) => ({ code, price })
  const names = (parts) => parts.map(({ group: g }) => g.files.map((x) => x.photoIndex ?? '·'))

  it('un solo banner + interiores sin banner: un producto', () => {
    const g = group(['VITRINAfut (16)a.jpg', 'VITRINAfut (16)a1.jpg', 'VITRINAfut (16)b.jpg'])
    const parts = splitByBanner(g, [p('MU0001', 80), null, p(null, null)])
    expect(parts).toHaveLength(1)
    expect(parts[0].group).toBe(g)
  })

  it('mismo código y precio en varias caras: un producto', () => {
    const g = group(['VITRINAfut (16)a.jpg', 'VITRINAfut (16)b.jpg'])
    expect(splitByBanner(g, [p('MU0001', 80), p('mu0001', 80)])).toHaveLength(1)
  })

  it('códigos distintos → productos separados; el interior "a1" va con "a"', () => {
    const g = group(['VITRINAfut (16)a.jpg', 'VITRINAfut (16)a1.jpg', 'VITRINAfut (16)b.jpg', 'VITRINAfut (16)b1.jpg'])
    const parts = splitByBanner(g, [p('MU0001', 80), null, p('MU0002', 80), p(null, null)])
    expect(names(parts)).toEqual([['a', 'a1'], ['b', 'b1']])
    expect(parts[0].group.key).toBe(g.key)
    expect(parts[1].group.key).toBe(`${g.key}#b`)
    expect(parts[1].indexes).toEqual([2, 3])
  })

  it('precios distintos (sin código) → productos separados', () => {
    const g = group(['VITRINAfut (19).png', 'VITRINAfut (19)A.png', 'VITRINAfut (19)B.jpg'])
    const parts = splitByBanner(g, [p(null, 120), null, p(null, 45)])
    expect(names(parts)).toEqual([['·', 'a'], ['b']])
  })

  it('gemela de descuento con OTRO código (caso real DB0106 vs DB0039) → separados', () => {
    const g = groupCatalogFiles([
      f('_1 DRAGON BALL/LICENCIADOS/VITRINAdblic (24).jpg', 'lic'),
      f(`${DESC}/VITRINAdblic (24).jpg`, 'desc'),
    ])[0]
    const parts = splitByBanner(g, [p('DB0039', 200), p('DB0106', 30)])
    expect(parts).toHaveLength(2)
    expect(parts.map(({ group: x }) => x.relPaths)).toEqual([
      ['_1 DRAGON BALL/LICENCIADOS/VITRINAdblic (24).jpg'],
      [`${DESC}/VITRINAdblic (24).jpg`],
    ])
  })

  it('gemela de descuento con el MISMO código y precio rebajado → sigue unida', () => {
    const g = groupCatalogFiles([
      f('_1 DRAGON BALL/LICENCIADOS/VITRINAdblic (28).jpg', 'lic'),
      f(`${DESC}/VITRINAdblic (28).jpg`, 'desc'),
    ])[0]
    expect(splitByBanner(g, [p('DB0050', 100), p('DB0050', 65)])).toHaveLength(1)
  })

  it('mismo código pero precio distinto en la misma carpeta → separados', () => {
    const g = group(['VITRINAfut (8)a.jpg', 'VITRINAfut (8)B.png'])
    expect(splitByBanner(g, [p('MU0009', 100), p('MU0009', 60)])).toHaveLength(2)
  })
})
