-- ELO Rating Admin Control Center (ขั้นตอนที่ 8) — 17 Dec 2026
-- • อ่าน/คำนวณ/เปรียบเทียบ/ย้อนคืน คะแนนฉบับร่างใน gt_elo_internal เฉพาะผู้ดูแลระบบ (gt_is_platform_admin_v1)
-- • ไม่ลบ ไม่แก้ข้อมูลเดิม: เพิ่มคอลัมน์ที่เว้นว่างได้ + ฟังก์ชันใหม่เท่านั้น
-- • ไม่เปิดสิทธิ์ schema gt_elo_internal ให้ anon/authenticated (คะแนนร่างไม่ขึ้นหน้าสาธารณะ)
-- • ไม่แตะระดับนักกีฬา (gt_athletes.current_rank / self_kyu) และไม่แตะการสมัคร/ล็อกรุ่น 10 วัน
-- • สูตรคำนวณ v1-pilot-frozen-event-seed-range-min ตรวจแล้วว่าได้ผลเท่าฉบับร่างเดิมทุกแถว (384/384)

-- 1) ข้อมูลประกอบ (เพิ่มเท่านั้น)
alter table gt_elo_internal.replay_runs add column if not exists source_run_id uuid references gt_elo_internal.replay_runs(run_id);
alter table gt_elo_internal.replay_runs add column if not exists params jsonb;
alter table gt_elo_internal.replay_runs add column if not exists created_by uuid;
alter table gt_elo_internal.replay_runs add column if not exists created_by_label text;
alter table gt_elo_internal.selection_history add column if not exists actor_user uuid;
alter table gt_elo_internal.selection_history add column if not exists actor_label text;

-- 2) คำนวณใหม่จากกระดานของเวอร์ชันต้นทาง → เวอร์ชันร่างใหม่ (ไม่ถูกเลือกใช้อัตโนมัติ)
create or replace function gt_elo_internal.replay_build(p_source uuid, p_events text[], p_until date, p_note text, p_actor uuid, p_actor_label text)
returns table(run_id uuid, created boolean)
language plpgsql
set search_path to 'pg_catalog', 'gt_elo_internal'
as $$
declare
  src replay_runs%rowtype;
  fp text;
  new_id uuid;
  ev record;
  n int;
