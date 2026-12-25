-- ป้ายระดับคิวอ่านงานที่จัดในเว็บเรา (เช่น ZEER GO KYU WAR) + อันดับ RATING POINT เปิดเร็วขึ้น (25 ธ.ค. 2569)
-- กติกาเดิมทุกข้อใน docs/KYU_LEVEL_AND_EXAMS.md: ระดับ = รุ่นคิวล่าสุดที่ลงแข่ง ไม่ต่ำกว่าที่สอบผ่าน

-- one row per athlete and division of finished web events, refreshed on a schedule
create table if not exists gt_private.web_results_v1 (
  event_id text not null, division_id uuid not null, go_id text not null, title text not null, event_date date not null, division text not null,
  strength int, place int, players int, points numeric, wins int, primary key (division_id, go_id));
create index if not exists web_results_v1_go on gt_private.web_results_v1 (go_id);
alter table gt_private.web_results_v1 enable row level security;
revoke all on gt_private.web_results_v1 from public, anon, authenticated;

create or replace function gt_private.refresh_web_results_v1() returns int
language plpgsql security definer set search_path to 'pg_catalog' as $$
declare n int;
begin
  delete from gt_private.web_results_v1 where true;
  insert into gt_private.web_results_v1
  with dv as materialized (
    select t.id tid, t.title, t.event_date::date d, x.id did, x.name from public.gt_tournaments t join public.gt_divisions x on x.tournament_id = t.id
    where t.published and not t.pairing_preview and t.event_date::date <= current_date
      and exists (select 1 from public.gt_matches m where m.division_id = x.id and m.state = 'verified')
      and not exists (select 1 from gt_private.result_aliases_v3 al where al.kind = 'event' and al.source_key = 'web:' || t.id)
  ), ranked as materialized (
    select dv.did, c.athlete_id, c.pool, c.pos, c.score, c.wins, count(*) over (partition by dv.did, c.pool) players
    from dv cross join lateral gt_private.cert_rows_v2(dv.did) c
  ), done as materialized (
    select g.did, g.pool from (select distinct did, pool from ranked) g where coalesce((gt_private.cert_group_state_v2(g.did, g.pool)->>'complete')::boolean, false)
  )
  select distinct on (dv.did, a.go_id) 'web:' || dv.tid, dv.did, a.go_id, dv.title, dv.d, dv.name, gt_private.history_division_strength_v1(dv.name),
         case when done.did is not null then ranked.pos end, ranked.players, ranked.score, ranked.wins
  from dv join public.gt_registrations r on r.division_id = dv.did and r.registration_status in ('confirmed', 'withdrawn')
  join public.gt_athletes a on a.id = r.athlete_id and a.go_id is not null
  left join ranked on ranked.did = dv.did and ranked.athlete_id = a.id
  left join done on done.did = ranked.did and done.pool is not distinct from ranked.pool
  where exists (select 1 from public.gt_matches m where m.division_id = dv.did and m.state = 'verified' and a.id in (m.black_athlete_id, m.white_athlete_id))
  order by dv.did, a.go_id, ranked.pos;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function gt_private.refresh_web_results_v1() from public, anon, authenticated;

select gt_private.patch_function_v1('gt_private.history_level_timeline_v1(text)', array[
 ['plc as (select jsonb_array_elements(gt_private.history_person_placings_v1(p_go_id)) p),', 'plc as (select jsonb_array_elements(gt_private.history_person_placings_v1(p_go_id)) p
   union all
   select jsonb_build_object(''event_id'', w.event_id, ''division'', w.division, ''place'', w.place, ''players'', w.players, ''points'', w.points, ''wins'', w.wins)
   from gt_private.web_results_v1 w where w.go_id = p_go_id and w.place is not null),'],
 ['   group by m.event_id, e.title, e.event_year, e.event_date, e.date_status
 ),', '   group by m.event_id, e.title, e.event_year, e.event_date, e.date_status
   union all
   select w.event_id, w.title, extract(year from w.event_date)::int, w.event_date, ''verified'', w.event_date, array_agg(distinct w.division order by w.division), max(w.strength)
   from gt_private.web_results_v1 w where w.go_id = p_go_id group by w.event_id, w.title, w.event_date
 ),']]);
-- an event without a placing gives JSON null, which is not an empty list
select gt_private.patch_function_v1('gt_private.elo_current_level_v1(text)', array[['coalesce(it->''placings'', ''[]''::jsonb)', 'case when jsonb_typeof(it->''placings'') = ''array'' then it->''placings'' else ''[]''::jsonb end']]);

-- the ranking is built once and kept; the page reads the stored copy (same output as before)
create table if not exists gt_private.rating_ranking_cache_v1 (one boolean primary key default true check (one), publication bigint, people int, payload jsonb not null, built_at timestamptz not null);
alter table gt_private.rating_ranking_cache_v1 enable row level security;
revoke all on gt_private.rating_ranking_cache_v1 from public, anon, authenticated;
do $do$
declare d text := pg_get_functiondef('public.gt_public_elo_ranking_v1()'::regprocedure);
begin
  if position('rating_ranking_cache_v1' in d) > 0 then return; end if;
  execute replace(d, 'FUNCTION public.gt_public_elo_ranking_v1()', 'FUNCTION gt_private.rating_ranking_build_v1()');
end $do$;
revoke all on function gt_private.rating_ranking_build_v1() from public, anon, authenticated;
create or replace function public.gt_public_elo_ranking_v1() returns jsonb
language plpgsql stable security definer set search_path to 'pg_catalog' as $$
declare v jsonb;
begin
  -- a new publication or a different number of people makes the stored copy unusable at once
  select c.payload into v from gt_private.rating_ranking_cache_v1 c
  where c.publication is not distinct from (select max(id) from gt_elo_internal.publication_history)
    and c.people = (select count(*) from public.gt_elo_published_profiles_v1) and c.built_at > now() - interval '3 hours';
  return coalesce(v, gt_private.rating_ranking_build_v1());
end $$;
create or replace function gt_private.rating_refresh_v1() returns void
language plpgsql security definer set search_path to 'pg_catalog' as $$
begin
  perform gt_private.refresh_web_results_v1();
  insert into gt_private.rating_ranking_cache_v1 (one, publication, people, payload, built_at)
  values (true, (select max(id) from gt_elo_internal.publication_history), (select count(*) from public.gt_elo_published_profiles_v1), gt_private.rating_ranking_build_v1(), now())
  on conflict (one) do update set publication = excluded.publication, people = excluded.people, payload = excluded.payload, built_at = excluded.built_at;
end $$;
revoke all on function gt_private.rating_refresh_v1() from public, anon, authenticated;
select gt_private.rating_refresh_v1();
select cron.schedule('gt-rating-refresh', '7,27,47 * * * *', 'select gt_private.rating_refresh_v1()');
