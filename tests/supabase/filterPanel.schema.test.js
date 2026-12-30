// Texto de las migraciones del panel de filtros. El comportamiento de los triggers se ensayó en un Postgres local.
import { readFileSync } from 'node:fs'
import { DEFAULT_PANEL } from '../../src/shared/filterPanel.js'

const read = (f) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n')
const step1 = read('supabase/migrations/20261228170000_filter_panel.sql')
const step2 = read('supabase/migrations/20261228180000_license_editorials.sql')
const undo1 = read('supabase/rollbacks/20261228170000_filter_panel.sql')
const undo2 = read('supabase/rollbacks/20261228180000_license_editorials.sql')
const order = read('supabase/migrations/20261230120000_filter_panel_order.sql')
const undoOrder = read('supabase/rollbacks/20261230120000_filter_panel_order.sql')
const schema = read('supabase/schema.sql')
const verify = read('scripts/verify-rls.mjs')
const fn = (name) => step1.slice(step1.indexOf(`function public.${name}(`), step1.indexOf('$$;', step1.indexOf(`function public.${name}(`)))

describe('panel de filtros: migraciones', () => {
  it('schema.sql incluye las dos, en orden', () => {
    expect(schema).toContain(step1.trim())
    expect(schema.indexOf(step2.trim())).toBeGreaterThan(schema.indexOf(step1.trim()))
  })
  it('grupos y rangos iniciales iguales a la estructura de respaldo de la web', () => {
    const before = { compra: ['Compra', 'Purchase'], categoria: ['Categoría', 'Category'] } // renombrados después
    for (const g of DEFAULT_PANEL) {
      const [es, en] = before[g.slug] ?? [g.name_es, g.name_en]
      expect(step1).toMatch(new RegExp(`\\('${g.slug}', '${es}', '${en}', '${g.source}', true, \\d+, ${g.in_panel}\\)`))
    }
    for (const o of DEFAULT_PANEL.find((g) => g.source === 'year').options) {
      expect(step1).toMatch(new RegExp(`\\('anio', '${o.slug}', '${o.name_es.replace('+', '\\+')}', '${o.name_en.replace('+', '\\+')}', \\d+, ${o.range_min}, ${o.range_max}\\)`))
    }
  })
  it('orden y nombres nuevos: en schema.sql, iguales al respaldo, sin tocar slugs ni productos, y reversibles', () => {
    expect(schema.indexOf(order.trim())).toBeGreaterThan(schema.indexOf(step2.trim()))
    const [buy, price, cat] = DEFAULT_PANEL
    expect(order).toContain(`when '${buy.slug}' then 1 when '${price.slug}' then 2 when '${cat.slug}' then 3 else 4`)
    for (const row of [buy, cat, ...buy.options]) expect(order).toContain(`set name_es = '${row.name_es}', name_en = '${row.name_en}'`)
    for (const [es, en] of [['Compra', 'Purchase'], ['Categoría', 'Category'], ['Solo preventas', 'Pre-orders only'], ['Ofertas', 'Deals']]) {
      expect(undoOrder).toContain(`set name_es = '${es}', name_en = '${en}'`)
    }
    for (const sql of [order, undoOrder]) expect(sql).not.toMatch(/set slug|in_panel|public\.products|delete|insert/i)
  })
  it('no escribe en products y aborta si algo cambió', () => {
    expect(step1).not.toMatch(/(update|insert into|delete from|alter table) public\.products/)
    expect(step1).toContain('cambió productos que no debía: se deshace todo')
  })
  it('jerarquía: 3 niveles, mismo grupo, sin ciclos; license_type solo de primer nivel', () => {
    const tree = fn('catalog_filters_check_tree')
    expect(tree).toContain('new.parent_id = new.id')
    expect(tree).toContain('v_parent.filter_group <> new.filter_group')
    expect(tree).toContain('v_parent.parent_id is not null or exists (select 1 from public.catalog_filters where parent_id = new.id)')
    expect(step1).toMatch(/before insert or update on public\.catalog_filters/)
    expect(fn('products_check_license_level')).toContain('slug = new.license_type and parent_id is not null')
  })
  it('borrado seguro: opción, descendientes, grupo y subcategoría, en cualquier estado del producto', () => {
    const usage = fn('catalog_filter_usage')
    expect(usage).toContain('c.parent_id = p_filter.id')
    expect(usage + fn('filter_groups_guard') + fn('subcategories_guard_delete')).not.toMatch(/status/)
    expect(fn('filter_groups_guard')).toContain('old.is_system')
    expect(fn('filter_groups_guard')).toContain('public.catalog_filter_usage(f) > 0')
    for (const t of ['before delete on public.catalog_filters', 'before update or delete on public.filter_groups', 'before delete on public.subcategories']) expect(step1).toContain(t)
  })
  it('RLS: lectura pública y escritura solo de is_admin(); funciones con search_path fijo y sin acceso público', () => {
    expect(step1).toContain('alter table public.filter_groups enable row level security')
    expect(step1).toContain('revoke all on public.filter_groups from anon, authenticated')
    expect(step1.match(/public\.is_admin\(\)/g)).toHaveLength(4)
    const functions = step1.match(/create or replace function/g).length
    expect(step1.match(/set search_path = public/g)).toHaveLength(functions)
    expect(step1.match(/revoke execute on function/g)).toHaveLength(functions)
    expect(verify).toContain("'filter_groups'")
    expect(verify).not.toContain("filter_group: 'rls'")
  })
  it('paso 2: 6 editoriales y 10 productos; 10000039 queda sin asignar', () => {
    for (const s of ['navarrete', 'panini', 'bigbang', 'berlin', 'dkv', 'otros']) expect(step2).toContain(`('licenciado-${s}', `)
    const rows = [...step2.matchAll(/^\s+\('(\w+)', 'licenciado-(\w+)'\)/gm)].map((m) => [m[1], m[2]])
    expect(rows).toHaveLength(10)
    expect(rows.filter(([, e]) => e === 'navarrete')).toHaveLength(7)
    expect(rows.map(([code]) => code)).not.toContain('10000039')
    expect(step2).not.toMatch(/set license_type/)
  })
  it('cada paso tiene reversión; la del primero no pierde subfiltros asignados sin avisar', () => {
    for (const c of ['parent_id', 'range_min', 'range_max', 'in_panel']) expect(undo1).toContain(`drop column if exists ${c}`)
    expect(undo1).toContain('raise exception')
    expect(undo2).toContain('delete from public.catalog_filters where filter_group = \'licencia\' and parent_id is not null')
  })
})