begin
  perform pg_advisory_xact_lock(723641, 8);
  select * into strict src from replay_runs r where r.run_id = p_source;

  create temp table _m on commit drop as
    select m.match_id, m.event_id, m.event_date, m.division, m.round_label, m.seed, m.a_go, m.b_go, m.w_go
    from replay_matches m
    where m.run_id = p_source
      and (p_events is null or m.event_id = any(p_events))
      and (p_until is null or m.event_date <= p_until);
  select count(*) into n from _m;
  if n = 0 then raise exception 'NO_MATCHES'; end if;

  select encode(sha256(convert_to('admin-replay-v1|' || src.rules_version || '|' ||
           string_agg(match_id || ',' || event_id || ',' || event_date || ',' || seed || ',' || a_go || ',' || b_go || ',' || w_go, ';' order by match_id), 'UTF8')), 'hex')
    into fp from _m;

  select r.run_id into new_id from replay_runs r where r.fingerprint = fp;
  if new_id is not null then
    drop table _m;
    run_id := new_id; created := false; return next; return;
  end if;

  insert into replay_runs(fingerprint, rules_version, status, match_count, event_count, athlete_count, notes, source_run_id, params, created_by, created_by_label)
  values (fp, src.rules_version, 'draft', n, (select count(distinct event_id) from _m), 1,
          coalesce(nullif(trim(p_note), ''), 'คำนวณย้อนหลังจากเวอร์ชันเดิม'), p_source,
          jsonb_build_object('events', to_jsonb(p_events), 'until', p_until), p_actor, p_actor_label)
  returning replay_runs.run_id into new_id;

  insert into replay_matches(run_id, match_id, event_id, event_date, division, round_label, seed, a_go, b_go, w_go)
    select new_id, match_id, event_id, event_date, division, round_label, seed, a_go, b_go, w_go from _m;

  create temp table _r(go text primary key, q int not null, seed int not null, fe text, fd date) on commit drop;

  for ev in select m.event_id, m.event_date from _m m group by 1, 2 order by 2, 1 loop
    -- ผู้เล่นใหม่: เริ่มจากระดับอ่อนสุดของรุ่นที่สูงสุดในรายการแรก (หน่วย q = คะแนน × 4)
    insert into _r(go, q, seed, fe, fd)
      select p, 4 * max(s), 4 * max(s), ev.event_id, ev.event_date from (
        select a_go p, seed s from _m where event_id = ev.event_id
        union all select b_go, seed from _m where event_id = ev.event_id) x
      where not exists (select 1 from _r where _r.go = x.p)
      group by p;

    -- คะแนนตรึงตอนเริ่มรายการ · ×0.25 สำหรับรุ่นต่ำกว่า 12 คิว · ส่วนต่าง 50 คะแนน = 1 ขั้น (สูงสุด 9)
    insert into event_scores(run_id, event_id, event_date, go_id, before_q, delta_q, floor_adjustment_q, after_q, wins, losses)
    with g as (
      select m.w_go w, case when m.w_go = m.a_go then m.b_go else m.a_go end l,
             case when m.seed < 70 then 1 else 4 end k
      from _m m where m.event_id = ev.event_id),
    d as (
      select g.w, g.l, g.k * (10 + case when rw.q < rl.q then 1 else -1 end * least(9, abs(rw.q - rl.q) / 200)) pts
      from g join _r rw on rw.go = g.w join _r rl on rl.go = g.l),
    per as (select w go, pts dq, 1 win, 0 loss from d union all select l, -pts, 0, 1 from d),
    agg as (select per.go, sum(dq)::int dq, sum(win)::int w, sum(loss)::int l from per group by per.go)
    select new_id, ev.event_id, ev.event_date, agg.go, r.q, agg.dq,
           greatest(case when r.q >= 40 then 40 else 0 end, r.q + agg.dq) - (r.q + agg.dq),
           greatest(case when r.q >= 40 then 40 else 0 end, r.q + agg.dq), agg.w, agg.l
    from agg join _r r on r.go = agg.go;

    update _r set q = e.after_q from event_scores e
      where e.run_id = new_id and e.event_id = ev.event_id and e.go_id = _r.go;
  end loop;

  insert into athlete_scores(run_id, go_id, seed_q, first_event_id, first_event_date, score_q)
    select new_id, go, seed, fe, fd, q from _r;
  update replay_runs set athlete_count = (select count(*) from _r) where replay_runs.run_id = new_id;

  drop table _m; drop table _r;
  run_id := new_id; created := true; return next;
end $$;
revoke all on function gt_elo_internal.replay_build(uuid, text[], date, text, uuid, text) from public;

-- 3) ฟังก์ชันสำหรับหน้าเว็บ (ผู้ดูแลระบบเท่านั้น)
create or replace function gt_private.elo_admin_guard_v1() returns void
language plpgsql stable security definer set search_path to 'pg_catalog', 'public' as $$
begin
  if auth.uid() is null or not public.gt_is_platform_admin_v1() then
    raise exception 'NOT_ADMIN' using errcode = '42501';
  end if;
end $$;
revoke all on function gt_private.elo_admin_guard_v1() from public, anon;

create or replace function gt_private.elo_name_v1(p_go text) returns text
language sql stable security definer set search_path to 'pg_catalog', 'public' as $$
  select coalesce(
    (select a.full_name from public.gt_athletes a where a.go_id = p_go limit 1),
    (select r.full_name from gt_private.history_identity_registry_v1 r where r.go_id = p_go limit 1),
    (select h.full_name from public.gt_history_people h where h.go_id = p_go limit 1),
    p_go);
