-- read-only lookup: which history GO ID belongs to a web athlete (so every profile link can open the history profile)
-- applied to production 30 พ.ย. 2569
create or replace function public.gt_athlete_history_go_id_v1(p_athlete uuid)
 returns text language sql stable security definer set search_path to 'public','gt_private','pg_temp' as $function$
  select coalesce(
    (select hp.go_id from gt_private.history_athlete_person_v1() x join gt_history_people hp on hp.id = x.person_id
      where x.athlete_id = p_athlete and hp.go_id is not null limit 1),
    (select a.go_id from gt_athletes a where a.id = p_athlete
      and exists (select 1 from gt_private.history_identity_registry_v1 r where r.go_id = a.go_id)))
$function$;
revoke all on function public.gt_athlete_history_go_id_v1(uuid) from public;
grant execute on function public.gt_athlete_history_go_id_v1(uuid) to anon, authenticated;
