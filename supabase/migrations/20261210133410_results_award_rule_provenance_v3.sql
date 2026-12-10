-- Missing prize rules mean unverified award criteria, never an inferred zero awards.
create or replace function public.gt_results_context_v3(p_go_id text) returns jsonb
language sql stable security definer set search_path='pg_catalog' as $fn$
 with person as materialized (
  select a.id,a.go_id,a.full_name,a.avatar_url from public.gt_athletes a where a.go_id=p_go_id
    and p_go_id ~ '^GO[0-9-]{6,24}$'
 ), live as materialized (
  select m.id,m.tournament_id,m.division_id,m.round_number,m.pool_label,
   case when m.black_athlete_id=a.id then m.white_athlete_id else m.black_athlete_id end opponent_id
  from person a join public.gt_matches m on a.id in(m.black_athlete_id,m.white_athlete_id)
  join public.gt_tournaments t on t.id=m.tournament_id and t.published and not t.pairing_preview
  where m.state<>'void'
 ), eligible as materialized (
  select distinct d.id,d.name,d.tournament_id,d.award_scheme from person a join public.gt_registrations r on r.athlete_id=a.id
  join public.gt_divisions d on d.id=r.division_id
  join public.gt_tournaments t on t.id=d.tournament_id and t.published and not t.pairing_preview
  where r.registration_status in('confirmed','withdrawn')
 ), placements as materialized (
  select 'web:'||d.tournament_id event_id,d.name division,r.pool,r.pos place,
    (select count(*) from gt_private.cert_rows_v2(d.id) x where x.pool=r.pool) players,
    r.score points,r.wins,
    case when r.award->>'kind'='medal' then case r.award->>'medal' when 'gold' then 'เหรียญทอง' when 'silver' then 'เหรียญเงิน' when 'bronze' then 'เหรียญทองแดง' end
      else (select case when w.item='trophy' then 'ถ้วยรางวัล' when w.item='gold' then 'เหรียญทอง' when w.item='silver' then 'เหรียญเงิน' when w.item='bronze' then 'เหรียญทองแดง' when w.cash>0 then 'เงินรางวัล' else null end
        from public.gt_prize_rules_v1 w where w.place=r.pos and w.division_id=d.id and coalesce(w.pool,'') in(r.pool,'') order by (coalesce(w.pool,'')=r.pool) desc limit 1) end award,
    (coalesce(d.award_scheme,'ranking')='friendship_wins' or exists(select 1 from public.gt_prize_rules_v1 rules where rules.division_id=d.id)) award_confirmed
  from eligible d cross join lateral gt_private.cert_rows_v2(d.id) r join person a on a.id=r.athlete_id
  where coalesce((gt_private.cert_group_state_v2(d.id,r.pool)->>'complete')::boolean,false)
 )
 select jsonb_build_object(
  'athlete',(select jsonb_build_object('id',id,'go_id',go_id,'full_name',full_name,'photo',nullif(avatar_url,'')) from person),
  'event_aliases',coalesce((select jsonb_object_agg(source_key,target_key) from gt_private.result_aliases_v3 where kind='event'),'{}'::jsonb),
  'division_aliases',coalesce((select jsonb_object_agg(source_key,target_key) from gt_private.result_aliases_v3 where kind='division'),'{}'::jsonb),
  'game_aliases',coalesce((select jsonb_object_agg(source_key,target_key) from gt_private.result_aliases_v3 where kind='game'),'{}'::jsonb),
  'live_games',coalesce((select jsonb_agg(to_jsonb(l)||jsonb_build_object('opponent_go_id',o.go_id)) from live l left join public.gt_athletes o on o.id=l.opponent_id),'[]'::jsonb),
  'placings',coalesce((select jsonb_agg(to_jsonb(p)||jsonb_build_object('losses',null)) from placements p),'[]'::jsonb)
   ||coalesce((select jsonb_agg(jsonb_build_object('event_id',s.event_id,'division',s.division,'place',s.place,'points',s.points,'award',s.award,'award_confirmed',s.award_confirmed)) from gt_private.result_standings_v3 s join public.gt_history_people hp on hp.id=s.person_id where hp.go_id=p_go_id and s.place is not null),'[]'::jsonb),
  'game_meta',coalesce((select jsonb_object_agg(m.id,jsonb_build_object('pool_label',ev.payload->>'pool_label','division',coalesce(ev.payload->>'base_division',m.division),'source_division',m.division)) from public.gt_history_people hp join public.gt_history_matches m on hp.id in(m.player_a,m.player_b) join gt_private.history_match_evidence_v1 ev on ev.match_id=m.id where hp.go_id=p_go_id),'{}'::jsonb),
  'events',coalesce((select jsonb_agg(q) from (
    select e.id,e.title,e.event_date,e.event_year from public.gt_history_events e
     where exists(select 1 from gt_private.history_standings_v1 s where s.event_id=e.id and s.go_id=p_go_id)
       or exists(select 1 from public.gt_history_people hp join public.gt_history_matches m on hp.id in(m.player_a,m.player_b) where hp.go_id=p_go_id and m.event_id=e.id)
    union all select 'web:'||t.id,t.title,t.event_date,extract(year from t.event_date)::int from public.gt_tournaments t where t.id in(select tournament_id from eligible)
  )q),'[]'::jsonb)
 )
$fn$;