$$;
revoke all on function gt_private.elo_name_v1(text) from public, anon, authenticated;

create or replace function gt_private.elo_actor_label_v1() returns text
language sql stable set search_path to 'pg_catalog' as $$
  select case when coalesce(auth.jwt() ->> 'email', '') <> '' and auth.jwt() ->> 'email' !~* '\.go-tournament\.invalid$'
              then auth.jwt() ->> 'email'
              else coalesce(nullif(auth.jwt() -> 'user_metadata' ->> 'display_name', ''), nullif(auth.jwt() -> 'user_metadata' ->> 'full_name', ''), 'ผู้ดูแลระบบ') end;
$$;
revoke all on function gt_private.elo_actor_label_v1() from public, anon, authenticated;

create or replace function public.gt_admin_elo_overview_v1()
returns jsonb language plpgsql stable security definer set search_path to 'pg_catalog', 'public' as $$
declare sel uuid; sel_at timestamptz;
begin
  perform gt_private.elo_admin_guard_v1();
  select d.run_id, d.changed_at into sel, sel_at from gt_elo_internal.draft_selection d where d.singleton;
  return jsonb_build_object(
    'selected_run', sel,
    'selected_at', sel_at,
    'published', false,
    'runs', coalesce((select jsonb_agg(jsonb_build_object(
        'run_id', r.run_id, 'created_at', r.created_at, 'rules_version', r.rules_version, 'status', r.status,
        'notes', r.notes, 'match_count', r.match_count, 'event_count', r.event_count, 'athlete_count', r.athlete_count,
        'source_run_id', r.source_run_id, 'params', r.params, 'created_by', coalesce(r.created_by_label, 'ระบบ (ตั้งต้น)'),
        'selected', r.run_id = sel,
        'top_score', (select (max(a.score_q) / 4.0)::float8 from gt_elo_internal.athlete_scores a where a.run_id = r.run_id),
        'avg_score', (select round(avg(a.score_q) / 4.0, 1)::float8 from gt_elo_internal.athlete_scores a where a.run_id = r.run_id)
      ) order by r.created_at desc) from gt_elo_internal.replay_runs r), '[]'::jsonb),
    'history', coalesce((select jsonb_agg(jsonb_build_object(
        'id', h.id, 'previous_run_id', h.previous_run_id, 'next_run_id', h.next_run_id, 'reason', h.reason,
        'changed_at', h.changed_at, 'actor', coalesce(h.actor_label, h.actor)) order by h.id desc)
      from gt_elo_internal.selection_history h), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(x order by x->>'event_date') from (
        select jsonb_build_object('event_id', m.event_id, 'event_date', min(m.event_date),
          'title', coalesce(e.title, m.event_id), 'matches', count(*),
          'divisions', count(distinct m.division),
          'athletes', (select count(distinct s.go_id) from gt_elo_internal.event_scores s where s.run_id = sel and s.event_id = m.event_id)) x
        from gt_elo_internal.replay_matches m left join public.gt_history_events e on e.id = m.event_id
        where m.run_id = sel group by m.event_id, e.title) q), '[]'::jsonb)
  );
end $$;

