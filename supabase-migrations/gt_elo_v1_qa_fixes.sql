-- ELO Rating V1 · ขั้นตอนที่ 11–12 (ตรวจระบบ) — 17 Dec 2026
-- 1) อันดับ ELO สาธารณะ: ฟังก์ชันเดียวคืนชื่อ + ธงผู้มีระดับดั้ง (เดิมหน้าอันดับเรียกค้นชื่อทีละคน ~292 ครั้งต่อการเปิดหนึ่งครั้ง)
--    อ่านเฉพาะตาราง gt_elo_published_profiles_v1 (ชุดที่อนุมัติแล้ว) — ไม่แตะคะแนนฉบับร่าง
-- 2) overview.published สะท้อนสถานะจริงแทนค่า false คงที่
-- ไม่ลบ ไม่แก้ข้อมูล · ไม่เปลี่ยนระดับนักกีฬา

create or replace function public.gt_public_elo_ranking_v1()
returns jsonb language sql stable security definer set search_path to 'pg_catalog', 'public' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'go_id', p.go_id, 'name', gt_private.elo_name_v1(p.go_id), 'score_q', p.score_q, 'published_at', p.published_at,
      'is_dan', coalesce(lv.level ~* '(ดั้ง|\mdan\M|^\s*\d+\s*d\s*$)', false))
    order by p.score_q desc, p.go_id), '[]'::jsonb)
  from public.gt_elo_published_profiles_v1 p
  left join lateral (select coalesce(
      (select nullif(g.current_rank, '') from public.gt_athletes g where g.go_id = p.go_id limit 1),
      (select r.source_rank from gt_private.history_identity_registry_v1 r where r.go_id = p.go_id limit 1)) as level) lv on true;
$$;
revoke all on function public.gt_public_elo_ranking_v1() from public;
grant execute on function public.gt_public_elo_ranking_v1() to anon, authenticated;

create or replace function public.gt_admin_elo_overview_v1()
returns jsonb language plpgsql stable security definer set search_path to 'pg_catalog', 'public' as $$
declare sel uuid; sel_at timestamptz;
begin
  perform gt_private.elo_admin_guard_v1();
  select d.run_id, d.changed_at into sel, sel_at from gt_elo_internal.draft_selection d where d.singleton;
  return jsonb_build_object(
    'selected_run', sel,
    'selected_at', sel_at,
    'published', exists (select 1 from public.gt_elo_published_profiles_v1),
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
