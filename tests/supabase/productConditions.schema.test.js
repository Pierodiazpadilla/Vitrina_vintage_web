// Texto de la migración. Su comportamiento (guardas, RLS, reversión y condition_slug = slugify) se ensayó en un Postgres local.
import { readFileSync } from 'node:fs'
import { DEFAULT_CONDITIONS } from '../../src/shared/condition.js'

const flatten = (s) => s.replace(/--.*$/gm, '').replace(/\s+/g, ' ').trim()
const read = (f) => flatten(readFileSync(f, 'utf8'))
const FILE = '20261231120000_product_conditions_origin.sql'
const sql = read(`supabase/migrations/${FILE}`)
const rollback = read(`supabase/rollbacks/${FILE}`)
const verify = readFileSync('scripts/verify-rls.mjs', 'utf8')

describe('Estado y Procedencia (SQL)', () => {
  it('schema.sql trae la migración tal cual', () => {
    expect(read('supabase/schema.sql')).toContain(sql)
  })

  it('origin_country: opcional, dos letras mayúsculas', () => {
    expect(sql).toContain('add column if not exists origin_country text;')
    expect(sql).toContain("check (origin_country is null or origin_country ~ '^[A-Z]{2}$')")
  })

  it('nace con las mismas opciones que el respaldo de la web y no revive las eliminadas', () => {
    expect(sql).toContain(DEFAULT_CONDITIONS.map((c) => `('${c.slug}', '${c.name_es}', '${c.name_en}', ${c.sort_order})`).join(', '))
    expect(sql).toContain('where not exists (select 1 from public.product_conditions)')
  })

  it('no toca los productos ni las Etiquetas (catalog_filters)', () => {
    expect(sql).not.toMatch(/(update|insert into|delete from) public\.products|catalog_filters|filter_group/)
  })

  it('no deja cambiar el slug ni eliminar una opción en uso', () => {
    expect(sql).toContain('new.slug <> old.slug')
    expect(sql).toContain('public.condition_slug(condition) = old.slug')
    expect(sql).toContain('before update or delete on public.product_conditions')
  })

  it('RLS: lectura pública, escritura solo de is_admin(); lo comprueba verify-rls', () => {
    expect(sql).toContain('alter table public.product_conditions enable row level security')
    expect(sql).toContain('revoke all on public.product_conditions from anon, authenticated')
    expect(sql).toContain('grant select on public.product_conditions to anon, authenticated;')
    expect(sql.match(/public\.is_admin\(\)/g)).toHaveLength(4)
    expect(sql.match(/revoke execute on function/g)).toHaveLength(2)
    expect(verify).toMatch(/TAXONOMY_TABLES = \[.*'product_conditions'\]/)
    expect(verify).toContain("select('code, origin_country')")
  })

  it('la reversión, en una transacción, devuelve el nombre a los productos antes de borrar la tabla', () => {
    expect(rollback).toMatch(/^begin;.*commit;$/)
    expect(rollback.indexOf('set condition = c.name_es')).toBeLessThan(rollback.indexOf('drop table'))
    expect(rollback.match(/drop [^;]+/g)).toEqual([
      'drop table if exists public.product_conditions', 'drop function if exists public.product_conditions_guard()',
      'drop function if exists public.condition_slug(text)', 'drop constraint if exists products_origin_country_check',
      'drop column if exists origin_country',
    ])
  })
})