create or replace function public.gt_admin_elo_athletes_v1(p_run uuid default null)
returns jsonb language plpgsql stable security definer set search_path to 'pg_catalog', 'public' as $$
declare rid uuid := p_run;
begin
  perform gt_private.elo_admin_guard_v1();
  if rid is null then select d.run_id into rid from gt_elo_internal.draft_selection d where d.singleton; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'go_id', a.go_id, 'name', gt_private.elo_name_v1(a.go_id),
      'photo', (select coalesce(g.avatar_url, g.photo_path) from public.gt_athletes g where g.go_id = a.go_id limit 1),
      'level', coalesce((select nullif(g.current_rank, '') from public.gt_athletes g where g.go_id = a.go_id limit 1),
                        (select r.source_rank from gt_private.history_identity_registry_v1 r where r.go_id = a.go_id limit 1)),
      'score', (a.score_q / 4.0)::float8, 'seed', (a.seed_q / 4.0)::float8,
      'rank', a.rnk, 'first_event_date', a.first_event_date,
      'events', s.events, 'wins', s.wins, 'losses', s.losses, 'last_event_date', s.last_date
    ) order by a.rnk, a.go_id)
    from (select x.*, rank() over (order by x.score_q desc) rnk from gt_elo_internal.athlete_scores x where x.run_id = rid) a
    join lateral (select count(*) events, sum(e.wins) wins, sum(e.losses) losses, max(e.event_date) last_date
                  from gt_elo_internal.event_scores e where e.run_id = rid and e.go_id = a.go_id) s on true), '[]'::jsonb);
end $$;

create or replace function public.gt_admin_elo_athlete_v1(p_go_id text, p_run uuid default null)
returns jsonb language plpgsql stable security definer set search_path to 'pg_catalog', 'public' as $$
declare rid uuid := p_run;
begin
  perform gt_private.elo_admin_guard_v1();
  if rid is null then select d.run_id into rid from gt_elo_internal.draft_selection d where d.singleton; end if;
  return jsonb_build_object(
    'go_id', p_go_id, 'name', gt_private.elo_name_v1(p_go_id), 'run_id', rid,
    'score', (select (a.score_q / 4.0)::float8 from gt_elo_internal.athlete_scores a where a.run_id = rid and a.go_id = p_go_id),
    'seed', (select (a.seed_q / 4.0)::float8 from gt_elo_internal.athlete_scores a where a.run_id = rid and a.go_id = p_go_id),
    'events', coalesce((select jsonb_agg(jsonb_build_object(
        'event_id', e.event_id, 'event_date', e.event_date, 'title', coalesce(h.title, e.event_id),
        'before', (e.before_q / 4.0)::float8, 'delta', (e.delta_q / 4.0)::float8, 'floor', (e.floor_adjustment_q / 4.0)::float8, 'after', (e.after_q / 4.0)::float8,
        'wins', e.wins, 'losses', e.losses,
        'games', (select jsonb_agg(jsonb_build_object(
            'division', m.division, 'round', m.round_label,
            'opponent', case when m.a_go = p_go_id then m.b_go else m.a_go end,
            'opponent_name', gt_private.elo_name_v1(case when m.a_go = p_go_id then m.b_go else m.a_go end),
            'opponent_before', (o.before_q / 4.0)::float8,
            'won', m.w_go = p_go_id,
            'points', ((case when m.seed < 70 then 0.25 else 1 end) * (10 + case when (m.w_go = p_go_id) = (e.before_q < o.before_q) then 1 else -1 end
                         * least(9, abs(e.before_q - o.before_q) / 200)) * case when m.w_go = p_go_id then 1 else -1 end)::float8
          ) order by m.division, nullif(regexp_replace(m.round_label, '\D', '', 'g'), '')::int nulls last, m.round_label)
          from gt_elo_internal.replay_matches m
          join gt_elo_internal.event_scores o on o.run_id = rid and o.event_id = m.event_id
               and o.go_id = case when m.a_go = p_go_id then m.b_go else m.a_go end
          where m.run_id = rid and m.event_id = e.event_id and p_go_id in (m.a_go, m.b_go))
      ) order by e.event_date, e.event_id)
      from gt_elo_internal.event_scores e left join public.gt_history_events h on h.id = e.event_id
      where e.run_id = rid and e.go_id = p_go_id), '[]'::jsonb),
    'versions', coalesce((select jsonb_agg(jsonb_build_object('run_id', r.run_id, 'created_at', r.created_at,
        'score', (select (a.score_q / 4.0)::float8 from gt_elo_internal.athlete_scores a where a.run_id = r.run_id and a.go_id = p_go_id)) order by r.created_at)
      from gt_elo_internal.replay_runs r), '[]'::jsonb));
