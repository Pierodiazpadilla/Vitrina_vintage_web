import { badgeModeOf, etaText, priceBadge } from '../../src/shared/priceBadge.js'

describe('priceBadge: modos de la etiqueta bajo el precio', () => {
  it('automático: stock para lo normal y PREVENTA para las preventas', () => {
    expect(priceBadge({ stock: 5 })).toEqual({ kind: 'stock', tone: 'neutral' })
    expect(priceBadge({ stock: 2, badge_mode: 'auto' })).toEqual({ kind: 'stock', tone: 'warm' })
    expect(priceBadge({ stock: 1 })).toBe(null)
    expect(priceBadge({ stock: 5, is_preorder: true })).toEqual({ kind: 'preorder', eta: '' })
    expect(priceBadge({ is_preorder: true, preorder_eta: '15 ene' })).toEqual({ kind: 'preorder', eta: '15 ene' })
  })

  it('preventa: muestra la fecha aunque el stock diga otra cosa', () => {
    expect(priceBadge({ stock: 5, badge_mode: 'preorder', preorder_eta: 'Enero 2027' })).toEqual({ kind: 'preorder', eta: 'enero 2027' })
  })

  it('personalizada: texto propio, con inglés opcional; vacía vuelve a automático', () => {
    const p = { stock: 5, badge_mode: 'custom', badge_label: 'Último lote', badge_label_en: 'Last batch' }
    expect(priceBadge(p)).toEqual({ kind: 'custom', text: 'Último lote' })
    expect(priceBadge(p, 'en')).toEqual({ kind: 'custom', text: 'Last batch' })
    expect(priceBadge({ ...p, badge_label_en: ' ' }, 'en')).toEqual({ kind: 'custom', text: 'Último lote' })
    expect(priceBadge({ ...p, badge_label: '  ' })).toEqual({ kind: 'stock', tone: 'neutral' })
  })

  it('ninguno y vendidos: sin etiqueta', () => {
    expect(priceBadge({ stock: 5, badge_mode: 'none' })).toBe(null)
    expect(priceBadge({ stock: 5, badge_mode: 'none', is_preorder: true })).toBe(null)
    expect(priceBadge({ status: 'sold', badge_mode: 'custom', badge_label: 'Último lote' })).toBe(null)
  })

  it('un modo desconocido (o un caché viejo sin la columna) es automático; "Llega" no se repite', () => {
    expect(badgeModeOf({ badge_mode: 'x' })).toBe('auto')
    expect(badgeModeOf({})).toBe('auto')
    expect(etaText('Llega en Enero')).toBe('en Enero')
    expect(etaText(null)).toBe('')
  })
})
