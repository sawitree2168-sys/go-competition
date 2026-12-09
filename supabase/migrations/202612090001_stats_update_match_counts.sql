CREATE OR REPLACE FUNCTION public.gt_stats_updates_v1()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'gt_private', 'pg_temp'
AS $function$
  with ev as (
    select e.id, e.title, e.event_date, coalesce(e.event_year, extract(year from e.event_date)::int) yr
    from public.gt_history_events e
    where exists (select 1 from public.gt_history_matches m where m.event_id = e.id and m.counts_for_stats)
  ),
  org as (
    select ev.id, coalesce(st.organizer,
      (select o.name from public.gt_tournaments t join public.gt_organizers o on o.id = t.organizer_id
        where gt_private.photo_text_key_v1(t.title) = gt_private.photo_text_key_v1(ev.title) and t.event_date is not distinct from ev.event_date limit 1)) organizer,
      coalesce(st.expected_divisions, '{}') expected, coalesce(st.complete, false) complete
    from ev left join gt_private.photo_event_status_v1 st on st.event_id = ev.id
  ),
  imp as (
    select i.* from public.gt_photo_inbox_v1 i
    where i.history_event_id is not null and cardinality(i.imported_divisions) > 0 and i.status not in ('rejected', 'uploading')
  ),
  upd as (
    select ev.id, ev.title, ev.event_date, ev.yr, max(imp.updated_at) updated_at,
      (select array_agg(distinct d order by d) from imp x, unnest(x.imported_divisions) d where x.history_event_id = ev.id) divisions,
      array_agg(distinct gt_private.photo_credit_label_v1(imp.credit_name, imp.credit_kind, imp.credit_hidden)) credits,
      bool_or(imp.credit_kind = 'teacher') by_teacher, bool_or(coalesce(imp.credit_kind, 'parent') = 'parent') by_parent
    from ev join imp on imp.history_event_id = ev.id group by ev.id, ev.title, ev.event_date, ev.yr
  ),
  pm as (
    select m.event_id, count(distinct m.id) games, count(distinct p) people,
      array_agg(distinct hp.full_name) filter(where hp.full_name is not null) names
    from public.gt_history_matches m
    cross join lateral unnest(array[m.player_a, m.player_b]) p
    left join public.gt_history_people hp on hp.id = p
    where m.counts_for_stats and p is not null
      and exists (select 1 from imp i where i.history_event_id = m.event_id and m.division = any(i.imported_divisions))
    group by m.event_id
  ),
  okd as (select distinct m.event_id, m.division from public.gt_history_matches m where m.counts_for_stats and coalesce(m.division, '') <> ''),
  waitd as (
    select distinct ev.id event_id, d from ev join public.gt_photo_inbox_v1 i
      on (i.history_event_id = ev.id or (i.history_event_id is null and i.event_key = gt_private.photo_text_key_v1(ev.title)))
      cross join lateral unnest(i.divisions) d
    where i.status in ('pending', 'draft', 'approved') and coalesce(i.workflow_status, '') <> 'needs_resend'
      and not exists (select 1 from okd where okd.event_id = ev.id and gt_private.photo_text_key_v1(okd.division) = gt_private.photo_text_key_v1(d))
  )
  select jsonb_build_object(
    'updates', coalesce((select jsonb_agg(jsonb_build_object(
        'event_id', u.id, 'event', u.title, 'date', u.event_date, 'year', u.yr, 'updated_at', u.updated_at,
        'organizer', o.organizer, 'divisions', to_jsonb(coalesce(u.divisions, '{}')), 'credits', to_jsonb(u.credits),
        'source', case when u.by_teacher and u.by_parent then 'ภาพผลจากผู้ปกครองและคุณครู' when u.by_teacher then 'ภาพผลจากคุณครู' else 'ภาพวอลล์ลิสต์จากผู้ปกครอง' end,
        'games', coalesce(pm.games, 0), 'people', coalesce(pm.people, 0), 'athletes', to_jsonb(coalesce(pm.names, '{}')))
      order by u.updated_at desc) from upd u join org o on o.id = u.id left join pm on pm.event_id = u.id), '[]'::jsonb),
    'thanks', coalesce((select jsonb_agg(jsonb_build_object('name', gt_private.photo_credit_label_v1(i.credit_name, i.credit_kind, i.credit_hidden),
        'kind', coalesce(i.credit_kind, 'parent'), 'at', i.updated_at, 'divisions', cardinality(i.imported_divisions), 'event', e.title)
      order by i.updated_at desc) from imp i join public.gt_history_events e on e.id = i.history_event_id), '[]'::jsonb),
    'coverage', coalesce((select jsonb_agg(jsonb_build_object(
        'event_id', ev.id, 'event', ev.title, 'date', ev.event_date, 'year', ev.yr, 'organizer', o.organizer, 'complete', o.complete,
        'ok', coalesce((select jsonb_agg(okd.division order by okd.division) from okd where okd.event_id = ev.id), '[]'::jsonb),
        'wait', coalesce((select jsonb_agg(w.d order by w.d) from waitd w where w.event_id = ev.id), '[]'::jsonb),
        'missing', coalesce((select jsonb_agg(x order by x) from unnest(o.expected) x
          where not exists (select 1 from okd where okd.event_id = ev.id and gt_private.photo_text_key_v1(okd.division) = gt_private.photo_text_key_v1(x))
            and not exists (select 1 from waitd w where w.event_id = ev.id and gt_private.photo_text_key_v1(w.d) = gt_private.photo_text_key_v1(x))), '[]'::jsonb),
        'more_said', exists (select 1 from public.gt_photo_inbox_v1 i where (i.history_event_id = ev.id or i.event_key = gt_private.photo_text_key_v1(ev.title))
          and i.more_divisions = 'yes' and i.status in ('pending', 'draft', 'approved')))
      order by ev.event_date desc nulls last, ev.title) from ev join org o on o.id = ev.id), '[]'::jsonb),
    'generated_at', now())
$function$
