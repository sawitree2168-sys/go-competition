-- หน้า "ประกาศรายชื่อดั้ง" ของสมาคม → gt_private.dan_announcements_v1 อัตโนมัติ (route /api/sync/dan-announcements, cron ทุกวัน)
-- เพิ่มเฉพาะเลขดั้งที่ยังไม่มี (ไม่แก้รายการเดิม เผื่อแก้ด้วยมือ) · เลขดั้งของผู้สอบหาจากชื่อในทำเนียบดั้ง

create table if not exists gt_private.dan_announce_sync_log_v1 (
  id bigserial primary key,
  ran_at timestamptz not null default now(),
  ok boolean not null,
  summary jsonb,
  error text
);
alter table gt_private.dan_announce_sync_log_v1 enable row level security;

create or replace function gt_private.dan_name_key_v1(p text) returns text
language sql immutable set search_path = pg_catalog as $$
  select lower(regexp_replace(regexp_replace(btrim(coalesce(p, '')),
    '^(เด็กชาย|เด็กหญิง|ด\.ช\.|ด\.ญ\.|นางสาว|นาง|นาย)\s*', ''), '[[:space:]]+', '', 'g'))
$$;

-- ชื่อ → เลขดั้ง: ตรงกับทำเนียบดั้งคนเดียวเท่านั้น · ไม่งั้นใช้เลขที่เคยผูกกับชื่อนี้ในประกาศก่อนหน้า
create or replace function gt_private.dan_number_for_name_v1(p_name text) returns int
language sql stable security definer set search_path = gt_private, pg_catalog as $$
  select coalesce(
    (select min(d.dan_number::int) from gt_private.legacy_dan_directory_v5 d
      where d.dan_number ~ '^[0-9]+$' and gt_private.dan_name_key_v1(d.full_name) = gt_private.dan_name_key_v1(p_name)
      having count(*) = 1),
    (select min(x.dan) from (
        select qualifier1_dan dan, qualifier1_name n from gt_private.dan_announcements_v1
        union all select qualifier2_dan, qualifier2_name from gt_private.dan_announcements_v1
        union all select verifier_dan, verifier_name from gt_private.dan_announcements_v1) x
      where x.dan is not null and gt_private.dan_name_key_v1(x.n) = gt_private.dan_name_key_v1(p_name)
      having count(distinct x.dan) = 1))
  where nullif(btrim(coalesce(p_name, '')), '') is not null
$$;
revoke all on function gt_private.dan_number_for_name_v1(text) from public, anon, authenticated;

create or replace function public.gt_dan_announce_sync_status_v1() returns jsonb
language sql stable security definer set search_path = public, gt_private as $$
  select jsonb_build_object(
    'last_ok', (select max(ran_at) from gt_private.dan_announce_sync_log_v1 where ok),
    'latest', (select max(announced_on) from gt_private.dan_announcements_v1),
    'count', (select count(*) from gt_private.dan_announcements_v1))
$$;
grant execute on function public.gt_dan_announce_sync_status_v1() to anon, authenticated;

create or replace function public.gt_sync_dan_announcements_v1(p_token text, p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = public, gt_private as $$
declare v_seen int; v_new int[]; v_bad int[];
begin
  if not gt_private.sync_token_ok_v1(p_token) then raise exception 'not allowed'; end if;
  v_seen := jsonb_array_length(coalesce(p_rows, '[]'::jsonb));
  if v_seen < 20 then
    insert into gt_private.dan_announce_sync_log_v1 (ok, error) values (false, format('อ่านได้แค่ %s รายการ ไม่อัปเดต', v_seen));
    raise exception 'หน้าประกาศดั้งอ่านได้แค่ % รายการ — ไม่อัปเดต', v_seen;
  end if;

  select array_agg((x->>'dan_number')::int order by (x->>'dan_number')::int) into v_bad
  from jsonb_array_elements(p_rows) x
  where (x->>'dan_number') ~ '^[0-9]+$' and nullif(x->>'announced_on', '') is null
    and not exists (select 1 from gt_private.dan_announcements_v1 n where n.dan_number = (x->>'dan_number')::int);

  with ins as (
    insert into gt_private.dan_announcements_v1 (dan_number, announced_on, full_name, title,
      qualifier1_name, qualifier1_dan, qualifier2_name, qualifier2_dan, verifier_name, verifier_dan, source_url)
    select (x->>'dan_number')::int, (x->>'announced_on')::date, btrim(x->>'full_name'), nullif(btrim(x->>'title'), ''),
           nullif(btrim(x->>'qualifier1_name'), ''), gt_private.dan_number_for_name_v1(x->>'qualifier1_name'),
           nullif(btrim(x->>'qualifier2_name'), ''), gt_private.dan_number_for_name_v1(x->>'qualifier2_name'),
           nullif(btrim(x->>'verifier_name'), ''), gt_private.dan_number_for_name_v1(x->>'verifier_name'),
           'https://www.thaigo.org/ประกาศรายชื่อดั้ง/'
    from jsonb_array_elements(p_rows) x
    where (x->>'dan_number') ~ '^[0-9]+$' and nullif(x->>'announced_on', '') is not null
      and nullif(btrim(x->>'full_name'), '') is not null
      -- หาเลขดั้งผู้สอบเฉพาะคนใหม่ (ทุกคน 77×3 ครั้ง เกินเวลาที่ฐานข้อมูลให้)
      and not exists (select 1 from gt_private.dan_announcements_v1 n where n.dan_number = (x->>'dan_number')::int)
    on conflict (dan_number) do nothing
    returning dan_number)
  select array_agg(dan_number order by dan_number) into v_new from ins;

  insert into gt_private.dan_announce_sync_log_v1 (ok, summary)
  values (true, jsonb_build_object('seen', v_seen, 'new', coalesce(v_new, '{}'), 'bad_date', coalesce(v_bad, '{}')));
  return jsonb_build_object('ok', true, 'seen', v_seen, 'new', coalesce(v_new, '{}'), 'bad_date', coalesce(v_bad, '{}'));
end $$;
revoke all on function public.gt_sync_dan_announcements_v1(text, jsonb) from public;
grant execute on function public.gt_sync_dan_announcements_v1(text, jsonb) to anon, authenticated;
