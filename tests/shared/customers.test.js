import { csvCell, customersToCsv, filterCustomers, limaDate, marketingEmails, signUpErrors } from '../../src/shared/customers.js'
import { authErrorKey, createCustomerApi, profileFields } from '../../src/lib/customer.jsx'

const ROWS = [
  { user_id: '1', full_name: 'José Pérez', email: 'Jose@Example.com', phone: '+51 999 111 222', accepts_marketing: true, created_at: '2026-11-28T03:00:00Z' },
  { user_id: '2', full_name: 'Ana, "la coleccionista"', email: 'ana@example.com', phone: null, accepts_marketing: false, created_at: '2026-11-20T15:00:00Z' },
  { user_id: '3', full_name: '=HYPERLINK("http://x")', email: 'jose@example.com', phone: '', accepts_marketing: true, created_at: '2026-11-21T15:00:00Z' },
]

describe('exportación CSV de clientes', () => {
  it('cabecera, BOM para Excel, CRLF y fecha en hora de Lima', () => {
    const csv = customersToCsv(ROWS.slice(0, 1))
    expect(csv.startsWith('﻿Nombre,Correo,Teléfono,Acepta novedades,Fecha de registro\r\n')).toBe(true)
    // 03:00 UTC del 28 = 22:00 del 27 en Lima
    // un teléfono con "+" se protege igual que una fórmula (Excel lo evaluaría)
    expect(csv).toContain("José Pérez,Jose@Example.com,'+51 999 111 222,Sí,2026-11-27\r\n")
    expect(csv.endsWith('\r\n')).toBe(true)
  })

  it('escapa comas y comillas, y neutraliza fórmulas', () => {
    const csv = customersToCsv(ROWS)
    expect(csv).toContain('"Ana, ""la coleccionista""",ana@example.com,,No,2026-11-20')
    expect(csv).toContain(`"'=HYPERLINK(""http://x"")"`)
    expect(csvCell('-1')).toBe("'-1")
    expect(csvCell('@cmd')).toBe("'@cmd")
    expect(csvCell('línea\nnueva')).toBe('"línea\nnueva"')
    expect(csvCell(null)).toBe('')
  })

  it('limaDate tolera fechas inválidas', () => {
    expect(limaDate('no es fecha')).toBe('')
    expect(limaDate('2026-01-01T04:59:00Z')).toBe('2025-12-31')
  })
})

describe('lista de correos', () => {
  it('solo quienes aceptan marketing, sin duplicados y en minúsculas', () => {
    expect(marketingEmails(ROWS)).toEqual(['jose@example.com'])
  })

  it('buscador por nombre, correo o teléfono sin tildes', () => {
    expect(filterCustomers(ROWS, 'jose').map((r) => r.user_id)).toEqual(['1', '3'])
    expect(filterCustomers(ROWS, 'PÉREZ').map((r) => r.user_id)).toEqual(['1'])
    expect(filterCustomers(ROWS, '999').map((r) => r.user_id)).toEqual(['1'])
    expect(filterCustomers(ROWS, '  ')).toBe(ROWS)
  })
})

describe('registro de clientes', () => {
  const ok = { fullName: 'Ana Ruiz', email: 'ana@example.com', password: 'secreta123', phone: '' }

  it('valida nombre, correo, contraseña y teléfono opcional', () => {
    expect(signUpErrors(ok)).toEqual([])
    expect(signUpErrors({ ...ok, phone: '+51 987-654-321' })).toEqual([])
    expect(signUpErrors({ fullName: ' ', email: 'ana', password: 'corta', phone: 'abc' }))
      .toEqual(['account.err.name', 'account.err.email', 'account.err.password', 'account.err.phone'])
  })

  it('profileFields limpia los datos y acepta novedades por defecto', () => {
    expect(profileFields({ fullName: '  Ana   Ruiz ', phone: ' ' })).toEqual({ full_name: 'Ana Ruiz', phone: null, accepts_marketing: true })
    expect(profileFields({ fullName: 'Ana', phone: '999', acceptsMarketing: false }).accepts_marketing).toBe(false)
  })

  it('traduce los errores de Supabase Auth a claves de i18n', () => {
    expect(authErrorKey({ message: 'Invalid login credentials' })).toBe('account.err.credentials')
    expect(authErrorKey({ message: 'User already registered' })).toBe('account.err.exists')
    expect(authErrorKey({ message: 'Signups not allowed for this instance' })).toBe('account.err.signupDisabled')
    expect(authErrorKey({ message: '???' })).toBe('account.err.generic')
  })

  it('signUp manda los datos en los metadatos y emailRedirectTo = window.location.origin', async () => {
    const signUp = vi.fn(async () => ({ data: { session: null, user: { id: 'u' } }, error: null }))
    const api = createCustomerApi({ auth: { signUp } })
    const res = await api.signUp({ fullName: 'Ana Ruiz', email: ' Ana@Example.com ', password: 'secreta123', phone: '999', acceptsMarketing: true })
    expect(res).toEqual({ error: null, needsConfirmation: true })
    expect(signUp).toHaveBeenCalledWith({
      email: 'ana@example.com',
      password: 'secreta123',
      options: {
        emailRedirectTo: window.location.origin,
        data: { full_name: 'Ana Ruiz', phone: '999', accepts_marketing: true },
      },
    })
  })

  it('validateCoupon llama al RPC con el subtotal en soles y normaliza la respuesta', async () => {
    const rpc = vi.fn(async () => ({ data: { valid: false, reason: 'login_required' }, error: null }))
    const api = createCustomerApi({ rpc })
    expect(await api.validateCoupon('vip', 120.5)).toEqual({ valid: false, reason: 'login_required' })
    expect(rpc).toHaveBeenCalledWith('validate_coupon', { p_code: 'vip', p_subtotal_pen: 120.5 })
  })
})
