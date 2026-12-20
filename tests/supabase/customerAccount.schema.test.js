import { readFileSync } from 'node:fs'

const flatten = (s) => s.replace(/--[^\n]*/g, '').replace(/\s+/g, ' ').toLowerCase()
const flat = flatten(readFileSync('supabase/schema.sql', 'utf8'))
const migration = flatten(readFileSync('supabase/migrations/20261219140000_customer_account.sql', 'utf8')).trim()
const createFn = readFileSync('supabase/functions/izipay-create-payment/index.ts', 'utf8')

describe('Cuenta de cliente: pedidos propios y direcciones', () => {
  it('schema.sql incluye la migración tal cual', () => expect(flat).toContain(migration))

  it('RLS: el cliente solo lee sus pedidos y administra solo sus direcciones; anon nada', () => {
    const own = '(select auth.uid()) = user_id'
    expect(migration).toContain(`on public.orders for select to authenticated using (${own})`)
    expect(migration).not.toMatch(/on public\.orders for (insert|update|delete)/)
    expect(migration).toContain('revoke all on public.customer_addresses from anon, authenticated')
    expect(migration).toContain(`for update to authenticated using (${own}) with check (${own})`)
    expect(migration).toContain(`for insert to authenticated with check (${own})`)
    expect(migration).not.toMatch(/to anon/)
  })

  it('documento del perfil: opcional pero completo, y el cliente lo puede editar; anon no', () => {
    const doc = flatten(readFileSync('supabase/migrations/20261220120000_lima_callao_document.sql', 'utf8')).trim()
    expect(flat).toContain(doc)
    expect(doc).toContain("document_type in ('identity', 'passport', 'foreigner_card', 'other')")
    expect(doc).toContain('grant update (document_type, document_type_other, document_number) on public.customer_profiles to authenticated')
    expect(doc).not.toMatch(/to anon/)
  })

  it('alias del perfil: opcional, de 1 a 24, lo edita el cliente; sin políticas nuevas ni permisos para anon', () => {
    const alias = flatten(readFileSync('supabase/migrations/20261220140000_profile_alias.sql', 'utf8')).trim()
    expect(flat).toContain(alias)
    expect(alias).toContain('check (alias is null or char_length(btrim(alias)) between 1 and 24)')
    expect(alias).toContain('grant update (alias) on public.customer_profiles to authenticated')
    expect(alias).not.toMatch(/to anon|policy|unique/)
  })

  it('izipay-create-payment saca user_id del JWT verificado, nunca del body', () => {
    expect(createFn).toContain('admin.auth.getUser(token)')
    expect(createFn).toContain('user_id: userId')
    // token sin verificar: ni bloquea la compra ni se reenvía al validar el cupón
    expect(createFn).toContain("Authorization: (userId && req.headers.get('Authorization')) ||")
    expect(createFn).not.toMatch(/(body|checkout|parsed\.value)\??\.user_?id/i)
  })
})
