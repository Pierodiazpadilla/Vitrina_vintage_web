import { conditionLabel, conditionValue, isLegacyCondition } from '../../src/shared/condition.js'
import { publisherLabel, publisherLabelKey } from '../../src/shared/publisherLabel.js'
import { translate } from '../../src/shared/i18n/index.js'

const show = (lang, product) => conditionLabel((k, v) => translate(lang, k, v), product, (p, f) => (lang === 'en' && p[`${f}_en`]) || p[f])

describe('Estado: Nuevo / Usado', () => {
  it('reconoce mayúsculas y conserva los textos anteriores tal cual', () => {
    expect(['NUEVO', ' usado ', 'Set completo a pegar', null].map(conditionValue)).toEqual(['Nuevo', 'Usado', 'Set completo a pegar', ''])
    expect(['NUEVO', '', null, 'Sellado'].map(isLegacyCondition)).toEqual([false, false, false, true])
  })

  it('en la ficha: traducido; un texto anterior, con su traducción propia', () => {
    expect(show('es', { condition: 'NUEVO' })).toBe('Nuevo')
    expect(show('en', { condition: 'Usado', condition_en: 'Sealed' })).toBe('Used')
    expect(show('en', { condition: 'Sellado', condition_en: 'Sealed' })).toBe('Sealed')
    expect(show('es', { condition: 'Sellado' })).toBe('Sellado')
    expect(show('en', { condition: null, condition_en: 'Sealed' })).toBe('')
  })
})

it('Editorial es el valor por defecto; Marca / Brand', () => {
  expect([undefined, null, 'x', 'marca'].map(publisherLabel)).toEqual(['editorial', 'editorial', 'editorial', 'marca'])
  expect(['es', 'en'].map((l) => translate(l, publisherLabelKey('marca')))).toEqual(['Marca', 'Brand'])
  expect(['es', 'en'].map((l) => translate(l, publisherLabelKey()))).toEqual(['Editorial', 'Publisher'])
})
