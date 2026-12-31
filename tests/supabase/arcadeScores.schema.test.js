import { readFileSync } from 'node:fs'
import { RECORD_KIND, isValidScore } from '../../src/features/arcade/records.js'

const read = (f) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n')
const migration = read('supabase/migrations/20261224120000_arcade_scores.sql')
const added = read('supabase/migrations/20261230210000_arcade_soccer.sql')
const strip = (sql) => sql.replace(/--[^\n]*/g, '').replace(/\s+/g, ' ')
const flat = migration.replace(/--[^\n]*/g, '').replace(/\s+/g, ' ')
const ids = (s) => [...s.matchAll(/'([a-z]+)'/g)].map((m) => m[1]).sort()
const games = Object.keys(RECORD_KIND)

describe('arcade_scores (migración y schema.sql)', () => {
  it('schema.sql incluye la migración completa', () => {
    expect(read('supabase/schema.sql')).toContain(migration.trim())
  })

  it('los mismos 16 juegos, topes y dirección que la consola', () => {
    const latest = strip(added)
    expect(read('supabase/schema.sql')).toContain(added.trim())
    expect(games).toHaveLength(16)
    expect(ids(latest.match(/check \(game_id in \(([^)]*)\)/)[1])).toEqual([...games].sort())
    expect(ids(flat.match(/p_game_id in \(([^)]*)\) then p_score else -p_score/)[1])).toEqual(games.filter((g) => RECORD_KIND[g] === 'low').sort())
    const limits = [...latest.matchAll(/when '([a-z]+)' then (\d+)/g)].map((m) => [m[1], Number(m[2])])
    expect(limits.map(([g]) => g).sort()).toEqual([...games].sort())
    for (const [game, limit] of limits) expect([game, isValidScore(game, limit), isValidScore(game, limit + 1)]).toEqual([game, true, false])
    expect(latest).toContain("set search_path = ''")
    expect(latest).toContain('revoke execute on function public.arcade_score_limit(text) from public, anon, authenticated')
  })

  it('sumar un juego no toca récords, y volver atrás guarda los suyos antes de quitarlos', () => {
    expect(strip(added)).not.toMatch(/\b(update|delete|insert|truncate|drop table)\b/i)
    const back = strip(read('supabase/rollbacks/20261230210000_arcade_soccer.sql'))
    expect(back).toMatch(/^ ?begin;.*commit; ?$/)
    expect(back.indexOf('insert into vv_backup.arcade_soccer_scores')).toBeLessThan(back.indexOf('delete from public.arcade_scores'))
    expect(back.match(/delete from[^;]*/g)).toEqual(["delete from public.arcade_scores where game_id = 'soccer'"])
    expect(ids(back.match(/check \(game_id in \(([^)]*)\)/)[1])).toEqual(games.filter((g) => g !== 'soccer').sort())
    expect(back).toContain('revoke all on vv_backup.arcade_soccer_scores from public, anon, authenticated')
  })

  it('el cliente lee lo suyo y no escribe la tabla; borra solo el administrador', () => {
    expect(flat).toContain('alter table public.arcade_scores enable row level security')
    expect(flat).toContain('revoke all on public.arcade_scores from public, anon, authenticated')
    expect(flat).toContain('grant select, delete on public.arcade_scores to authenticated')
    expect(flat).not.toMatch(/for (insert|update|all) to/)
    expect(flat).toContain('for delete to authenticated using ((select public.is_admin()))')
  })

  it('RPC con search_path vacío y permisos exactos; las internas, cerradas', () => {
    expect(flat.match(/create or replace function/g)).toHaveLength(7)
    expect(flat.match(/set search_path = ''/g)).toHaveLength(7)
    expect(flat.match(/grant execute[^;]*/g)).toEqual([
      'grant execute on function public.submit_arcade_score(text, integer) to authenticated',
      'grant execute on function public.get_arcade_leaderboard(text) to anon, authenticated',
      'grant execute on function public.get_my_arcade_scores() to authenticated',
    ])
    for (const fn of ['arcade_rank_key(text, integer)', 'arcade_score_limit(text)', 'arcade_display_name(text, jsonb)', 'arcade_ranking(text)']) {
      expect(flat).toContain(`revoke execute on function public.${fn} from public, anon, authenticated`)
    }
  })

  it('verify-rls cubre la tabla y las RPC', () => {
    const verify = read('scripts/verify-rls.mjs')
    for (const s of ['arcade_scores', 'submit_arcade_score', 'get_arcade_leaderboard', 'get_my_arcade_scores']) expect(verify).toContain(s)
  })
})
