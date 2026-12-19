-- ผลสอบวัดระดับฝีมือ (19 ธ.ค. 2569): แยกจากผลแข่ง และเป็น "พื้น" ของระดับคิว
-- Rule from the owner: the level is the latest kyu division played, never weaker than a kyu exam already passed.
-- Entering a stronger division is not a pass. Exam rows come from the association's kyu directory only.

create or replace function gt_private.kyu_exam_passes_v1(p_go_ids text[] default null)
returns table(go_id text, kyu int, passed_on date, event text)
language sql stable security definer set search_path to 'pg_catalog' as $$
  with ids as (
    select r.go_id, r.legacy_id kyu_no from gt_private.history_identity_registry_v1 r
     where r.legacy_id like 'K%' and (p_go_ids is null or r.go_id = any(p_go_ids))
    union
    select l.go_id, l.kyu_no from gt_private.kyu_go_link_v1 l where p_go_ids is null or l.go_id = any(p_go_ids)
  ), x as (
    select i.go_id, substring(r->>'t' from '^\s*(?:สอบ)?ผ่าน(?:ระดับ)?\s*(\d{1,2})\s*(?:[Kk]|คิว)')::int kyu,
           case when r->>'d' ~ '^\d{4}-\d{2}-\d{2}$' then (r->>'d')::date end passed_on,
           btrim(regexp_replace(r->>'e', '\s*\(\s*\d{1,2}/\d{1,2}/\d{2,4}\s*\)\s*$', '')) event
    from ids i join gt_private.kyu_directory_v1 d on d.kyu_no = i.kyu_no
    cross join lateral jsonb_array_elements(case when jsonb_typeof(d.results) = 'array' then d.results else '[]'::jsonb end) r
    where r->>'t' like '%ผ่าน%'
  )
  select distinct on (x.go_id, x.kyu) x.go_id, x.kyu, x.passed_on, x.event
  from x where x.kyu between 1 and 15
  order by x.go_id, x.kyu, x.passed_on nulls last
$$;
revoke all on function gt_private.kyu_exam_passes_v1(text[]) from public, anon, authenticated;

-- The former kyu_levels_v1 keeps its rules under a new name; every caller gets the exam floor through the old name.
alter function gt_private.kyu_levels_v1(text[]) rename to kyu_levels_base_v1;

create function gt_private.kyu_levels_v1(p_go_ids text[] default null)
returns table(go_id text, full_name text, kyu integer, source text, source_event text, source_division text, source_date date,
  assoc_kyu integer, assoc_source text, division_kyu integer, self_kyu integer, self_kyu_at timestamptz, last_played date)
language sql stable security definer set search_path to 'pg_catalog' as $$
  with ex as materialized (
    select distinct on (e.go_id) e.* from gt_private.kyu_exam_passes_v1(p_go_ids) e order by e.go_id, e.kyu
  )
  select b.go_id, b.full_name,
    case when u.v then ex.kyu else b.kyu end,
    case when u.v then 'exam' else b.source end,
    case when u.v then ex.event else b.source_event end,
    case when u.v then null else b.source_division end,
    case when u.v then ex.passed_on else b.source_date end,
    b.assoc_kyu, b.assoc_source, b.division_kyu, b.self_kyu, b.self_kyu_at, b.last_played
  from gt_private.kyu_levels_base_v1(p_go_ids) b
  left join ex on ex.go_id = b.go_id
  cross join lateral (select coalesce(ex.kyu < coalesce(b.kyu, 99), false) v) u
$$;
revoke all on function gt_private.kyu_levels_v1(text[]) from public, anon, authenticated;

create or replace function gt_private.elo_current_level_v1(p_go_id text)
returns jsonb language plpgsql stable security definer set search_path to 'pg_catalog', 'public' as $$
declare tl jsonb; it jsonb; lvl text; mv jsonb; ex record; lk int;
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
  lvl := coalesce(it->>'level_at_time', it->>'level');
  lk := case when lvl ~ '^\s*\d+\s*คิว' then substring(lvl from '\d+')::int end;
  select * into ex from gt_private.kyu_exam_passes_v1(array[p_go_id]) e order by e.kyu limit 1;
  if ex.kyu is not null and coalesce(lvl, '') !~ 'ดั้ง' and ex.kyu < coalesce(lk, 99) then
    return jsonb_build_object('label', ex.kyu || ' คิว', 'dan', false, 'kyu', ex.kyu,
      'source', 'สอบผ่าน · ' || ex.event, 'event_date', ex.passed_on, 'move_up', null);
  end if;
  if it is null then return null; end if;
  select jsonb_build_object('place', (p->>'place')::int, 'division', p->>'division') into mv
    from jsonb_array_elements(coalesce(it->'placings', '[]'::jsonb)) p
   where (p->>'place') ~ '^\d+$' and (p->>'place')::int between 1 and 3
   order by (p->>'place')::int limit 1;
  return jsonb_build_object('label', lvl,
    'dan', lvl ~ 'ดั้ง',
    'kyu', lk,
    'source', 'จากรุ่น ' || coalesce(it->'divisions'->>0, '—') || ' · ' || coalesce(it->>'title', ''),
    'event_date', it->>'event_date',
    'move_up', mv);
end $$;
