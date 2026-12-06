-- Resolve only registered GO IDs or an existing approved history identity mapping.
-- No direct access to athlete/account tables is granted to the public roles.
create or replace function gt_private.public_live_history_v1(p_go_ids text[])
returns jsonb language sql stable security definer set search_path = pg_catalog as $$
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
$$;
revoke all on function gt_private.public_live_history_v1(text[]) from public;
grant execute on function gt_private.public_live_history_v1(text[]) to anon,authenticated;

create or replace function public.gt_public_live_history_v1(p_go_ids text[])
returns jsonb language sql stable security invoker set search_path = pg_catalog as $$
 select gt_private.public_live_history_v1(p_go_ids)
$$;
revoke all on function public.gt_public_live_history_v1(text[]) from public;
grant execute on function public.gt_public_live_history_v1(text[]) to anon,authenticated;
