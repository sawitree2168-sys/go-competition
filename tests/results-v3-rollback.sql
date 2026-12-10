-- Run only before any V3 result imports or identity decisions. Never delete approved results to roll back UI.
begin;
do $$begin
 if exists(select 1 from gt_private.result_imports_v3) or exists(select 1 from gt_private.result_identity_reviews_v3) then
  raise exception 'V3_DATA_EXISTS: retain schema and roll back application only; restore requires a reviewed data plan';
 end if;
end$$;
CREATE OR REPLACE FUNCTION gt_private.history_athlete_person_v1()
 RETURNS TABLE(athlete_id uuid, person_id text, basis text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'gt_private', 'pg_temp'
AS $function$
  with hp as (select id, go_id, lower(regexp_replace(btrim(full_name), '\s+', ' ', 'g')) nn from gt_history_people),
  hpn as (select nn, min(id) pid, count(*) c from hp group by nn),
  ga as (select id, go_id, lower(regexp_replace(btrim(full_name), '\s+', ' ', 'g')) nn from gt_athletes),
  gan as (select nn, count(*) c from ga group by nn),
  xw as (
    select ga.id, hp.id pid, 1 pri, 'go_id'::text basis from ga join hp on hp.go_id = ga.go_id
    union all
    select ga.id, hpn.pid, 2, 'unique_full_name'
    from ga join hpn on hpn.nn = ga.nn and hpn.c = 1 join gan on gan.nn = ga.nn and gan.c = 1
  ),
  best as (select distinct on (id) id, pid, basis from xw order by id, pri)
  -- one history person never feeds two site athletes
  select b.id, b.pid, b.basis from best b
  where (select count(*) from best b2 where b2.pid = b.pid) = 1
$function$;

CREATE OR REPLACE FUNCTION gt_private.public_live_history_v1(p_go_ids text[])
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
 with requested as materialized (
   select distinct id from unnest(p_go_ids) id
   where id ~ '^GO[0-9-]{6,24}$' and cardinality(p_go_ids) <= 100
 ), eligible as materialized (
   select a.id, a.go_id, a.full_name, a.avatar_url
   from public.gt_athletes a
   where exists (
     select 1 from public.gt_registrations r join public.gt_tournaments t on t.id=r.tournament_id
     where r.athlete_id=a.id and r.registration_status in ('confirmed','withdrawn')
       and t.published and not t.pairing_preview
   )
 ), candidates as (
   select q.id go_id,a.id athlete_id,a.full_name,a.avatar_url,1 priority
   from requested q join eligible a on a.go_id=q.id
   union all
   select q.id,a.id,a.full_name,a.avatar_url,2
   from requested q join public.gt_history_people hp on hp.go_id=q.id
   join gt_private.history_athlete_person_v1() x on x.person_id=hp.id
   join eligible a on a.id=x.athlete_id
 ), best_priority as (
   select go_id,min(priority) priority from candidates group by go_id
 ), unique_identity as (
   select c.go_id,min(c.athlete_id::text)::uuid athlete_id
   from candidates c join best_priority b using(go_id,priority)
   group by c.go_id having count(distinct c.athlete_id)=1
 )
 select coalesce(jsonb_object_agg(u.go_id,jsonb_build_object(
   'athlete_id',a.id,'full_name',a.full_name,'photo',nullif(btrim(a.avatar_url),''),
   'rows',coalesce((select jsonb_agg(to_jsonb(g)) from public.gt_athlete_games_v1(a.id) g),'[]'::jsonb),
   'history',public.gt_history_profile_v1(u.go_id,2026)
 )), '{}'::jsonb)
 from unique_identity u join eligible a on a.id=u.athlete_id
$function$;
-- Restore the pre-change helper permissions (owner-only in the captured baseline).
CREATE OR REPLACE FUNCTION public.gt_athlete_history_go_id_v1(p_athlete uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'gt_private', 'pg_temp'
AS $function$
  select coalesce(
    (select hp.go_id from gt_private.history_athlete_person_v1() x join gt_history_people hp on hp.id = x.person_id
      where x.athlete_id = p_athlete and hp.go_id is not null limit 1),
    (select a.go_id from gt_athletes a where a.id = p_athlete
      and exists (select 1 from gt_private.history_identity_registry_v1 r where r.go_id = a.go_id)))
$function$;
CREATE OR REPLACE FUNCTION gt_private.refresh_history_standings_division_v1(p_event_id text, p_division text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare n int;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_event_id || chr(31) || p_division, 0));
  delete from gt_private.history_standings_v1 where event_id = p_event_id and division = p_division;
  insert into gt_private.history_standings_v1(event_id, division, person_id, go_id, place, players, points, wins, losses, sos, sosos)
  select d.event_id, d.division, p.id, r->>'go_id', (r->>'place')::int, jsonb_array_length(w->'rows'),
         (r->>'points')::numeric, (r->>'wins')::int, (r->>'losses')::int, (r->>'sos')::numeric, (r->>'sosos')::numeric
  from (select distinct event_id, division from public.gt_history_matches where event_id = p_event_id and division = p_division) d
  cross join lateral (select gt_private.history_walllist_v1(d.event_id, d.division) w) x
  cross join lateral jsonb_array_elements(x.w->'rows') with ordinality r(r, ord)
  join lateral (
    select pp.id from public.gt_history_people pp
    where (r->>'go_id' is not null and pp.go_id = r->>'go_id')
       or (r->>'go_id' is null and pp.full_name = r->>'full_name'
           and exists (select 1 from public.gt_history_matches mm where mm.event_id = d.event_id and mm.division = d.division and pp.id in (mm.player_a, mm.player_b)))
    limit 1) p on true
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $function$;
revoke all on function gt_private.history_athlete_person_v1() from public,anon,authenticated;
drop function public.gt_photo_review_v3(uuid,jsonb,text,text,timestamptz);
drop function public.gt_results_link_person_v3(text,text,text,text);
drop function public.gt_results_wall_identities_v3(text,text);
drop function public.gt_results_audit_v3();
drop function public.gt_results_people_search_v3(text);
drop function public.gt_results_catalog_v3();
drop function public.gt_results_contexts_v3(text[]);
drop function public.gt_results_context_v3(text);
drop function public.gt_results_wall_v3(text,text);
drop table gt_private.result_standings_v3;
drop table gt_private.result_identity_reviews_v3;
drop table gt_private.result_imports_v3;
drop table gt_private.result_aliases_v3;
drop table gt_private.result_legacy_athlete_links_v3;
commit;
