import { validateForPublish } from '../../src/shared/validation.js'

const ok = { price: 100, stock: 1, title: 'Álbum X', category: 'pokemon', is_original: true, code: 'PK0001', is_preorder: false }

describe('validateForPublish', () => {
  it('accepts a complete product', () => {
    expect(validateForPublish(ok)).toEqual([])
  })
  it('requires a positive price for normal products', () => {
    expect(validateForPublish({ ...ok, price: 0 })).toContain('Falta el precio')
    expect(validateForPublish({ ...ok, price: null })).toContain('Falta el precio')
    expect(validateForPublish({ ...ok, price: -5 })).toContain('Falta el precio')
  })
  it('lets preorders be published without price', () => {
    expect(validateForPublish({ ...ok, price: null, is_preorder: true })).toEqual([])
  })
  it('requires license to be defined', () => {
    expect(validateForPublish({ ...ok, is_original: null })).toContain('Indica la licencia: original, réplica o licenciado')
    expect(validateForPublish({ ...ok, is_original: null, license_type: 'licenciado' })).toEqual([])
    expect(validateForPublish({ ...ok, is_original: false })).toEqual([])
  })
  it('requires stock of at least 1', () => {
    expect(validateForPublish({ ...ok, stock: 0 })).toContain('El stock debe ser al menos 1')
  })
  it('requires title and category; the code is assigned by the database', () => {
    expect(validateForPublish({ ...ok, title: '  ' })).toContain('Falta el título')
    expect(validateForPublish({ ...ok, category: null })).toContain('Falta la categoría')
    expect(validateForPublish({ ...ok, category: 'No Es Slug' })).toContain('Falta la categoría')
    // categorías nuevas creadas en /admin (la FK de la base valida que existan)
    expect(validateForPublish({ ...ok, category: 'nueva-categoria' })).not.toContain('Falta la categoría')
    expect(validateForPublish({ ...ok, code: '' })).toEqual([])
  })
  it('requires each variant to have a label and a positive price', () => {
    expect(validateForPublish({ ...ok, variants: [{ label: 'Tapa dura', price: 250 }] })).toEqual([])
    expect(validateForPublish({ ...ok, variants: [{ label: '', price: 250 }] })).toContain('Cada versión necesita nombre y precio')
    expect(validateForPublish({ ...ok, variants: [{ label: 'A', price: 0 }] })).toContain('Cada versión necesita nombre y precio')
  })
  it('reports every problem at once', () => {
    expect(validateForPublish({}).length).toBeGreaterThanOrEqual(5)
  })
})
