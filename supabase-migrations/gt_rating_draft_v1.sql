-- RATING POINT (คิว): คำนวณฉบับร่างจากผลที่บันทึกแล้วทุกรุ่นที่บอกระดับคิว (ครูเล็ก 25 ธ.ค. 2569)
-- กติกาคะแนนเดิมทุกอย่าง (replay_build) · ไม่เผยแพร่เอง · รุ่นดั้งไม่คิดที่นี่ ใช้ GAT POINT ของสมาคม
-- ชนะเพราะคู่ไม่มา = ชนะ (คิดคะแนน) · บายไม่มีคู่แข่ง จึงนับเป็นชนะในสถิติ แต่ไม่มีคะแนนให้คิด

-- เกณฑ์คะแนนของรุ่น = ระดับสูงสุดของรุ่น เช่น รุ่น 5–6 คิว ใช้เกณฑ์ 5 คิว = 550 (ครูเล็ก 25 ธ.ค. 2569) · null = รุ่นไม่บอกระดับคิว
create or replace function gt_elo_internal.division_seed_v1(p text) returns int
language sql immutable set search_path to 'pg_catalog' as $$
  select case when s ~ '9 ?[x×] ?9' then 10 when s ~ '13 ?[x×] ?13' then 20
    when s ~ '(kyu|คิว)' and s !~ '(dan|ดั้ง)' then (array[0,10,20,40,70,100,140,200,280,360,450,550,650,750,850,950])[17 - least(16, m[1]::int)] end
  from (select lower(translate(p, '–—−', '---')) s) x left join lateral (select regexp_match(s, '(\d+)(?:\s*-\s*(\d+))?\s*(?:kyu|คิว)') m) y on true
$$;

create or replace function gt_private.rating_event_title_v1(p_event text) returns text
language sql stable security definer set search_path to 'pg_catalog' as $$
  select coalesce((select title from public.gt_history_events where id = p_event), (select title from public.gt_tournaments where 'web:' || id = p_event), p_event)
$$;
revoke all on function gt_private.rating_event_title_v1(text) from public, anon, authenticated;

create or replace view gt_elo_internal.rating_source_matches_v1 as
  select m.id match_id, m.event_id, e.event_date, m.division, coalesce(m.round_label, '-') round_label, gt_elo_internal.division_seed_v1(m.division) seed, a.go_id a_go, b.go_id b_go, w.go_id w_go
  from public.gt_history_matches m join public.gt_history_events e on e.id = m.event_id
  join public.gt_history_people a on a.id = m.player_a join public.gt_history_people b on b.id = m.player_b join public.gt_history_people w on w.id = m.winner
  where m.kind in ('played', 'walkover') and e.event_date is not null and a.go_id is not null and b.go_id is not null and a.go_id <> b.go_id and gt_elo_internal.division_seed_v1(m.division) is not null
  union all
  select 'web:' || m.id, 'web:' || t.id, t.event_date, d.name, m.round_number::text, gt_elo_internal.division_seed_v1(d.name), a.go_id, b.go_id, case when m.winner_athlete_id = a.id then a.go_id else b.go_id end
  from public.gt_matches m join public.gt_tournaments t on t.id = m.tournament_id join public.gt_divisions d on d.id = m.division_id
  join public.gt_athletes a on a.id = m.black_athlete_id join public.gt_athletes b on b.id = m.white_athlete_id
  where m.state = 'verified' and m.winner_athlete_id in (a.id, b.id) and t.published and not t.pairing_preview and t.event_date is not null and a.go_id is not null and b.go_id is not null
    and gt_elo_internal.division_seed_v1(d.name) is not null
    and not exists (select 1 from gt_private.result_aliases_v3 al where al.kind = 'event' and al.source_key = 'web:' || t.id);
revoke all on gt_elo_internal.rating_source_matches_v1 from public, anon, authenticated;

-- รุ่นคิวเดี่ยว (1, 3, 5, 7, 9–11 คิว) มีคะแนนตั้งต้นของตัวเองตามตารางเดิม
alter table gt_elo_internal.replay_matches drop constraint if exists replay_matches_seed_check;
alter table gt_elo_internal.replay_matches add constraint replay_matches_seed_check check (seed = any (array[0,10,20,40,70,100,140,200,280,360,450,550,650,750,850,950]));

-- กติกา v2: ลงรุ่นที่เกณฑ์สูงกว่าคะแนนตัวเอง = ปรับขึ้นมาที่เกณฑ์ของรุ่นนั้นก่อนคิดผลงานนั้น (ไม่มีการปรับลง)
-- lift_q = ส่วนที่ปรับขึ้น · เวอร์ชันเดิม (rules v1) คำนวณเหมือนเดิมทุกอย่าง
alter table gt_elo_internal.event_scores add column if not exists lift_q int not null default 0 check (lift_q >= 0);
alter table gt_elo_internal.event_scores drop constraint if exists event_scores_check2;
alter table gt_elo_internal.event_scores add constraint event_scores_check2
  check (after_q = greatest(case when before_q + lift_q >= 40 then 40 else 0 end, before_q + lift_q + delta_q));
