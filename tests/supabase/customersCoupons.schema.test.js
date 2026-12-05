// Fase 4: customer_profiles, coupons y validate_coupon en supabase/schema.sql y su migración.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const read = (p) => readFileSync(resolve(process.cwd(), p), 'utf8')
const flatten = (s) => s.replace(/--[^\n]*/g, '').replace(/\s+/g, ' ').toLowerCase()
const flat = flatten(read('supabase/schema.sql'))
const migration = flatten(read('supabase/migrations/20261128160000_customers_coupons.sql'))

describe('customer_profiles', () => {
  it('columnas y updated_at con trigger', () => {
    expect(flat).toContain('create table if not exists public.customer_profiles')
    for (const col of [
      'user_id uuid primary key references auth.users (id) on delete cascade',
      'email text not null',
      'full_name text not null',
      'phone text',
      'accepts_marketing boolean not null default true',
      'created_at timestamptz not null default now()',
      'updated_at timestamptz not null default now()',
    ]) expect(flat).toContain(col)
    expect(flat).toContain('create trigger customer_profiles_set_updated_at before update on public.customer_profiles for each row execute function public.set_updated_at()')
  })

  it('RLS: cada cliente su fila, is_admin() lee todas y nadie borra desde el cliente', () => {
    expect(flat).toContain('alter table public.customer_profiles enable row level security')
    expect(flat).toContain('on public.customer_profiles for select to authenticated using ((select auth.uid()) = user_id)')
    expect(flat).toContain('on public.customer_profiles for select to authenticated using (public.is_admin())')
    expect(flat).toContain('on public.customer_profiles for insert to authenticated with check ((select auth.uid()) = user_id')
    expect(flat).toContain('on public.customer_profiles for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)')
    expect(flat).not.toContain('on public.customer_profiles for delete')
    expect(flat).toContain('revoke all on public.customer_profiles from anon, authenticated')
    expect(flat).not.toMatch(/grant [^;]*delete[^;]* on public\.customer_profiles/)
    expect(flat).toContain('grant update (full_name, phone, accepts_marketing) on public.customer_profiles to authenticated')
  })

  it('el registro crea el perfil en el servidor (trigger en auth.users con search_path vacío)', () => {
    expect(flat).toContain('create trigger on_auth_user_created_customer after insert on auth.users for each row execute function public.handle_new_customer()')
    expect(flat).toMatch(/function public\.handle_new_customer\(\) returns trigger language plpgsql security definer set search_path = ''/)
    expect(flat).toContain('on conflict (user_id) do nothing')
  })
})

describe('coupons', () => {
  it('columnas y checks', () => {
    expect(flat).toContain('create table if not exists public.coupons')
    for (const col of [
      'id uuid primary key default gen_random_uuid()',
      'code text unique not null',
      'description_es text not null',
      'description_en text',
      "discount_type text not null check (discount_type in ('percentage', 'fixed_pen'))",
      'discount_value numeric(10,2) not null check (discount_value > 0)',
      'min_purchase_pen numeric(10,2) not null default 0 check (min_purchase_pen >= 0)',
      'max_uses int check (max_uses is null or max_uses > 0)',
      'used_count int not null default 0 check (used_count >= 0)',
      'requires_login boolean not null default true',
      'show_to_members boolean not null default true',
      'is_active boolean not null default true',
      'expires_at timestamptz',
    ]) expect(flat).toContain(col)
  })

  it('código siempre en MAYÚSCULAS y sin espacios', () => {
    expect(flat).toContain("new.code = upper(regexp_replace(coalesce(new.code, ''), '\\s', '', 'g'))")
    expect(flat).toContain('before insert or update of code on public.coupons')
    expect(flat).toContain("check (code ~ '^[a-z0-9_-]{3,32}$')")
  })

  it('RLS: CRUD exclusivo de is_admin(), nada para anon y miembros solo ven los vigentes visibles', () => {
    expect(flat).toContain('alter table public.coupons enable row level security')
    expect(flat).toContain('revoke all on public.coupons from anon')
    expect(flat).not.toMatch(/on public\.coupons for \w+ to anon/)
    expect(flat).toContain('on public.coupons for select to authenticated using ( is_active = true and show_to_members = true and (expires_at is null or expires_at > now())')
    for (const op of ['select', 'insert', 'update', 'delete']) {
      expect(flat).toMatch(new RegExp(`"coupons_admin_${op === 'select' ? 'read' : op}" on public\\.coupons for ${op} to authenticated (using|with check) \\(public\\.is_admin\\(\\)\\)`))
    }
  })
})

describe('validate_coupon', () => {
  it('security definer con search_path fijo, ejecutable por anon y authenticated', () => {
    expect(flat).toContain('function public.validate_coupon(p_code text, p_subtotal_pen numeric) returns jsonb language plpgsql stable security definer set search_path = public')
    expect(flat).toContain('revoke execute on function public.validate_coupon(text, numeric) from public')
    expect(flat).toContain('grant execute on function public.validate_coupon(text, numeric) to anon, authenticated')
  })

  it('aplica todas las reglas y nunca descuenta más que el subtotal', () => {
    for (const piece of [
      "upper(regexp_replace(btrim(coalesce(p_code, '')), '\\s', '', 'g'))",
      'c.is_active is not true',
      'c.expires_at is not null and c.expires_at <= now()',
      'c.max_uses is not null and c.used_count >= c.max_uses',
      'c.requires_login and auth.uid() is null',
      "'reason', 'login_required'",
      'v_sub < c.min_purchase_pen',
      'v_discount := round(v_sub * c.discount_value / 100, 2)',
      'v_discount := least(v_discount, v_sub)',
      "'discount_pen', v_discount",
      "'description_en', c.description_en",
    ]) expect(flat).toContain(piece)
  })
})

describe('migración 20261128160000_customers_coupons.sql', () => {
  it('es idéntica a la sección de schema.sql', () => {
    const start = migration.indexOf('create table if not exists public.customer_profiles')
    expect(start).toBeGreaterThanOrEqual(0)
    expect(flat).toContain(migration.slice(start).trim())
  })

  it('cada create policy tiene su drop policy if exists', () => {
    expect((migration.match(/create policy/g) || []).length).toBe((migration.match(/drop policy if exists/g) || []).length)
  })
})
