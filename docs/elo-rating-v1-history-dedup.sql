-- Read-only eligibility triage, not approved matches or official ratings.
-- Division labels are an intentionally narrow allowlist; no fuzzy rank matching.
with candidates as (
select m.id,m.event_id,e.event_date,m.division,m.round_label,m.board_label,e.date_status,m.player_a,m.player_b,m.winner,
a.go_id a_go,b.go_id b_go, w.go_id w_go,
case when lower(trim(m.division)) in ('9x9','9×9','open friendship 9×9','เฟรนชิพ 9×9') then 10
when lower(trim(m.division)) in ('13x13','13×13','open friendship 13×13','เฟรนชิพ 13×13') then 20
when lower(trim(m.division)) in ('9-12 kyu','9–12 kyu','9–12 คิว') then 70
when lower(trim(m.division)) in ('7-8 kyu','7–8 kyu','7–8 คิว') then 280
when lower(trim(m.division)) in ('5-6 kyu','5–6 kyu','5–6 คิว') then 450
when lower(trim(m.division)) in ('3-4 kyu','3–4 kyu','3–4 คิว') then 650
when lower(trim(m.division)) in ('1-2 kyu','1–2 kyu','1–2 คิว') then 850 end seed
from public.gt_history_matches m join public.gt_history_events e on e.id=m.event_id
left join public.gt_history_people a on a.id=m.player_a left join public.gt_history_people b on b.id=m.player_b left join public.gt_history_people w on w.id=m.winner
where m.kind='played' and m.counts_for_stats and m.result='decisive'
), classified as (
select *,case when seed is null then 'unsupported_division' when event_date is null then 'missing_date' when nullif(trim(a_go),'') is null or nullif(trim(b_go),'') is null then 'missing_identity' when a_go=b_go or w_go is null or w_go not in(a_go,b_go) then 'invalid_pair_or_winner' else 'candidate' end reason from candidates
)
, checked as (
select *,count(*) over(partition by event_id,seed,trim(round_label),least(a_go,b_go),greatest(a_go,b_go)) pair_count from classified where reason='candidate'
), same_day as (
select event_date,go_id,count(distinct event_id) events from (select event_date,event_id,a_go go_id from checked union all select event_date,event_id,b_go from checked) x group by 1,2 having count(distinct event_id)>1
), flags as (
select c.*,case when date_status is distinct from 'verified' then 'unverified_date' when nullif(trim(round_label),'') is null then 'missing_round' when pair_count>1 then 'duplicate_pair_round' when exists(select 1 from same_day s where s.event_date=c.event_date and s.go_id in(c.a_go,c.b_go)) then 'same_day_multiple_events' else 'eligible' end flag from checked c
)
select flag,count(*) games,count(distinct event_id) events from flags group by flag order by flag;