select gt_private.patch_function_v1('gt_elo_internal.replay_build(uuid,text[],date,text,uuid,text)', array[
  ['seed int not null, fe text, fd date)', 'seed int not null, fe text, fd date, lift int not null default 0)'],
  ['    insert into event_scores(run_id, event_id, event_date, go_id, before_q, delta_q, floor_adjustment_q, after_q, wins, losses)',
   '    update _r set lift = 0 where lift <> 0;
    if src.rules_version like ''v2%'' then
      update _r set lift = greatest(0, 4 * x.top - _r.q) from (
        select p, max(s) top from (select a_go p, seed s from _m where event_id = ev.event_id
          union all select b_go, seed from _m where event_id = ev.event_id) y group by p) x where x.p = _r.go;
    end if;

    insert into event_scores(run_id, event_id, event_date, go_id, before_q, delta_q, floor_adjustment_q, after_q, wins, losses, lift_q)'],
  ['case when rw.q < rl.q then 1 else -1 end * least(9, abs(rw.q - rl.q) / 200)', 'case when rw.q + rw.lift < rl.q + rl.lift then 1 else -1 end * least(9, abs(rw.q + rw.lift - rl.q - rl.lift) / 200)'],
  ['greatest(case when r.q >= 40 then 40 else 0 end, r.q + agg.dq)', 'greatest(case when r.q + r.lift >= 40 then 40 else 0 end, r.q + r.lift + agg.dq)'],
  ['agg.w, agg.l
', 'agg.w, agg.l, r.lift
']]);
select gt_private.patch_function_v1('public.gt_admin_elo_athlete_v1(text,uuid)', array[
  ['e.before_q < o.before_q', 'e.before_q + e.lift_q < o.before_q + o.lift_q'], ['abs(e.before_q - o.before_q)', 'abs(e.before_q + e.lift_q - o.before_q - o.lift_q)']]);

select gt_private.patch_function_v1('public.gt_public_elo_games_v1(text)', array[
  ['''opponent_before_q'', o.before_q,', '''opponent_before_q'', o.before_q + o.lift_q,'],
  ['e.before_q < o.before_q', 'e.before_q + e.lift_q < o.before_q + o.lift_q'], ['abs(e.before_q - o.before_q)', 'abs(e.before_q + e.lift_q - o.before_q - o.lift_q)']]);

-- เครื่องคำนวณตัวเดียวกัน แต่อ่านจากผลที่บันทึกไว้ แทนเวอร์ชันเดิม
do $do$
declare d text := pg_get_functiondef('gt_elo_internal.replay_build(uuid,text[],date,text,uuid,text)'::regprocedure);
begin
  d := replace(d, 'FUNCTION gt_elo_internal.replay_build(', 'FUNCTION gt_elo_internal.rating_build_v1(');
  d := replace(d, 'from replay_matches m
    where m.run_id = p_source
      and (p_events', 'from rating_source_matches_v1 m
    where (p_events');
  d := replace(d, 'where r.run_id = p_source;', 'where r.run_id = p_source;
  src.rules_version := ''v2-division-top-seed-lift'';');
  if position('rating_source_matches_v1' in d) = 0 or position('rating_build_v1' in d) = 0 or position('v2-division-top' in d) = 0 then raise exception 'ENGINE_CHANGED'; end if;
  execute d;
end $do$;
revoke all on function gt_elo_internal.rating_build_v1(uuid, text[], date, text, uuid, text) from public, anon, authenticated;

select gt_private.patch_function_v1('public.gt_admin_elo_overview_v1()', array[['coalesce(e.title, m.event_id)', 'gt_private.rating_event_title_v1(m.event_id)']]);
select gt_private.patch_function_v1('public.gt_admin_elo_athlete_v1(text,uuid)', array[['coalesce(h.title, e.event_id)', 'gt_private.rating_event_title_v1(e.event_id)']]);
select gt_private.patch_function_v1('public.gt_admin_elo_publish_v1(uuid,bigint,text,text)', array[['coalesce(e.title,s.event_id)', 'gt_private.rating_event_title_v1(s.event_id)']]);
select gt_private.patch_function_v1('gt_private.identity_merge_elo_both_v1(text,text)', array[['coalesce(e.title,s.event_id)', 'gt_private.rating_event_title_v1(s.event_id)']]);

-- ฉบับร่างใหม่ (ครูเทียบและกดเผยแพร่เองที่ /organizer/elo)
select * from gt_elo_internal.rating_build_v1((select run_id from gt_elo_internal.draft_selection where singleton), null, null,
  'เพิ่มผลรุ่นคิวที่ยังไม่ได้คิด The Best of Rank และ ZEER GO KYU WAR · รอครูตรวจและกดเผยแพร่', null, 'ระบบ (ครูเล็กสั่งในแชท)');
