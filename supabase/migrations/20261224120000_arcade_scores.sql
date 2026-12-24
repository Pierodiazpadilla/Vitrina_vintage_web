-- Récords de la consola arcade: mejor marca por cliente y juego, Top 5 y puesto propio.
--    * Los 12 juegos son los de src/features/arcade/records.js. En mines (segundos) y memory (movimientos) gana el
--      número MENOR; en los demás, el mayor. Esa regla vive solo en arcade_rank_key(): la usan el índice, el récord y
--      el ranking. Si algún día cambia, hay que recrear el índice arcade_scores_ranking_idx.
--    * El cliente no escribe la tabla: solo submit_arcade_score(). Cada uno lee lo suyo y el administrador, todo.
--    * El ranking público da primer nombre y puntaje; nunca correo, apellidos, alias ni user_id.
--    * El puntaje lo informa el navegador: los topes frenan números absurdos, no a quien sepa falsificar uno creíble.
-- Idempotente.

-- Interna: clave de orden. Siempre gana la MENOR.
create or replace function public.arcade_rank_key(p_game_id text, p_score integer)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case when p_game_id in ('mines', 'memory') then p_score else -p_score end;
$$;
revoke execute on function public.arcade_rank_key(text, integer) from public, anon, authenticated;

create table if not exists public.arcade_scores (
  user_id uuid not null references auth.users (id) on delete cascade,
  game_id text not null constraint arcade_scores_game_id_check check (game_id in (
    'snake', 'mines', 'blocks', 'memory', 'bricks', 'road', 'defense', 'duel', 'tanks', 'cross', 'jump', 'fill'
  )),
  best_score integer not null constraint arcade_scores_best_score_check check (best_score > 0),
  achieved_at timestamptz not null default now(), -- cambia solo al superar el récord: desempata a favor del primero
  created_at timestamptz not null default now(),
  primary key (user_id, game_id)
);
create index if not exists arcade_scores_ranking_idx
  on public.arcade_scores (game_id, public.arcade_rank_key(game_id, best_score), achieved_at, user_id);

alter table public.arcade_scores enable row level security;
revoke all on public.arcade_scores from public, anon, authenticated;
grant select, delete on public.arcade_scores to authenticated;

drop policy if exists "arcade_scores_read" on public.arcade_scores;
create policy "arcade_scores_read" on public.arcade_scores
  for select to authenticated using ((select auth.uid()) = user_id or (select public.is_admin()));
drop policy if exists "arcade_scores_admin_delete" on public.arcade_scores;
create policy "arcade_scores_admin_delete" on public.arcade_scores
  for delete to authenticated using ((select public.is_admin()));

-- Interna: tope creíble por juego (null = juego desconocido). Holgados: más vale no rechazar una partida real.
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
  end;
$$;
revoke execute on function public.arcade_score_limit(text) from public, anon, authenticated;

-- Interna: nombre para el ranking. Primera palabra (solo letras) del primer dato que la tenga; un texto con @ se
-- ignora entero, para que un correo escrito como nombre no asome ni a medias.
create or replace function public.arcade_display_name(p_full_name text, p_meta jsonb)
returns text
language sql
stable
set search_path = ''
as $$
  select coalesce((
    select rtrim(left(initcap(w.word), 18), '-''’')
    from unnest(array[p_full_name, p_meta ->> 'full_name', p_meta ->> 'name']) with ordinality as s (raw, n)
    cross join lateral (
      select substring(normalize(s.raw) from '[[:alpha:]]+(?:[''’-][[:alpha:]]+)*') as word
    ) as w
    where s.raw not like '%@%' and w.word is not null
    order by s.n
    limit 1
  ), 'Coleccionista');
$$;
revoke execute on function public.arcade_display_name(text, jsonb) from public, anon, authenticated;

-- Interna: ranking completo de un juego (trae user_id: jamás se expone al cliente).
create or replace function public.arcade_ranking(p_game_id text)
returns table (user_id uuid, score integer, rank bigint)
language sql
stable
set search_path = ''
as $$
  select s.user_id, s.best_score,
    row_number() over (order by public.arcade_rank_key(s.game_id, s.best_score), s.achieved_at, s.user_id)
  from public.arcade_scores s
  where s.game_id = p_game_id;
$$;
revoke execute on function public.arcade_ranking(text) from public, anon, authenticated;

create or replace function public.submit_arcade_score(p_game_id text, p_score integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_limit integer := public.arcade_score_limit(p_game_id);
  v_new boolean;
  v_result jsonb;
begin
  if v_uid is null then
    raise exception 'Debes iniciar sesión para guardar tu récord.' using errcode = '42501';
  end if;
  if v_limit is null then
    raise exception 'Juego desconocido.' using errcode = '22023';
  end if;
  if p_score is null or p_score <= 0 or p_score > v_limit then
    raise exception 'Puntaje fuera de rango.' using errcode = '22023';
  end if;

  -- una sola sentencia: dos partidas a la vez no pueden pisar la mejor
  insert into public.arcade_scores as s (user_id, game_id, best_score)
  values (v_uid, p_game_id, p_score)
  on conflict (user_id, game_id) do update
    set best_score = excluded.best_score, achieved_at = now()
    where public.arcade_rank_key(s.game_id, excluded.best_score) < public.arcade_rank_key(s.game_id, s.best_score);
  v_new := found;

  select jsonb_build_object(
    'best_score', r.score, 'is_new_record', v_new, 'rank', r.rank,
    'total_players', (select count(*) from public.arcade_scores a where a.game_id = p_game_id)
  ) into v_result
  from public.arcade_ranking(p_game_id) r
  where r.user_id = v_uid;
  return v_result;
end;
$$;
revoke execute on function public.submit_arcade_score(text, integer) from public, anon;
grant execute on function public.submit_arcade_score(text, integer) to authenticated;

create or replace function public.get_arcade_leaderboard(p_game_id text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_result jsonb;
begin
  if public.arcade_score_limit(p_game_id) is null then
    raise exception 'Juego desconocido.' using errcode = '22023';
  end if;

  with ranked as materialized (
    select * from public.arcade_ranking(p_game_id)
  ), shown as (
    select r.rank, r.score, coalesce(r.user_id = v_uid, false) as is_me,
      public.arcade_display_name(p.full_name, u.raw_user_meta_data) as display_name
    from ranked r
    join auth.users u on u.id = r.user_id
    left join public.customer_profiles p on p.user_id = r.user_id
    where r.rank <= 5 or r.user_id = v_uid
  )
  select jsonb_build_object(
    'top', coalesce((
      select jsonb_agg(jsonb_build_object('rank', s.rank, 'display_name', s.display_name, 'score', s.score, 'is_me', s.is_me) order by s.rank)
      from shown s where s.rank <= 5
    ), '[]'::jsonb),
    'me', (select jsonb_build_object('rank', s.rank, 'display_name', s.display_name, 'score', s.score) from shown s where s.is_me),
    'total_players', (select count(*) from ranked)
  ) into v_result;
  return v_result;
end;
$$;
revoke execute on function public.get_arcade_leaderboard(text) from public;
grant execute on function public.get_arcade_leaderboard(text) to anon, authenticated;

create or replace function public.get_my_arcade_scores()
returns table (game_id text, best_score integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Debes iniciar sesión para ver tus récords.' using errcode = '42501';
  end if;
  return query
    select s.game_id, s.best_score from public.arcade_scores s where s.user_id = auth.uid() order by s.game_id;
end;
$$;
revoke execute on function public.get_my_arcade_scores() from public, anon;
grant execute on function public.get_my_arcade_scores() to authenticated;
