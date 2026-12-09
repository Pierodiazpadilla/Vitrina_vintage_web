// Fase 4: registro de consentimientos (Ley N° 29733) en customer_profiles.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { TERMS_VERSION, isTermsVersion, needsTermsAcceptance } from '../../src/shared/legal.js'

const read = (p) => readFileSync(resolve(process.cwd(), p), 'utf8')
const flatten = (s) => s.replace(/--[^\n]*/g, '').replace(/\s+/g, ' ').toLowerCase()
const flat = flatten(read('supabase/schema.sql'))
const migration = flatten(read('supabase/migrations/20261208140000_customer_consents.sql'))

describe('consentimientos en customer_profiles', () => {
  it('la migración está completa dentro de schema.sql', () => {
    expect(flat).toContain(migration.trim())
  })

  it('columnas de auditoría y checks', () => {
    for (const col of ['accepted_terms_at timestamptz', 'terms_version text', 'accepted_cookies_at timestamptz', 'marketing_consent_at timestamptz']) {
      expect(migration).toContain(`add column if not exists ${col}`)
    }
    expect(migration).toContain('check ((accepted_terms_at is null) = (terms_version is null))')
    expect(migration).toContain('alter column accepts_marketing set default false')
  })

  it('la versión del servidor coincide con la de la web', () => {
    expect(migration).toContain(`select '${TERMS_VERSION}'::text`)
    expect(isTermsVersion(TERMS_VERSION)).toBe(true)
    expect(isTermsVersion('2026-12-01')).toBe(false)
  })

  it('el cliente no puede escribir las columnas de consentimiento (sin GRANT)', () => {
    const grants = flat.match(/grant (insert|update) \([^)]*\) on public\.customer_profiles to authenticated/g) ?? []
    expect(grants.length).toBeGreaterThan(0)
    for (const g of grants) expect(g).not.toMatch(/accepted_terms_at|terms_version|accepted_cookies_at|marketing_consent_at/)
  })

  it('fechas siempre del servidor: trigger de publicidad, registro y RPC solo para authenticated', () => {
    expect(migration).toContain('before insert or update on public.customer_profiles for each row execute function public.customer_profiles_sync_consent()')
    expect(migration).toContain("accepted boolean := coalesce(meta ->> 'accepted_terms', '') = 'true'")
    expect(migration).toContain("coalesce(meta ->> 'accepts_marketing', '') = 'true'")
    expect(migration).toContain('uid uuid := auth.uid()')
    expect(migration).toContain('revoke execute on function public.accept_customer_terms(boolean, text, text) from public, anon')
    expect(migration).toContain('grant execute on function public.accept_customer_terms(boolean, text, text) to authenticated')
    expect(migration).not.toMatch(/p_accepted_at|p_terms_at|p_date/)
  })

  it('needsTermsAcceptance', () => {
    expect(needsTermsAcceptance(null)).toBe(true)
    expect(needsTermsAcceptance({ accepted_terms_at: null })).toBe(true)
    expect(needsTermsAcceptance({ accepted_terms_at: '2026-12-08T16:00:00Z' })).toBe(false)
  })
})
