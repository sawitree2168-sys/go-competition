-- Applied 19 Dec 2026. Same rows as before, ~3.5x faster (1.4 s -> 0.4 s for the kyu directory).
-- Ids are matched with a hashed sub-select (not "= any(array)" per row), and people are picked before rank labels are read.
CREATE OR REPLACE FUNCTION gt_private.kyu_exam_passes_v1(p_go_ids text[] DEFAULT NULL::text[])
 RETURNS TABLE(go_id text, kyu integer, passed_on date, event text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
  with ids as (
    select r.go_id, r.legacy_id kyu_no from gt_private.history_identity_registry_v1 r
     where r.legacy_id like 'K%' and (p_go_ids is null or r.go_id in (select unnest(p_go_ids)))
    union
    select l.go_id, l.kyu_no from gt_private.kyu_go_link_v1 l where p_go_ids is null or l.go_id in (select unnest(p_go_ids))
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
$function$;

CREATE OR REPLACE FUNCTION gt_private.kyu_levels_base_v1(p_go_ids text[] DEFAULT NULL::text[])
 RETURNS TABLE(go_id text, full_name text, kyu integer, source text, source_event text, source_division text, source_date date, assoc_kyu integer, assoc_source text, division_kyu integer, self_kyu integer, self_kyu_at timestamp with time zone, last_played date)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
 with people as (
  select r.go_id, r.full_name, r.source_rank, r.source_tab from gt_private.history_identity_registry_v1 r where true
  union all
  select a.go_id, a.full_name, a.current_rank, null from public.gt_athletes a
  where a.profile_public and not exists (select 1 from gt_private.history_identity_registry_v1 r where r.go_id = a.go_id)
 ), dan_names as (
  select regexp_replace(d.full_name,'[\s​]','','g') n from gt_private.legacy_dan_directory_v5 d where d.dan_number ~ '^[0-9]+$'
 ), picked as materialized (
  select p.* from people p
  where p_go_ids is null or p.go_id in (select unnest(p_go_ids))
 ), kyu_people as (
  select p.* from picked p
  where not exists (select 1 from gt_private.history_dan_crosswalk_v1 x where x.go_id = p.go_id)
    and coalesce(gt_private.rank_label_v1(p.source_rank),'') !~ 'ดั้ง'
    and not exists (select 1 from public.gt_athletes a where a.go_id = p.go_id and a.current_rank ~ '(ดั้ง|dan)')
    and not exists (select 1 from dan_names d where d.n = regexp_replace(p.full_name,'[\s​]','','g'))
 ), dv as materialized (
  select z.division, gt_private.history_division_strength_v1(z.division) st from (select distinct coalesce(division,'') division from public.gt_history_matches) z
 ), ev as materialized (
  select e.id, e.title, gt_private.history_event_sort_date_v1(e.id, e.event_date) d from public.gt_history_events e
 ), entries as (
  select hp.go_id, ev.title, ev.d, max(dv.st) st,
         (array_agg(m.division order by dv.st desc nulls last))[1] division
  from public.gt_history_matches m
  join dv on dv.division = coalesce(m.division,'')
  join ev on ev.id = m.event_id
  cross join lateral (values (m.player_a), (m.player_b)) pl(pid)
  join public.gt_history_people hp on hp.id = pl.pid
  where hp.go_id is not null and (p_go_ids is null or hp.go_id in (select unnest(p_go_ids)))
  group by hp.go_id, m.event_id, ev.title, ev.d
  union all
  select a.go_id, t.title, t.event_date::date, max(gt_private.history_division_strength_v1(gd.name)), max(gd.name)
  from public.gt_registrations rg
  join public.gt_tournaments t on t.id = rg.tournament_id and t.published and t.event_date::date <= current_date
  join public.gt_divisions gd on gd.id = rg.division_id
  join public.gt_athletes a on a.id = rg.athlete_id
  where rg.registration_status = 'confirmed' and a.go_id is not null and (p_go_ids is null or a.go_id in (select unnest(p_go_ids)))
  group by a.go_id, t.id, t.title, t.event_date
 ), latest_div as (
  select distinct on (en.go_id) en.go_id, -en.st kyu, en.title, en.division, en.d
  from entries en where en.st is not null
  order by en.go_id, en.d desc nulls last, en.st desc
 ), played as (select en.go_id, max(en.d) d from entries en group by en.go_id),
 base as (
  select k.go_id, k.full_name,
    case when gt_private.rank_label_v1(k.source_rank) ~ 'คิว' then least(15, substring(gt_private.rank_label_v1(k.source_rank) from '^\d+')::int) end assoc_kyu,
    case when k.source_tab ilike 'ระดับคิว%' then 'ทำเนียบคิวสมาคม' else 'ทะเบียนนักกีฬา' end assoc_source,
    ld.kyu div_kyu, ld.title div_event, ld.division div_name, ld.d div_date,
    a.self_kyu, a.self_kyu_at, pl.d last_played,
    case when a.self_kyu_at is not null then
      (select en.st from entries en where en.go_id = k.go_id and en.st is not null
         and en.d >= (a.self_kyu_at at time zone 'Asia/Bangkok')::date order by en.st desc limit 1) end after_self_st
  from kyu_people k
  left join latest_div ld on ld.go_id = k.go_id
  left join played pl on pl.go_id = k.go_id
  left join lateral (select x.self_kyu, x.self_kyu_at from public.gt_athletes x where x.go_id = k.go_id and x.self_kyu is not null
                     order by x.self_kyu_at desc nulls last limit 1) a on true
 )
 select b.go_id, b.full_name,
   case when b.self_kyu is not null then least(b.self_kyu, coalesce(-b.after_self_st, 99))
        else least(coalesce(b.assoc_kyu, 99), coalesce(b.div_kyu, 99)) end,
   case when b.self_kyu is not null then case when -b.after_self_st < b.self_kyu then 'division' else 'self' end
        when b.div_kyu is not null and b.div_kyu <= coalesce(b.assoc_kyu, 99) then 'division'
        when b.assoc_kyu is not null then 'association' end,
   case when b.self_kyu is null and b.div_kyu is not null and b.div_kyu <= coalesce(b.assoc_kyu, 99) then b.div_event end,
   case when b.self_kyu is null and b.div_kyu is not null and b.div_kyu <= coalesce(b.assoc_kyu, 99) then b.div_name end,
   case when b.self_kyu is null and b.div_kyu is not null and b.div_kyu <= coalesce(b.assoc_kyu, 99) then b.div_date end,
   b.assoc_kyu, b.assoc_source, b.div_kyu, b.self_kyu, b.self_kyu_at, b.last_played
 from base b
$function$;
