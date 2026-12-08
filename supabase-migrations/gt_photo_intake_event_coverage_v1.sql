-- Result photo intake: which event + which divisions each submission covers, and whether the parent
-- knows of more divisions. Public coverage lookup shows only event titles and division names (no
-- athlete names, notes or files). Adds columns only; existing rows are untouched.
alter table public.gt_photo_inbox_v1
  add column if not exists event_key text,
  add column if not exists history_event_id text,
  add column if not exists divisions text[] not null default '{}',
  add column if not exists more_divisions text check (more_divisions in ('yes','no','unknown')),
  add column if not exists more_note text not null default '';
create index if not exists gt_photo_inbox_event_key_idx on public.gt_photo_inbox_v1(event_key);

create or replace function gt_private.photo_text_key_v1(p text) returns text
language sql immutable set search_path to 'pg_catalog' as $$
  select nullif(lower(regexp_replace(replace(replace(btrim(coalesce(p,'')),'×','x'),'–','-'), '\s+', ' ', 'g')), '')
$$;

create or replace function public.gt_photo_intake_start_v2(
  p_token uuid, p_event text, p_history_event_id text, p_divisions text[], p_more text,
  p_more_note text default '', p_athlete text default '', p_note text default ''
) returns uuid language plpgsql security definer set search_path to 'pg_catalog' as $$
declare
  v uuid; v_event text; v_hist text; v_divs text[]; v_date text := '';
begin
  v_event := left(btrim(regexp_replace(coalesce(p_event,''), '\s+', ' ', 'g')), 200);
  if length(v_event) < 3 then raise exception 'EVENT_REQUIRED'; end if;
  if p_more is null or p_more not in ('yes','no','unknown') then raise exception 'MORE_REQUIRED'; end if;
  select array_agg(d order by ord) into v_divs from (
    select distinct on (gt_private.photo_text_key_v1(x)) left(btrim(x),80) d, ord
    from unnest(coalesce(p_divisions,'{}')) with ordinality u(x, ord)
    where gt_private.photo_text_key_v1(x) is not null
    order by gt_private.photo_text_key_v1(x), ord
  ) s;
  if v_divs is null or cardinality(v_divs) = 0 then raise exception 'DIVISION_REQUIRED'; end if;
  if cardinality(v_divs) > 20 then v_divs := v_divs[1:20]; end if;
  if p_history_event_id is not null then
    select e.id, coalesce(e.event_date::text,'') into v_hist, v_date from public.gt_history_events e where e.id = p_history_event_id;
  end if;
  v := public.gt_photo_intake_start_v1(
    p_token, p_athlete, v_event,
    concat_ws(E'\n',
      'รุ่นในภาพ: ' || array_to_string(v_divs, ', '),
      'ยังมีรุ่นอื่นอีกไหม: ' || case p_more when 'yes' then 'มีอีก' when 'no' then 'ครบแล้ว' else 'ไม่ทราบ' end,
      nullif('รุ่นที่ยังขาด: ' || btrim(coalesce(p_more_note,'')), 'รุ่นที่ยังขาด: '),
      nullif(btrim(coalesce(p_note,'')), ''))
  );
  update public.gt_photo_inbox_v1 set
    event_key = gt_private.photo_text_key_v1(v_event), history_event_id = v_hist, divisions = v_divs,
    more_divisions = p_more, more_note = left(btrim(coalesce(p_more_note,'')), 300),
    draft = jsonb_build_object('event', v_event, 'date', v_date,
      'division', case when cardinality(v_divs) = 1 then v_divs[1] else '' end, 'games', '[]'::jsonb)
  where id = v;
  return v;
end $$;
revoke all on function public.gt_photo_intake_start_v2(uuid,text,text,text[],text,text,text,text) from public;
grant execute on function public.gt_photo_intake_start_v2(uuid,text,text,text[],text,text,text,text) to anon, authenticated;

-- Event suggestions: central history events + events parents have already started sending.
create or replace function public.gt_photo_event_search_v1(p_q text) returns jsonb
language sql stable security definer set search_path to 'pg_catalog' as $$
  with q as (select gt_private.photo_text_key_v1(left(p_q,100)) k),
  hist as (
    select e.id, e.title, e.event_date from public.gt_history_events e, q
    where q.k is not null and length(q.k) >= 2 and gt_private.photo_text_key_v1(e.title) like '%' || replace(replace(q.k,'%',''),'_','') || '%'
      and exists (select 1 from public.gt_history_matches m where m.event_id = e.id)
    order by e.event_date desc nulls last limit 6
  ),
  inbox as (
    select distinct on (i.event_key) i.event_key, i.event_name, i.created_at from public.gt_photo_inbox_v1 i, q
    where q.k is not null and length(q.k) >= 2 and i.event_key like '%' || replace(replace(q.k,'%',''),'_','') || '%'
      and i.status in ('pending','draft','approved')
      and not exists (select 1 from hist h where gt_private.photo_text_key_v1(h.title) = i.event_key)
    order by i.event_key, i.created_at desc
  )
  select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select jsonb_build_object('title', title, 'history_id', id, 'date', event_date) x from hist
    union all
    select jsonb_build_object('title', event_name, 'history_id', null, 'date', null) from (select * from inbox order by created_at desc limit 6) s
  ) t
$$;
revoke all on function public.gt_photo_event_search_v1(text) from public;
grant execute on function public.gt_photo_event_search_v1(text) to anon, authenticated;

-- Divisions already in the system (central history) or already received as photos for one event.
create or replace function public.gt_photo_event_coverage_v1(p_event text, p_history_event_id text default null) returns jsonb
language sql stable security definer set search_path to 'pg_catalog' as $$
  with k as (
    select gt_private.photo_text_key_v1(left(p_event,200)) ek,
      (select e.id from public.gt_history_events e where e.id = p_history_event_id
        or (p_history_event_id is null and gt_private.photo_text_key_v1(e.title) = gt_private.photo_text_key_v1(left(p_event,200)))
       order by e.event_date desc nulls last limit 1) hid
  ),
  sys as (
    select distinct m.division d from public.gt_history_matches m, k where m.event_id = k.hid and coalesce(m.division,'') <> ''
  ),
  rec as (
    select distinct on (gt_private.photo_text_key_v1(d)) d from public.gt_photo_inbox_v1 i, k, unnest(i.divisions) d
    where (i.event_key = k.ek or (k.hid is not null and i.history_event_id = k.hid))
      and i.status in ('pending','draft','approved')
  ),
  merged as (
    select d, 'in_system' state from sys
    union all
    select r.d, 'received' from rec r where not exists (select 1 from sys s where gt_private.photo_text_key_v1(s.d) = gt_private.photo_text_key_v1(r.d))
  )
  select jsonb_build_object(
    'history_id', (select hid from k),
    'divisions', coalesce((select jsonb_agg(jsonb_build_object('name', d, 'state', state) order by d) from merged), '[]'::jsonb),
    'submissions', (select count(*) from public.gt_photo_inbox_v1 i, k where (i.event_key = k.ek or (k.hid is not null and i.history_event_id = k.hid)) and i.status in ('pending','draft','approved')),
    'said_complete', (select count(*) from public.gt_photo_inbox_v1 i, k where (i.event_key = k.ek or (k.hid is not null and i.history_event_id = k.hid)) and i.status in ('pending','draft','approved') and i.more_divisions = 'no')
  )
$$;
revoke all on function public.gt_photo_event_coverage_v1(text,text) from public;
grant execute on function public.gt_photo_event_coverage_v1(text,text) to anon, authenticated;
