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
end $function$
;
REVOKE ALL ON FUNCTION gt_private.refresh_history_standings_division_v1(text,text) FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION public.gt_admin_name_review_decide_v1(p_id uuid, p_go_id text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare r gt_private.photo_name_review_v1; v_go text; v_title text;
begin
  if not public.gt_is_platform_admin_v1() then raise exception 'NOT_ALLOWED' using errcode = '42501'; end if;
  select * into r from gt_private.photo_name_review_v1 where id = p_id and status = 'open' for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if p_go_id is not null then
    if not exists (select 1 from gt_private.photo_known_people_v1() k where k.go_id = p_go_id) then raise exception 'UNKNOWN_GO_ID'; end if;
    v_go := p_go_id;
  else
    v_go := gt_private.photo_new_person_v1(r.source_name);
  end if;
  update public.gt_history_matches set
    player_a = case when player_a = r.placeholder_id then v_go else player_a end,
    player_b = case when player_b = r.placeholder_id then v_go else player_b end,
    winner = case when winner = r.placeholder_id then v_go else winner end
  where event_id = r.event_id and r.placeholder_id in (player_a, player_b, winner);
  update gt_private.history_player_observations_v1
  set person_id = v_go
  where person_id = r.placeholder_id and event_id = r.event_id;
  update gt_private.photo_name_review_v1 set status = case when p_go_id is null then 'created' else 'linked' end,
    decided_go_id = v_go, decided_by = auth.uid(), decided_at = now() where id = p_id;
  perform gt_private.refresh_history_standings_division_v1(r.event_id, r.division);
  select title into v_title from public.gt_history_events where id = r.event_id;
  perform gt_private.notify_v1('{}', array[v_go], 'division_imported', 'ผลการแข่งขันเข้าสถิติแล้ว',
    coalesce(v_title,'') || ' • รุ่น ' || r.division || ' • ดูวอลล์ลิสต์และสถิติได้แล้ว',
    '/results/history/' || r.event_id || '?division=' || replace(r.division, ' ', '%20'), null);
  return jsonb_build_object('ok', true, 'go_id', v_go);
end $function$
;
