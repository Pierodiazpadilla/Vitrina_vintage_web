import { readFileSync } from 'node:fs'

const read = (f) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n')
const migration = read('supabase/migrations/20261228120000_license_fk_editable_code.sql')
const schema = read('supabase/schema.sql')

describe('licencia dinámica y código editable', () => {
  it('schema.sql termina con la migración completa', () => {
    expect(schema.trimEnd().endsWith(migration.trim())).toBe(true)
  })
  it('la licencia se valida contra el gestor, no contra una lista fija', () => {
    expect(migration).toContain('drop constraint if exists products_license_type_check')
    expect(migration).toContain('foreign key (license_group, license_type) references public.catalog_filters (filter_group, slug)')
    expect(migration).toContain("set license_type = 'remasterizado' where license_type = 'replica'")
  })
  it('el código se valida igual que en src/shared/productCode.js', () => {
    expect(migration).toContain("'^[A-Z0-9]+(-[A-Z0-9]+)*$'")
    expect(migration).toContain('not between 3 and 32')
    expect(migration).toContain('drop trigger if exists products_lock_code')
  })
})