end $$;

create or replace function public.gt_admin_elo_compare_v1(p_a uuid, p_b uuid)
returns jsonb language plpgsql stable security definer set search_path to 'pg_catalog', 'public' as $$
begin
  perform gt_private.elo_admin_guard_v1();
  return (with a as (select go_id, score_q, rank() over (order by score_q desc) rk from gt_elo_internal.athlete_scores where run_id = p_a),
               b as (select go_id, score_q, rank() over (order by score_q desc) rk from gt_elo_internal.athlete_scores where run_id = p_b),
               j as (select coalesce(a.go_id, b.go_id) go_id, a.score_q sa, b.score_q sb, a.rk ra, b.rk rb from a full join b on a.go_id = b.go_id)
    select jsonb_build_object(
      'a', p_a, 'b', p_b,
      'total', count(*), 'same', count(*) filter (where sa = sb),
      'changed', count(*) filter (where sa <> sb),
      'only_a', count(*) filter (where sb is null), 'only_b', count(*) filter (where sa is null),
      'matches_a', (select count(*) from gt_elo_internal.replay_matches where run_id = p_a),
      'matches_b', (select count(*) from gt_elo_internal.replay_matches where run_id = p_b),
      'rows', coalesce(jsonb_agg(jsonb_build_object('go_id', go_id, 'name', gt_private.elo_name_v1(go_id),
          'score_a', (sa / 4.0)::float8, 'score_b', (sb / 4.0)::float8, 'rank_a', ra, 'rank_b', rb, 'diff', ((sb - sa) / 4.0)::float8)
        order by abs(coalesce(sb, 0) - coalesce(sa, 0)) desc, go_id) filter (where sa is distinct from sb), '[]'::jsonb))
    from j);
end $$;

create or replace function public.gt_admin_elo_recalculate_v1(p_source uuid, p_events text[] default null, p_until date default null, p_note text default null)
returns jsonb language plpgsql volatile security definer set search_path to 'pg_catalog', 'public' as $$
declare r record; label text := gt_private.elo_actor_label_v1();
begin
  perform gt_private.elo_admin_guard_v1();
  select * into r from gt_elo_internal.replay_build(p_source, p_events, p_until, left(p_note, 300), auth.uid(), label);
  return jsonb_build_object('run_id', r.run_id, 'created', r.created);
end $$;

-- เลือกเวอร์ชันที่ใช้ (= ย้อนคืนเมื่อเลือกเวอร์ชันเก่า) ผ่าน select_draft เดิมซึ่งตรวจความครบถ้วนของคะแนนทุกครั้ง
create or replace function public.gt_admin_elo_select_v1(p_run uuid, p_expected uuid, p_reason text)
returns jsonb language plpgsql volatile security definer set search_path to 'pg_catalog', 'public' as $$
declare changed boolean; label text := gt_private.elo_actor_label_v1();
begin
  perform gt_private.elo_admin_guard_v1();
  if p_reason is null or length(trim(p_reason)) < 5 then raise exception 'REASON_REQUIRED'; end if;
  changed := gt_elo_internal.select_draft(p_run, p_expected, left(trim(p_reason), 500));
  if changed then
    update gt_elo_internal.selection_history set actor_user = auth.uid(), actor_label = label
     where id = (select max(id) from gt_elo_internal.selection_history);
  end if;
  return jsonb_build_object('changed', changed, 'selected_run', p_run);
end $$;

do $$ declare f text; begin
  foreach f in array array[
    'public.gt_admin_elo_overview_v1()',
    'public.gt_admin_elo_athletes_v1(uuid)',
    'public.gt_admin_elo_athlete_v1(text, uuid)',
    'public.gt_admin_elo_compare_v1(uuid, uuid)',
    'public.gt_admin_elo_recalculate_v1(uuid, text[], date, text)',
    'public.gt_admin_elo_select_v1(uuid, uuid, text)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
