import { readFileSync } from 'node:fs'
import { BADGE_VARIANTS } from '../../src/shared/priceBadge.js'
import { PUBLISHER_LABELS } from '../../src/shared/publisherLabel.js'

const flatten = (s) => s.replace(/--.*$/gm, '').replace(/\s+/g, ' ').trim()
const read = (dir) => flatten(readFileSync(`supabase/${dir}`, 'utf8'))
const FILE = '20261230200000_publisher_label_teal_to_green.sql'
const sql = read(`migrations/${FILE}`)
const rollback = read(`rollbacks/${FILE}`)
const schema = read('schema.sql')

describe('Editorial / Marca y turquesa → verde (SQL)', () => {
  it('schema.sql trae la migración tal cual, y nada posterior vuelve a escribir turquesa', () => {
    expect(schema).toContain(sql)
    expect(schema.slice(schema.indexOf(sql) + sql.length)).not.toContain('teal_solid')
  })

  it('publisher_label: "editorial" por defecto y solo los valores del formulario', () => {
    expect(sql).toContain("add column if not exists publisher_label text not null default 'editorial'")
    expect(sql).toContain(`check (publisher_label in (${PUBLISHER_LABELS.map((v) => `'${v}'`).join(', ')}))`)
  })

  it('guarda cómo estaba antes de cambiar nada, fuera del alcance de la API, y no toca los otros colores', () => {
    expect(sql.indexOf('insert into vv_backup.badge_teal')).toBeLessThan(sql.indexOf('update public.products'))
    expect(sql).toContain('revoke all on schema vv_backup from public, anon, authenticated')
    expect(sql).toContain('alter table vv_backup.badge_teal enable row level security')
    for (const v of BADGE_VARIANTS.filter((x) => !['teal_solid', 'mint_green'].includes(x))) expect(sql).not.toContain(v)
    expect(sql).not.toMatch(/\b(policy|grant|delete from|drop column|drop table)\b/)
  })

  it('la reversión, en una transacción, devuelve el turquesa antes de borrar la copia y quita solo lo que agregó', () => {
    expect(rollback).toMatch(/^begin;.*commit;$/)
    expect(rollback.lastIndexOf('update public.products')).toBeLessThan(rollback.indexOf('drop table vv_backup.badge_teal'))
    expect(rollback.match(/drop [^;]+/g)).toEqual([
      'drop table vv_backup.badge_teal', 'drop schema vv_backup',
      'drop constraint if exists products_publisher_label_check', 'drop column if exists publisher_label',
    ])
  })
})
