-- ข่าวอัปเดตสถิติจากผู้ปกครองและคุณครู (8 Dec 2026)
-- • เครดิตขอบคุณ: ผู้ส่งกรอกชื่อที่ให้แสดง (คุณแม่น้อง… / ครู…) หรือเลือกไม่ออกนาม → "ผู้ปกครองท่านหนึ่ง" / "คุณครูท่านหนึ่ง"
--   แอดมินแก้คำสะกด/ซ่อนชื่อได้ · ขึ้นแค่ชื่อที่พิมพ์ ไม่มีเบอร์ บัญชี หรือชื่อผู้ใช้
-- • หน้าสาธารณะ /stats/updates อ่านผ่าน gt_stats_updates_v1 เท่านั้น (ไม่เปิดตาราง inbox)
-- • "เช็กก่อนส่ง": ทุกรายการในประวัติกลาง + รุ่นที่มีผลแล้ว / ได้รับภาพแล้ว / รุ่นที่แอดมินระบุว่ายังขาด
--   ✓ ครบทุกรุ่น เฉพาะเมื่อแอดมินกดยืนยัน (ไม่เดาเอง — ป้องกันผู้ปกครองไม่ส่งรุ่นที่ยังขาด)
-- • ชื่อรายการที่ผู้ปกครองพิมพ์เองแต่ยังไม่อยู่ในประวัติกลาง ไม่แสดงสาธารณะ (กันชื่อพิมพ์ผิด/ข้อความแปลก)

alter table public.gt_photo_inbox_v1 add column if not exists credit_name text;
alter table public.gt_photo_inbox_v1 add column if not exists credit_kind text;
alter table public.gt_photo_inbox_v1 add column if not exists credit_hidden boolean not null default false;
do $$ begin
  alter table public.gt_photo_inbox_v1 add constraint gt_photo_inbox_credit_kind_chk check (credit_kind is null or credit_kind in ('parent', 'teacher'));
exception when duplicate_object then null; end $$;

create table if not exists gt_private.photo_event_status_v1 (
  event_id text primary key references public.gt_history_events(id) on delete cascade,
  organizer text,
  expected_divisions text[] not null default '{}',
  complete boolean not null default false,
  updated_by uuid, updated_at timestamptz not null default now()
);
alter table gt_private.photo_event_status_v1 enable row level security;
revoke all on gt_private.photo_event_status_v1 from public, anon, authenticated;

create or replace function gt_private.photo_credit_label_v1(p_name text, p_kind text, p_hidden boolean) returns text
 language sql immutable set search_path = pg_catalog
as $$ select case when p_hidden or nullif(btrim(coalesce(p_name, '')), '') is null
  then case when p_kind = 'teacher' then 'คุณครูท่านหนึ่ง' else 'ผู้ปกครองท่านหนึ่ง' end
  else left(btrim(p_name), 60) end $$;

-- ผู้ส่ง (ไม่ต้องล็อกอิน): ตั้งชื่อเครดิตของใบรับเรื่องตัวเอง ด้วยรหัสใบรับเรื่อง
create or replace function public.gt_photo_set_credit_v1(p_id uuid, p_token uuid, p_name text, p_kind text, p_hidden boolean) returns jsonb
 language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  update public.gt_photo_inbox_v1 set credit_name = left(nullif(btrim(coalesce(p_name, '')), ''), 60),
    credit_kind = case when p_kind in ('parent', 'teacher') then p_kind end, credit_hidden = coalesce(p_hidden, false), updated_at = now()
  where id = p_id and token_hash = md5(p_token::text) and status in ('uploading', 'pending');
  if not found then return jsonb_build_object('ok', false, 'error', 'BAD_RECEIPT'); end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.gt_photo_set_credit_v1(uuid, uuid, text, text, boolean) from public;
grant execute on function public.gt_photo_set_credit_v1(uuid, uuid, text, text, boolean) to anon, authenticated;

-- แอดมิน: แก้ชื่อเครดิต / ซ่อนชื่อ
create or replace function public.gt_admin_photo_credit_v1(p_id uuid, p_name text, p_kind text, p_hidden boolean) returns jsonb
 language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  if not public.gt_is_platform_admin_v1() then return jsonb_build_object('ok', false, 'error', 'NOT_ALLOWED'); end if;
  update public.gt_photo_inbox_v1 set credit_name = left(nullif(btrim(coalesce(p_name, '')), ''), 60),
    credit_kind = case when p_kind in ('parent', 'teacher') then p_kind end, credit_hidden = coalesce(p_hidden, false)
  where id = p_id;
  if not found then return jsonb_build_object('ok', false, 'error', 'NOT_FOUND'); end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.gt_admin_photo_credit_v1(uuid, text, text, boolean) from public, anon;
grant execute on function public.gt_admin_photo_credit_v1(uuid, text, text, boolean) to authenticated;

-- แอดมิน: ผู้จัด · รุ่นที่ควรมี · ยืนยันว่าครบทุกรุ่น
create or replace function public.gt_admin_photo_event_status_v1(p_event_id text, p_organizer text, p_expected text[], p_complete boolean) returns jsonb
 language plpgsql security definer set search_path = public, gt_private, pg_temp
as $$
begin
  if not public.gt_is_platform_admin_v1() then return jsonb_build_object('ok', false, 'error', 'NOT_ALLOWED'); end if;
  if not exists (select 1 from public.gt_history_events e where e.id = p_event_id) then return jsonb_build_object('ok', false, 'error', 'NOT_FOUND'); end if;
  insert into gt_private.photo_event_status_v1 (event_id, organizer, expected_divisions, complete, updated_by, updated_at)
  values (p_event_id, left(nullif(btrim(coalesce(p_organizer, '')), ''), 120),
    coalesce((select array_agg(distinct left(btrim(x), 80)) from unnest(coalesce(p_expected, '{}')) x where btrim(x) <> ''), '{}'), coalesce(p_complete, false), auth.uid(), now())
  on conflict (event_id) do update set organizer = excluded.organizer, expected_divisions = excluded.expected_divisions,
    complete = excluded.complete, updated_by = auth.uid(), updated_at = now();
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.gt_admin_photo_event_status_v1(text, text, text[], boolean) from public, anon;
grant execute on function public.gt_admin_photo_event_status_v1(text, text, text[], boolean) to authenticated;

-- หน้าสาธารณะ: ข่าวอัปเดต + ขอบคุณผู้ส่ง + เช็กก่อนส่ง
create or replace function public.gt_stats_updates_v1() returns jsonb
 language sql stable security definer set search_path = public, gt_private, pg_temp
as $$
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
    select m.event_id, count(*) games, count(distinct p) people,
      (select array_agg(distinct hp.full_name) from public.gt_history_matches m2 cross join lateral unnest(array[m2.player_a, m2.player_b]) q
        join public.gt_history_people hp on hp.id = q where m2.event_id = m.event_id and m2.import_batch like 'parent-photo-%' and hp.full_name is not null) names
    from public.gt_history_matches m cross join lateral unnest(array[m.player_a, m.player_b]) p
    where m.import_batch like 'parent-photo-%' and m.counts_for_stats and p is not null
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
$$;
revoke all on function public.gt_stats_updates_v1() from public;
grant execute on function public.gt_stats_updates_v1() to anon, authenticated;
