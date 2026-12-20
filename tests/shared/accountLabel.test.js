import { ALIAS_MAX, cleanAlias, getAccountLabel } from '../../src/shared/customers.js'
import { translate } from '../../src/shared/i18n/index.js'

const es = (k, v) => translate('es', k, v)
const en = (k, v) => translate('en', k, v)
const user = { id: 'u1', email: 'correo.ana@example.com', user_metadata: { full_name: 'Lucía Meta', name: 'Otro Nombre' } }

describe('getAccountLabel', () => {
  it('sin sesión: Invitado / Guest, aunque quede un perfil viejo', () => {
    expect(getAccountLabel({ user: null, profile: null, t: es })).toBe('Invitado')
    expect(getAccountLabel({ user: null, profile: { alias: 'Rey' }, t: en })).toBe('Guest')
  })

  it('alias → nombre del perfil → nombre de acceso → correo → Mi cuenta', () => {
    const label = (u, profile, t = es) => getAccountLabel({ user: u, profile, t })
    expect(label(user, { alias: 'Rey Tazo', full_name: 'Ana Ruiz' })).toBe('Rey Tazo')
    expect(label(user, { alias: null, full_name: 'Ana Ruiz' })).toBe('Ana')
    expect(label(user, { full_name: '  ' })).toBe('Lucía')
    expect(label({ ...user, user_metadata: { name: 'Otro Nombre' } }, null)).toBe('Otro')
    expect(label({ id: 'u1', email: 'correo.ana@example.com' }, null)).toBe('correo.ana')
    expect(label({ id: 'u1' }, null)).toBe('Mi cuenta')
    expect(label({ id: 'u1' }, null, en)).toBe('My account')
  })

  it('limpia espacios y saltos de línea; un alias en blanco no cuenta', () => {
    expect(getAccountLabel({ user, profile: { alias: ' \n ', full_name: '  Ana \n Ruiz' }, t: es })).toBe('Ana')
    expect(getAccountLabel({ user, profile: { alias: ' Rey \n\n Tazo ' }, t: es })).toBe('Rey Tazo')
  })
})

describe('cleanAlias', () => {
  it('vacío = null, una sola línea y 24 caracteres como la base', () => {
    for (const v of [null, undefined, '', ' \n\t ']) expect(cleanAlias(v)).toBeNull()
    expect(cleanAlias('  El \r\n Rey   Tazo ')).toBe('El Rey Tazo')
    expect(cleanAlias('x'.repeat(30))).toHaveLength(ALIAS_MAX)
    // no parte un emoji por la mitad
    expect(Array.from(cleanAlias('⚽🎴'.repeat(20)))).toHaveLength(ALIAS_MAX)
  })
})
