-- 26 Dec 2026: the association posted TGS SUPER FINAL again in its own sheet (tabs 201269–251269) after the games had been
-- entered from the TGS site, so the nightly sync counted 164 games twice.
-- 1) keep a full copy of every row, 2) take the second copy out, 3) stop the sync from adding an event we already have.
-- The snapshots in history_source_snapshots_v1 stay: they make the sync treat those tabs as already read.
create table if not exists gt_private.history_duplicate_events_v1 (
  event_id text primary key, same_as text[] not null, reason text not null,
  event_row jsonb not null, matches jsonb not null, evidence jsonb not null, observations jsonb not null, standings jsonb not null,
  removed_at timestamptz not null default now(), restored_at timestamptz);
alter table gt_private.history_duplicate_events_v1 enable row level security;
revoke all on gt_private.history_duplicate_events_v1 from public, anon, authenticated;

create or replace function gt_private.history_event_dedupe_v1(p_event text, p_same_as text[], p_reason text) returns int
language plpgsql security definer set search_path to 'pg_catalog' as $$
declare n int; miss int;
begin
  select count(*) into n from public.gt_history_matches where event_id = p_event;
  if n = 0 or p_event = any(p_same_as) then raise exception 'NOTHING_TO_REMOVE'; end if;
  -- every game must exist, one for one, in the events that stay
  select count(*) into miss from (
    select least(player_a, player_b), greatest(player_a, player_b), winner, kind, count(*) c from public.gt_history_matches where event_id = p_event group by 1,2,3,4) d(x, y, w, k, c)
  where d.c > (select count(*) from public.gt_history_matches m where m.event_id = any(p_same_as)
    and least(m.player_a, m.player_b) = d.x and greatest(m.player_a, m.player_b) = d.y and m.winner is not distinct from d.w and m.kind = d.k);
  if miss > 0 then raise exception 'NOT_A_DUPLICATE: % games differ', miss; end if;
  insert into gt_private.history_duplicate_events_v1(event_id, same_as, reason, event_row, matches, evidence, observations, standings)
  select p_event, p_same_as, p_reason, to_jsonb(e),
    (select jsonb_agg(to_jsonb(m)) from public.gt_history_matches m where m.event_id = p_event),
    coalesce((select jsonb_agg(to_jsonb(v)) from gt_private.history_match_evidence_v1 v join public.gt_history_matches m on m.id = v.match_id where m.event_id = p_event), '[]'),
    coalesce((select jsonb_agg(to_jsonb(o)) from gt_private.history_player_observations_v1 o where o.event_id = p_event), '[]'),
    coalesce((select jsonb_agg(to_jsonb(s)) from gt_private.history_standings_v1 s where s.event_id = p_event), '[]')
  from public.gt_history_events e where e.id = p_event
  on conflict (event_id) do update set same_as = excluded.same_as, reason = excluded.reason, event_row = excluded.event_row, matches = excluded.matches,
    evidence = excluded.evidence, observations = excluded.observations, standings = excluded.standings, removed_at = now(), restored_at = null;
  delete from gt_private.history_match_evidence_v1 v using public.gt_history_matches m where m.id = v.match_id and m.event_id = p_event;
  delete from gt_private.history_player_observations_v1 where event_id = p_event;
  delete from gt_private.history_standings_v1 where event_id = p_event;
  delete from public.gt_history_matches where event_id = p_event;
  delete from public.gt_history_events where id = p_event;
  return n;
end $$;

