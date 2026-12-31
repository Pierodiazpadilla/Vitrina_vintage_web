import {
  DEFAULT_CONDITIONS, conditionLabel, conditionName, conditionValue, isLegacyCondition, newConditionSlug,
} from '../../src/shared/condition.js'
import { publisherLabel, publisherLabelKey } from '../../src/shared/publisherLabel.js'
import { translate } from '../../src/shared/i18n/index.js'

const show = (lang, product, rows = DEFAULT_CONDITIONS) => conditionLabel(product, rows, lang, (p, f) => (lang === 'en' && p[`${f}_en`]) || p[f])

describe('Estado: opciones administrables y textos anteriores', () => {
  it('reconoce mayúsculas y conserva los textos anteriores tal cual', () => {
    expect(['NUEVO', 'Nuevo', ' usado ', 'Set completo a pegar', null].map((v) => conditionValue(v))).toEqual(['nuevo', 'nuevo', 'usado', 'Set completo a pegar', ''])
    expect(['NUEVO', '', null, 'Sellado', 'Tal cual sale en la foto'].map((v) => isLegacyCondition(v))).toEqual([false, false, false, true, true])
  })

  it('en la ficha: traducido; un texto anterior, con su traducción propia', () => {
    expect(show('es', { condition: 'NUEVO' })).toBe('Nuevo')
    expect(show('en', { condition: 'usado', condition_en: 'Sealed' })).toBe('Used')
    expect(show('en', { condition: 'Sellado', condition_en: 'Sealed' })).toBe('Sealed')
    expect(show('es', { condition: 'Sellado' })).toBe('Sellado')
    expect(show('en', { condition: null, condition_en: 'Sealed' })).toBe('')
  })

  it('renombrar llega a todos los productos de esa opción, también a los que dicen "NUEVO"', () => {
    const rows = [{ slug: 'nuevo', name_es: 'Nuevo de fábrica', name_en: null }]
    for (const condition of ['nuevo', 'Nuevo', 'NUEVO']) expect(show('es', { condition }, rows)).toBe('Nuevo de fábrica')
    expect(show('en', { condition: 'nuevo' }, rows)).toBe('Nuevo de fábrica')
    expect(conditionName('Set completo a pegar', rows)).toBe('Set completo a pegar')
  })

  it('una opción nueva no reutiliza el slug de otra ya renombrada', () => {
    expect(newConditionSlug('Como nuevo', DEFAULT_CONDITIONS)).toBe('como-nuevo')
    expect(newConditionSlug('Nuevo', [{ slug: 'nuevo' }, { slug: 'nuevo-2' }])).toBe('nuevo-3')
    expect(newConditionSlug('★', DEFAULT_CONDITIONS)).toBe('')
  })
})

it('Editorial es el valor por defecto; Marca / Brand', () => {
  expect([undefined, null, 'x', 'marca'].map(publisherLabel)).toEqual(['editorial', 'editorial', 'editorial', 'marca'])
  expect(['es', 'en'].map((l) => translate(l, publisherLabelKey('marca')))).toEqual(['Marca', 'Brand'])
  expect(['es', 'en'].map((l) => translate(l, publisherLabelKey()))).toEqual(['Editorial', 'Publisher'])
})
