-- ELO: ระดับปัจจุบันตามความจริง (17 Dec 2026, ครูเล็กอนุมัติแนวทาง)
-- ระดับไม่ได้มาจากคะแนน ELO: มีเลขดั้ง → ทำเนียบดั้งสมาคม · ไม่มี → รุ่นคิวที่แข่งจริงล่าสุด (ระดับที่เก่งที่สุดของรุ่น ตาม history_level_timeline_v1)
-- ได้ที่ 1–3 ในรายการล่าสุด → แจ้งว่าต้องลงรุ่นสูงขึ้น แต่ไม่เปลี่ยนระดับให้เอง
-- ขึ้นระดับเมื่อได้ที่ 1–3 หรือสอบวัดระดับฝีมือผ่าน เท่านั้น · ไม่แก้ข้อมูลใด ๆ (อ่านอย่างเดียว)

create or replace function gt_private.elo_current_level_v1(p_go_id text)
returns jsonb language plpgsql stable security definer set search_path to 'pg_catalog', 'public' as $$
declare tl jsonb; it jsonb; lvl text; mv jsonb;
begin
  tl := gt_private.history_level_timeline_v1(p_go_id);
  if nullif(tl->'current'->>'label', '') is not null then
    return jsonb_build_object('label', tl->'current'->>'label', 'dan', true, 'kyu', null,
      'source', coalesce(tl->'current'->>'source', 'ทำเนียบดั้งสมาคม')
                || coalesce(' · เลขดั้ง ' || (tl->'current'->>'dan_number'), ''),
      'event_date', null, 'move_up', null);
  end if;
  select x.v into it
    from jsonb_array_elements(coalesce(tl->'items', '[]'::jsonb)) with ordinality x(v, o)
   where x.v->>'kind' = 'event' and nullif(x.v->>'level', '') is not null
   order by x.v->>'event_date' desc nulls last, x.o desc
   limit 1;
  if it is null then return null; end if;
  lvl := coalesce(it->>'level_at_time', it->>'level');
  select jsonb_build_object('place', (p->>'place')::int, 'division', p->>'division') into mv
    from jsonb_array_elements(coalesce(it->'placings', '[]'::jsonb)) p
   where (p->>'place') ~ '^\d+$' and (p->>'place')::int between 1 and 3
   order by (p->>'place')::int limit 1;
  return jsonb_build_object('label', lvl,
    'dan', lvl ~ 'ดั้ง',
    'kyu', case when lvl ~ '^\s*\d+\s*คิว' then substring(lvl from '\d+')::int end,
    'source', 'จากรุ่น ' || coalesce(it->'divisions'->>0, '—') || ' · ' || coalesce(it->>'title', ''),
    'event_date', it->>'event_date',
    'move_up', mv);
end $$;
revoke all on function gt_private.elo_current_level_v1(text) from public, anon, authenticated;

-- การ์ด ELO ในโปรไฟล์: ระดับปัจจุบันของนักกีฬาที่เผยแพร่คะแนนแล้วเท่านั้น
create or replace function public.gt_public_elo_level_v1(p_go_id text)
returns jsonb language sql stable security definer set search_path to 'pg_catalog', 'public' as $$
  select gt_private.elo_current_level_v1(p.go_id) from public.gt_elo_published_profiles_v1 p where p.go_id = p_go_id;
$$;
revoke all on function public.gt_public_elo_level_v1(text) from public;
grant execute on function public.gt_public_elo_level_v1(text) to anon, authenticated;

-- หน้าอันดับ: เพิ่มระดับปัจจุบัน (คนมีดั้งยังไม่แสดงในอันดับคิว)
create or replace function public.gt_public_elo_ranking_v1()
returns jsonb language sql stable security definer set search_path to 'pg_catalog', 'public' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'go_id', p.go_id, 'name', gt_private.elo_name_v1(p.go_id), 'score_q', p.score_q, 'published_at', p.published_at,
      'level', lv.cur,
      'is_dan', coalesce((lv.cur->>'dan')::boolean, false) or coalesce(lv.reg ~* '(ดั้ง|\mdan\M|^\s*\d+\s*d\s*$)', false))
    order by p.score_q desc, p.go_id), '[]'::jsonb)
  from public.gt_elo_published_profiles_v1 p
  left join lateral (select gt_private.elo_current_level_v1(p.go_id) as cur, coalesce(
      (select nullif(g.current_rank, '') from public.gt_athletes g where g.go_id = p.go_id limit 1),
      (select r.source_rank from gt_private.history_identity_registry_v1 r where r.go_id = p.go_id limit 1)) as reg) lv on true;
$$;
