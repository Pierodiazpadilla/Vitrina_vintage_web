import { readFileSync } from 'node:fs'

const flatten = (s) => s.replace(/--[^\n]*/g, '').replace(/\s+/g, ' ').toLowerCase()
const flat = flatten(readFileSync('supabase/schema.sql', 'utf8'))
const migration = flatten(readFileSync('supabase/migrations/20261215120000_izipay_orders.sql', 'utf8')).trim()
const deletion = flatten(readFileSync('supabase/migrations/20261216120000_orders_admin_delete.sql', 'utf8')).trim()
const verify = readFileSync('scripts/verify-rls.mjs', 'utf8')
const createFn = readFileSync('supabase/functions/izipay-create-payment/index.ts', 'utf8')
const webhook = readFileSync('supabase/functions/izipay-webhook/index.ts', 'utf8')

const RPCS = [
  'reserve_order_stock(uuid, int)',
  'confirm_izipay_order_paid(text, bigint, text, text, text, text)',
  'release_order_reservation(text, text, text)',
  'release_expired_reservations()',
]

describe('orders (pagos Izipay)', () => {
  it('columnas pedidas', () => {
    for (const c of [
      'id uuid primary key default gen_random_uuid()',
      'order_code text unique not null',
      "status text not null default 'pending_payment' check (status in ('pending_payment', 'paid', 'failed', 'cancelled', 'expired'))",
      'customer_name text not null', 'customer_email text not null', 'customer_phone text not null',
      'delivery_method text not null', "delivery_details jsonb not null default '{}'::jsonb", 'items jsonb not null',
      "currency text not null check (currency in ('pen', 'usd'))", 'exchange_rate numeric(10,4) not null',
      'subtotal_pen numeric(10,2) not null', 'shipping_pen numeric(10,2) not null', 'discount_pen numeric(10,2) not null',
      'total_pen numeric(10,2) not null', 'total_charged numeric(10,2) not null', 'coupon_code text',
      'izipay_transaction_id text', 'izipay_uuid text', 'izipay_raw_status text', 'stock_reserved_until timestamptz',
      'paid_at timestamptz', 'created_at timestamptz default now()', 'updated_at timestamptz default now()',
    ]) expect(migration).toContain(c)
    expect(migration).toContain("'vv-' || to_char(now() at time zone 'america/lima', 'yyyy')")
  })

  it('RLS: solo is_admin() lee y actualiza; anon no toca la tabla; nadie inserta desde el cliente', () => {
    expect(migration).toContain('alter table public.orders enable row level security')
    expect(migration).toContain('revoke all on public.orders from anon, authenticated')
    expect(migration).toMatch(/for select to authenticated using \(public\.is_admin\(\)\)/)
    expect(migration).toMatch(/for update to authenticated using \(public\.is_admin\(\)\) with check \(public\.is_admin\(\)\)/)
    expect(migration).not.toMatch(/on public\.orders for insert/)
    expect(migration).not.toMatch(/grant [a-z, ]*insert[a-z, ]* on public\.orders/)
  })

  it('las RPC de stock solo las ejecuta la service role', () => {
    for (const fn of RPCS) {
      expect(migration).toContain(`revoke execute on function public.${fn} from public, anon, authenticated`)
      expect(migration).toContain(`grant execute on function public.${fn} to service_role`)
    }
  })

  it('reserva con bloqueo de filas, descuenta reservas vigentes y confirma de forma idempotente', () => {
    expect(migration).toContain('for update of p')
    expect(migration).toContain('o2.stock_reserved_until > now()')
    expect(migration).toContain("if o.status = 'paid' then return jsonb_build_object('ok', true, 'status', 'paid', 'already_paid', true")
    expect(migration).toContain("raise exception 'amount_mismatch'")
    expect(migration).toContain("status = case when r.stock - r.qty <= 0 and status = 'published' then 'sold' else status end")
  })

  it('schema.sql incluye la migración', () => expect(flat).toContain(migration))

  it('el admin solo borra pedidos cerrados (nunca pagados ni pendientes)', () => {
    expect(deletion).toContain('grant delete on public.orders to authenticated')
    expect(deletion).toContain("for delete to authenticated using (public.is_admin() and status in ('cancelled', 'failed', 'expired'))")
    expect(deletion).not.toMatch(/'paid'|'pending_payment'/)
    expect(flat).toContain(deletion)
  })

  it('verify-rls revisa orders y las RPC de stock', () => {
    expect(verify).toContain("from('orders')")
    for (const fn of ['confirm_izipay_order_paid', 'reserve_order_stock', 'release_order_reservation', 'release_expired_reservations']) expect(verify).toContain(`'${fn}'`)
  })

  it('las Edge Functions recalculan en el servidor y verifican la firma antes de procesar', () => {
    expect(createFn).toContain("from('products')")
    expect(createFn).toContain("rpc('validate_coupon'")
    expect(createFn).toContain("rpc('reserve_order_stock'")
    expect(createFn).toContain('/api-payment/V4/Charge/CreatePayment')
    expect(createFn).toContain('IZIPAY_REST_PASSWORD')
    const verifyAt = webhook.indexOf('verifyKrAnswer(fields')
    expect(verifyAt).toBeGreaterThan(0)
    expect(webhook.indexOf("rpc('confirm_izipay_order_paid'")).toBeGreaterThan(verifyAt)
    expect(webhook.indexOf('createClient(supabaseUrl')).toBeGreaterThan(verifyAt)
  })
})