create or replace function gt_private.history_event_restore_v1(p_event text) returns int
language plpgsql security definer set search_path to 'pg_catalog' as $$
declare d gt_private.history_duplicate_events_v1; n int;
begin
  select * into d from gt_private.history_duplicate_events_v1 where event_id = p_event and restored_at is null for update;
  if d.event_id is null then raise exception 'NOT_FOUND'; end if;
  insert into public.gt_history_events select * from jsonb_populate_record(null::public.gt_history_events, d.event_row);
  insert into public.gt_history_matches select * from jsonb_populate_recordset(null::public.gt_history_matches, d.matches);
  get diagnostics n = row_count;
  insert into gt_private.history_match_evidence_v1 select * from jsonb_populate_recordset(null::gt_private.history_match_evidence_v1, d.evidence);
  insert into gt_private.history_player_observations_v1 select * from jsonb_populate_recordset(null::gt_private.history_player_observations_v1, d.observations);
  insert into gt_private.history_standings_v1 select * from jsonb_populate_recordset(null::gt_private.history_standings_v1, d.standings);
  update gt_private.history_duplicate_events_v1 set restored_at = now() where event_id = p_event;
  return n;
end $$;

-- Which events of a sync payload are already in the history under another ID: 4+ games, 90% with the same two players and
-- the same winner, within 60 days. (Two real events never repeat 90% of their pairings and winners.)
create or replace function gt_private.sync_duplicate_events_v1(p jsonb) returns text[]
language sql stable security definer set search_path to 'pg_catalog' as $$
  with g as (
    select x->>'event_id' e, least(x->>'a', x->>'b') x, greatest(x->>'a', x->>'b') y, x->>'winner' w
    from jsonb_array_elements(coalesce(p#>'{history,games}', '[]'::jsonb)) x
    where x->>'kind' = 'played' and nullif(x->>'b', '') is not null and nullif(x->>'winner', '') is not null
  ), ev as (select x->>'id' id, (x->>'date')::date d from jsonb_array_elements(coalesce(p#>'{history,events}', '[]'::jsonb)) x)
  select coalesce(array_agg(e), '{}') from (
    select g.e from g join ev on ev.id = g.e
    group by g.e
    having count(*) >= 4 and count(*) filter (where exists (
      select 1 from public.gt_history_matches m join public.gt_history_events h on h.id = m.event_id
      where m.event_id <> g.e and m.kind = 'played' and m.winner = g.w and least(m.player_a, m.player_b) = g.x and greatest(m.player_a, m.player_b) = g.y
        and (ev.d is null or h.event_date::date between ev.d - 60 and ev.d + 60))) >= 0.9 * count(*)) q
$$;
revoke all on function gt_private.history_event_dedupe_v1(text, text[], text), gt_private.history_event_restore_v1(text), gt_private.sync_duplicate_events_v1(jsonb) from public, anon, authenticated;

-- Same sync function, two lines added.
do $do$
declare src text; a text; b text;
begin
  select pg_get_functiondef('public.gt_sync_association_v1(text,jsonb)'::regprocedure) into src;
  if src ~ 'sync_duplicate_events_v1' then return; end if;
  a := 'and not exists (select 1 from gt_private.history_source_snapshots_v1 s where s.source_key = e->>''id'');';
  b := '''new_event_ids'', to_jsonb(v_new_events),';
  if position(a in src) = 0 or position(b in src) = 0 then raise exception 'sync function changed'; end if;
  src := replace(src, a, 'and not exists (select 1 from gt_private.history_source_snapshots_v1 s where s.source_key = e->>''id'')
    and not e->>''id'' = any(gt_private.sync_duplicate_events_v1(p));');
  src := replace(src, b, b || ' ''duplicate_event_ids'', to_jsonb(gt_private.sync_duplicate_events_v1(p)),');
  execute src;
end $do$;

do $do$
declare t text[] := array['tgs:superfinal2026-1d','tgs:superfinal2026-2d','tgs:superfinal2026-3d','tgs:superfinal2026-4d','tgs:superfinal2026-5d+','tgs:superfinal2026-5d+-playoff']; e text;
begin
  foreach e in array array['association:201269','association:211269','association:221269','association:231269','association:241269','association:251269'] loop
    if exists (select 1 from public.gt_history_events where id = e) then
      perform gt_private.history_event_dedupe_v1(e, t, 'TGS SUPER FINAL 2026 ลงซ้ำในชีทสมาคม ผลตรงกับที่นำเข้าจากเว็บ TGS ทุกกระดาน');
    end if;
  end loop;
end $do$;
