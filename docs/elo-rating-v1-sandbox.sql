-- SHADOW ONLY. No writes, no published ratings. Each event is independent.
-- Provisional seed = strongest of confirmed division lower bounds (9x9=15K, 13x13=14K).
-- Not historical or official rank. Exclude forfeits, byes, unverified and duplicate pairs in round.
-- Frozen pre-event seeds; floor applied once after all games. V4 GAT-derived formula.
with seeds as (
select r.tournament_id,r.athlete_id, count(*) as registrations,
max(case d.name when '1–2 คิว' then 850 when '3–4 คิว' then 650 when '5–6 คิว' then 450 when '7–8 คิว' then 280 when '9–12 คิว' then 70 when 'เฟรนชิพ 13×13' then 20 when 'เฟรนชิพ 9×9' then 10 end)::numeric as seed
from public.gt_registrations r join public.gt_divisions d on d.id=r.division_id and d.tournament_id=r.tournament_id
where r.registration_status='confirmed'
group by r.tournament_id,r.athlete_id
), candidates as (
select m.*, case when d.friendship_board_size in (9,13) then 0.25::numeric when d.name in ('1–2 คิว','3–4 คิว','5–6 คิว','7–8 คิว','9–12 คิว') then 1::numeric end as multiplier,
b.seed as black_seed,w.seed as white_seed,
count(*) over(partition by m.tournament_id,m.division_id,m.round_number,least(m.black_athlete_id,m.white_athlete_id),greatest(m.black_athlete_id,m.white_athlete_id)) as duplicate_count
from public.gt_matches m join public.gt_divisions d on d.id=m.division_id and d.tournament_id=m.tournament_id
join seeds b on b.tournament_id=m.tournament_id and b.athlete_id=m.black_athlete_id
join seeds w on w.tournament_id=m.tournament_id and w.athlete_id=m.white_athlete_id
where m.state='verified' and m.verified_at is not null and m.result_code in ('black_win','white_win') and m.black_athlete_id<>m.white_athlete_id
and m.winner_athlete_id=case m.result_code when 'black_win' then m.black_athlete_id else m.white_athlete_id end
and exists(select 1 from public.gt_registrations r where r.tournament_id=m.tournament_id and r.division_id=m.division_id and r.registration_status='confirmed' and r.athlete_id=m.black_athlete_id)
and exists(select 1 from public.gt_registrations r where r.tournament_id=m.tournament_id and r.division_id=m.division_id and r.registration_status='confirmed' and r.athlete_id=m.white_athlete_id)
), games as (
select *, (10+sign(case when winner_athlete_id=black_athlete_id then white_seed-black_seed else black_seed-white_seed end)*least(9,floor(abs(black_seed-white_seed)/50)))*multiplier as points
from candidates where duplicate_count=1 and multiplier is not null and black_seed is not null and white_seed is not null
), deltas as (
select tournament_id,black_athlete_id as athlete_id,black_seed as seed,case when winner_athlete_id=black_athlete_id then points else -points end as delta from games
union all select tournament_id,white_athlete_id,white_seed,case when winner_athlete_id=white_athlete_id then points else -points end from games
), totals as (
select tournament_id,athlete_id,seed,count(*) as games,sum(delta) as delta,greatest(case when seed>=10 then 10 else 0 end,seed+sum(delta)) as simulated_rating from deltas group by tournament_id,athlete_id,seed
)
select count(*) as athlete_event_rows,sum(games) as game_sides,sum(delta) as raw_net_delta, sum(simulated_rating-seed-delta) as floor_injection,min(simulated_rating) as min_score,max(simulated_rating) as max_score,count(*) filter(where simulated_rating<>seed+delta) as floor_adjustments from totals;