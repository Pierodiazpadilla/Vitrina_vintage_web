import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { POLICY_SECTIONS } from '../../src/shared/policyImages.js'

const flatten = (s) => s.replace(/--[^\n]*/g, '').replace(/\s+/g, ' ').toLowerCase()
const raw = readFileSync('supabase/migrations/20261224130000_policy_images.sql', 'utf8')
const migration = flatten(raw).trim()

describe('Láminas de políticas (policy_images)', () => {
  it('schema.sql incluye la migración tal cual', () => {
    expect(flatten(readFileSync('supabase/schema.sql', 'utf8'))).toContain(migration)
  })

  it('precarga cada archivo de public/images/politicas una vez, con su ruta codificada y una sección que existe', () => {
    const rows = [...raw.matchAll(/^ {2}\('([a-z-]+)', '[^']+', '[^']+', '(\/images\/politicas\/[^']+)', (\d+), true\)/gm)]
    const files = rows.map(([, , url]) => decodeURIComponent(url.split('/').pop()))
    expect(files.sort()).toEqual(readdirSync('public/images/politicas').sort())
    for (const [, section, url] of rows) {
      expect(POLICY_SECTIONS).toContain(section)
      expect(url).not.toMatch(/\s/)
      expect(existsSync(`public${decodeURIComponent(url)}`)).toBe(true)
    }
    expect(rows.map((r) => Number(r[3]))).toEqual(rows.map((_, i) => i))
    expect(migration).toContain('where not exists (select 1 from public.policy_images)')
  })

  it('RLS: el público solo lee activas; lectura completa y escritura solo is_admin()', () => {
    expect(migration).toContain('alter table public.policy_images enable row level security')
    expect(migration).toContain('revoke all on public.policy_images from anon, authenticated')
    expect(migration).not.toMatch(/grant [^;]*(insert|update|delete)[^;]* to anon/)
    expect(migration).toMatch(/for select to anon, authenticated using \(is_active = true\)/)
    expect(migration).toMatch(/for select to authenticated using \(public\.is_admin\(\)\)/)
    expect(migration).toMatch(/for insert to authenticated with check \(public\.is_admin\(\)\)/)
    expect(migration).toMatch(/for update to authenticated using \(public\.is_admin\(\)\) with check \(public\.is_admin\(\)\)/)
    expect(migration).toMatch(/for delete to authenticated using \(public\.is_admin\(\)\)/)
    expect(migration).toContain('before update on public.policy_images for each row execute function public.set_updated_at()')
  })
})
