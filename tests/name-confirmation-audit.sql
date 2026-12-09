do $audit$
begin
 if exists(select 1 from gt_private.photo_name_review_v1 r join public.gt_history_matches m on m.event_id=r.event_id and r.placeholder_id in(m.player_a,m.player_b,m.winner) where r.status in('linked','created')) then raise exception 'Confirmed matches still reference placeholders'; end if;
 if exists(select 1 from gt_private.photo_name_review_v1 r join gt_private.history_player_observations_v1 o on o.event_id=r.event_id and o.person_id=r.placeholder_id where r.status in('linked','created')) then raise exception 'Confirmed placing still references placeholder'; end if;
 if exists(select 1 from gt_private.photo_name_review_v1 r where r.status in('linked','created') and not exists(select 1 from gt_private.history_standings_v1 s where s.event_id=r.event_id and s.division=r.division and s.person_id=r.decided_go_id)) then raise exception 'Missing confirmed standing'; end if;
 if exists(
 select 1 from gt_private.history_source_snapshots_v1 s
 cross join lateral (select public.gt_history_walllist_v1(s.payload->>'event_id',s.payload->>'division') wall) w
 cross join lateral jsonb_array_elements(s.payload->'rows') original
 join lateral (select item from jsonb_array_elements(w.wall->'rows') item where item->>'full_name'=original->>'full_name') pub on true
 where exists(select 1 from gt_private.photo_name_review_v1 r where r.status='linked' and r.event_id=s.payload->>'event_id' and r.division=s.payload->>'division')
 and (pub.item->>'place' is distinct from original->>'place' or pub.item->>'points' is distinct from original->>'points' or pub.item->>'full_name' is distinct from original->>'full_name')
 ) then raise exception 'Public source placing, points or name changed'; end if;
end $audit$;