import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const read = (f) => readFileSync(resolve(process.cwd(), f), 'utf8').replace(/\r\n/g, '\n')
const migration = read('supabase/migrations/20261223120000_product_code_video.sql')
const schema = read('supabase/schema.sql')
const flat = migration.replace(/--.*$/gm, '').replace(/\s+/g, ' ').toLowerCase()

describe('código automático y video (migración y schema.sql)', () => {
  it('schema.sql incluye la migración completa', () => {
    expect(schema).toContain(migration.trim())
  })
  it('secuencia de exactamente 8 dígitos, cerrada al cliente', () => {
    expect(flat).toContain('start with 10000000 minvalue 10000000 maxvalue 99999999 no cycle')
    expect(flat).toContain('revoke all on sequence public.products_code_seq from public, anon, authenticated')
  })
  it('UNIQUE sobre code y RPC solo para administradores', () => {
    expect(flat).toContain('unique (code)')
    expect(flat).toMatch(/function public\.generate_product_code\(\).*?if not public\.is_admin\(\) then raise exception/)
    expect(flat).toContain('revoke execute on function public.generate_product_code() from public, anon')
    expect(flat).toContain('revoke execute on function public.next_product_code() from public, anon, authenticated')
  })
  it('asigna o valida al insertar y bloquea cualquier cambio al actualizar', () => {
    expect(flat).toContain('before insert on public.products for each row execute function public.products_assign_code()')
    expect(flat).toContain("new.code !~ '^[1-9][0-9]{7}$'")
    expect(flat).toContain('before update on public.products for each row when (new.code is distinct from old.code) execute function public.products_lock_code()')
  })
  it('video_url: null o http(s)', () => {
    expect(flat).toContain('add column if not exists video_url text')
    expect(flat).toContain("check (video_url is null or video_url ~* '^https?://[^[:space:]]+$')")
  })
})
