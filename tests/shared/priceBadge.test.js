import { autoBadge, badgeSettings, cleanBadges, etaText, priceBadges } from '../../src/shared/priceBadge.js'

const texts = (p, lang) => priceBadges(p, lang).map((b) => b.text ?? b.kind)

describe('priceBadges: etiquetas bajo el precio', () => {
  it('automática: stock para lo normal y PREVENTA para las preventas, con su color', () => {
    expect(autoBadge({ stock: 5 })).toEqual({ kind: 'stock', tone: 'neutral', variant: 'white_teal' })
    expect(autoBadge({ stock: 2 })).toEqual({ kind: 'stock', tone: 'warm', variant: 'amber_solid' })
    expect(autoBadge({ stock: 1 })).toBe(null)
    expect(autoBadge({ is_preorder: true, preorder_eta: 'Enero 2027' })).toEqual({ kind: 'preorder', eta: 'enero 2027', variant: 'amber_red' })
    expect(autoBadge({ stock: 5, auto_badge_variant: 'mint_green' }).variant).toBe('mint_green')
    expect(autoBadge({ stock: 5, auto_badge_variant: '#fff' }).variant).toBe('white_teal')
  })

  it('propias: en orden, tras la automática, con inglés opcional', () => {
    const p = { stock: 5, custom_badges: [{ text_es: 'Nuevo', text_en: 'New', variant: 'mint_green' }, { text_es: 'Oferta', text_en: ' ', variant: 'x' }] }
    expect(texts(p)).toEqual(['stock', 'Nuevo', 'Oferta'])
    expect(texts(p, 'en')).toEqual(['stock', 'New', 'Oferta'])
    expect(priceBadges(p)[2].variant).toBe('mint_green')
    expect(texts({ ...p, show_auto_badge: false })).toEqual(['Nuevo', 'Oferta'])
    expect(texts({ ...p, status: 'sold' })).toEqual([])
  })

  it('filas de la versión anterior (una sola etiqueta) y cachés sin columnas', () => {
    const old = { stock: 5, badge_mode: 'custom', badge_label: 'Último lote', badge_label_en: 'Last batch' }
    expect(texts(old)).toEqual(['Último lote'])
    expect(texts(old, 'en')).toEqual(['Last batch'])
    expect(texts({ ...old, badge_label: ' ' })).toEqual(['stock'])
    expect(texts({ stock: 5, badge_mode: 'none' })).toEqual([])
    expect(autoBadge({ stock: 5, badge_mode: 'preorder' }).kind).toBe('preorder')
    expect(badgeSettings({ badge_mode: 'x', custom_badges: 'roto' })).toMatchObject({ badges: [], showAuto: true })
  })

  it('al guardar: descarta vacías, recorta y usa el inglés si falta el español', () => {
    expect(cleanBadges([{ text_es: ' A ' }, { text_es: ' ' }, { text_en: 'B', variant: 'coral_red' }, null])).toEqual([
      { text_es: 'A', text_en: '', variant: 'mint_green' },
      { text_es: 'B', text_en: 'B', variant: 'coral_red' },
    ])
    expect(cleanBadges([{ text_es: 'x'.repeat(50) }])[0].text_es).toHaveLength(30)
  })

  it('turquesa se ve y se guarda verde; los otros colores retirados no cambian', () => {
    const p = { stock: 5, auto_badge_variant: 'teal_solid', custom_badges: [{ text_es: 'A', variant: 'teal_solid' }, { text_es: 'B', variant: 'navy_solid' }] }
    expect(priceBadges(p).map((b) => b.variant)).toEqual(['mint_green', 'mint_green', 'navy_solid'])
    expect(cleanBadges(['white_teal', 'amber_red', 'navy_solid', 'amber_soft', 'teal_solid'].map((variant) => ({ text_es: 'x', variant }))).map((b) => b.variant))
      .toEqual(['white_teal', 'amber_red', 'navy_solid', 'amber_soft', 'mint_green'])
  })

  it('"Llega" no se repite', () => {
    expect(etaText('Llega en Enero')).toBe('en Enero')
    expect(etaText(null)).toBe('')
  })
})
