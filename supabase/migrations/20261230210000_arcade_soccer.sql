-- Consola arcade: suma Gol Retro (soccer) a los récords en la cuenta y al ranking.
-- No toca los récords existentes. Los topes son los mismos de src/features/arcade/records.js.
-- Aplicar ANTES de publicar la web con el juego: sin esto, su ranking respondería con error.
-- Reversión: supabase/rollbacks/20261230210000_arcade_soccer.sql
-- Idempotente.
alter table public.arcade_scores drop constraint if exists arcade_scores_game_id_check;
alter table public.arcade_scores add constraint arcade_scores_game_id_check check (game_id in (
  'snake', 'mines', 'blocks', 'memory', 'bricks', 'road', 'defense', 'duel', 'tanks', 'cross', 'jump', 'fill',
  'maze', 'boom', 'echo', 'soccer'
));

create or replace function public.arcade_score_limit(p_game_id text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_game_id
    when 'snake' then 5000      -- tablero lleno: 4420
    when 'mines' then 999       -- el reloj del juego se detiene en 999 s
    when 'memory' then 999
    when 'duel' then 200        -- niveles
    when 'jump' then 100000     -- unos 20 por segundo como máximo
    when 'road' then 500000
    when 'bricks' then 500000
    when 'defense' then 500000
    when 'tanks' then 500000
    when 'cross' then 500000
    when 'blocks' then 1000000
    when 'fill' then 1000000
    when 'maze' then 1000000
    when 'boom' then 1000000
    when 'echo' then 100000     -- 140 niveles seguidos: unos 98 000
    when 'soccer' then 500000   -- máximo 150 por turno más 50 cada 5: más de 3000 turnos seguidos
  end;
$$;
revoke execute on function public.arcade_score_limit(text) from public, anon, authenticated;
