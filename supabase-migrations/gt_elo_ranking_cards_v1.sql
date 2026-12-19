-- อันดับ ELO ระดับคิว แบบเดียวกับระดับดั้ง (19 ธ.ค. 2569): photo, change from the latest event and its date. Published scores only.
create or replace function public.gt_public_elo_ranking_v1() returns jsonb
language sql stable security definer set search_path to 'pg_catalog', 'public' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'go_id', p.go_id, 'name', gt_private.elo_name_v1(p.go_id), 'score_q', p.score_q, 'published_at', p.published_at,
      'level', lv.cur,
      'is_dan', coalesce((lv.cur->>'dan')::boolean, false) or coalesce(lv.reg ~* '(ดั้ง|\mdan\M|^\s*\d+\s*d\s*$)', false),
      -- same photo rule as the public history profile (gt_history_primary_photos_v1)
      'photo', (select nullif(btrim(g.avatar_url), '') from public.gt_athletes g where g.go_id = p.go_id and nullif(btrim(g.avatar_url), '') is not null
                 and exists (select 1 from public.gt_history_people h where h.go_id = g.go_id) limit 1),
      'delta_q', ev.delta_q, 'last_event', ev.title, 'last_date', ev.event_date)
    order by p.score_q desc, p.go_id), '[]'::jsonb)
  from public.gt_elo_published_profiles_v1 p
  left join lateral (select gt_private.elo_current_level_v1(p.go_id) as cur, coalesce(
      (select nullif(g.current_rank, '') from public.gt_athletes g where g.go_id = p.go_id limit 1),
      (select r.source_rank from gt_private.history_identity_registry_v1 r where r.go_id = p.go_id limit 1)) as reg) lv on true
  left join lateral (select (e->>'after_q')::int - (e->>'before_q')::int delta_q, e->>'title' title, e->>'event_date' event_date
      from jsonb_array_elements(case when jsonb_typeof(p.events) = 'array' then p.events else '[]'::jsonb end) e
      order by e->>'event_date' desc nulls last, ((e->>'after_q')::int = p.score_q) desc limit 1) ev on true;
$$;

-- ครูเล็กยืนยัน 19 ธ.ค. 2569: "ชิษณุชา ต้นตกูล" ในประกาศเลข 1191 = ชิษณุชา ทรัพย์ตันติกูล (เลขดั้ง 710)
update gt_private.dan_announcements_v1 set verifier_dan = 710 where dan_number = 1191 and verifier_name = 'ชิษณุชา ต้นตกูล' and verifier_dan is null;
