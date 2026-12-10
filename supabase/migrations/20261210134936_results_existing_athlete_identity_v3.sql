-- An existing public athlete owns a GO ID even before a historical registry row or first login.
create or replace function public.gt_athlete_history_go_id_v1(p_athlete uuid)
returns text language sql stable security definer set search_path='pg_catalog' as $fn$
 select coalesce(
  (select hp.go_id from gt_private.history_athlete_person_v1() l join public.gt_history_people hp on hp.id=l.person_id
   where l.athlete_id=p_athlete and hp.go_id is not null limit 1),
  (select a.go_id from public.gt_athletes a where a.id=p_athlete
   and exists(select 1 from public.gt_athlete_public_v1(p_athlete)))
 )
$fn$;
revoke all on function public.gt_athlete_history_go_id_v1(uuid) from public;
grant execute on function public.gt_athlete_history_go_id_v1(uuid) to anon,authenticated;
