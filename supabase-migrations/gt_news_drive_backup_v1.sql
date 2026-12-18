-- NEWS WORKFLOW V2 (18 ธ.ค. 2569) — สำรองภาพข่าวเข้า Google Drive อัตโนมัติ
-- ภาพที่แสดงบนเว็บยังอยู่ที่เดิม (gt-site-assets/news/… หรือ /images/…) — Drive เป็นสำเนาสำรองเท่านั้น
-- โฟลเดอร์หลัก: 03 NEWS & ARTICLES (1cEyq1HzbjD3-AexJjMJbQRRj1tyQPqry) → <ปี ค.ศ.>/<รหัสข่าว 8 ตัว> <หัวข้อ>
-- ตัวสำรอง = Apps Script scripts/apps-script/intake-drive-worker.gs (ฟังก์ชัน backupNewsImages) เรียก RPC ด้านล่างด้วยโทเคน
-- โทเคนเก็บเฉพาะ sha256 ใน gt_private.sync_tokens_v1 (name = 'news-drive') เหมือนระบบซิงก์สมาคม
-- ไม่เปลี่ยน RLS ของ gt_site_news_v1 · ไม่เปิดสิทธิ์เขียนให้บุคคลทั่วไป

create table if not exists gt_private.news_drive_backup_v1 (
  id bigserial primary key,
  news_id uuid not null references public.gt_site_news_v1(id),
  source_url text not null,
  role text not null,                       -- cover | section-1 … section-20
  status text not null default 'pending' check (status in ('pending','done','failed','skipped')),
  drive_file_id text,
  drive_folder_id text,
  error text,
  attempts int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (news_id, source_url)
);
alter table gt_private.news_drive_backup_v1 enable row level security;
revoke all on gt_private.news_drive_backup_v1 from public, anon, authenticated;

-- ภาพปัจจุบันของข่าว (ปก + ภาพหัวข้อย่อย)
create or replace function gt_private.news_images_v1(p_cover text, p_sections jsonb)
returns table(role text, url text) language sql immutable set search_path = pg_temp as $$
  select 'cover', p_cover where coalesce(p_cover,'') <> ''
  union all
  select 'section-' || o::text, s->>'image'
  from jsonb_array_elements(coalesce(p_sections,'[]'::jsonb)) with ordinality as t(s, o)
  where coalesce(s->>'image','') <> ''
$$;

create or replace function gt_private.news_drive_enqueue_v1() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.deleted_at is not null then return new; end if;
  insert into gt_private.news_drive_backup_v1 (news_id, source_url, role, status, drive_file_id)
  select new.id, i.url, i.role,
         case when i.url ~ 'drive\.google\.com' then 'skipped' else 'pending' end,
         substring(i.url from '[?&]id=([A-Za-z0-9_-]{10,})')
  from gt_private.news_images_v1(new.cover_url, new.sections) i
  where i.url ~ '^(https://|/)'
  on conflict (news_id, source_url) do update set role = excluded.role;
  return new;
end $$;
drop trigger if exists gt_site_news_drive_enqueue_v1 on public.gt_site_news_v1;
create trigger gt_site_news_drive_enqueue_v1 after insert or update of cover_url, sections, deleted_at on public.gt_site_news_v1
  for each row execute function gt_private.news_drive_enqueue_v1();

create or replace function gt_private.news_drive_token_ok_v1(p_token text) returns boolean
language sql stable security definer set search_path = pg_temp as $$
  select exists (select 1 from gt_private.sync_tokens_v1 t
                 where t.name = 'news-drive' and t.token_hash = encode(sha256(convert_to(coalesce(p_token,''),'UTF8')),'hex'))
$$;
revoke all on function gt_private.news_drive_token_ok_v1(text) from public, anon, authenticated;

-- คิวสำหรับตัวสำรอง (Apps Script) · ภาพของข่าวที่ถูกลบไม่ต้องสำรอง
create or replace function public.gt_news_drive_queue_v1(p_token text, p_limit int default 10) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  if not gt_private.news_drive_token_ok_v1(p_token) then raise exception 'UNAUTHORIZED' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(x order by x->>'id'), '[]'::jsonb) into v from (
    select jsonb_build_object(
      'id', b.id, 'news_id', n.id, 'role', b.role,
      'year', to_char(n.news_date, 'YYYY'),
      'folder', left(n.id::text, 8) || ' ' || left(regexp_replace(n.title, '[\\/:*?"<>|#]', ' ', 'g'), 80),
      'name', b.role || '_' || coalesce(nullif(regexp_replace(split_part(split_part(b.source_url,'?',1),'/',-1), '[^A-Za-z0-9._-]', '_', 'g'),''),'image'),
      'source', case when b.source_url like '/%' then 'https://go-competition.vercel.app' || b.source_url else b.source_url end,
      'attempts', b.attempts) x
    from gt_private.news_drive_backup_v1 b
    join public.gt_site_news_v1 n on n.id = b.news_id and n.deleted_at is null
    where b.status = 'pending' or (b.status = 'failed' and b.attempts < 3 and b.updated_at < now() - interval '30 minutes')
    order by b.id
    limit greatest(1, least(coalesce(p_limit,10), 25))
  ) q;
  return jsonb_build_object('root', '1cEyq1HzbjD3-AexJjMJbQRRj1tyQPqry', 'files', v);
end $$;
revoke all on function public.gt_news_drive_queue_v1(text, int) from public;
grant execute on function public.gt_news_drive_queue_v1(text, int) to anon, authenticated;

create or replace function public.gt_news_drive_report_v1(p_token text, p_id bigint, p_drive_file_id text, p_folder_id text, p_error text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  if not gt_private.news_drive_token_ok_v1(p_token) then raise exception 'UNAUTHORIZED' using errcode = '42501'; end if;
  if p_error is null and (p_drive_file_id is null or p_drive_file_id !~ '^[A-Za-z0-9_-]{10,150}$') then raise exception 'BAD_FILE_ID'; end if;
  update gt_private.news_drive_backup_v1 set
    status = case when p_error is null then 'done' else 'failed' end,
    drive_file_id = case when p_error is null then p_drive_file_id else drive_file_id end,
    drive_folder_id = coalesce(case when p_folder_id ~ '^[A-Za-z0-9_-]{10,150}$' then p_folder_id end, drive_folder_id),
    error = left(p_error, 500), attempts = attempts + 1, updated_at = now()
  where id = p_id;
  get diagnostics n = row_count;
  return jsonb_build_object('ok', n = 1);
end $$;
revoke all on function public.gt_news_drive_report_v1(text, bigint, text, text, text) from public;
grant execute on function public.gt_news_drive_report_v1(text, bigint, text, text, text) to anon, authenticated;

-- หน้าแอดมิน: สถานะสำรองของภาพปัจจุบันในแต่ละข่าว
create or replace function public.gt_admin_news_backup_v1() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not gt_is_platform_admin_v1() then raise exception 'NOT_ADMIN' using errcode = '42501'; end if;
  return jsonb_build_object(
    'last_backup_at', (select max(updated_at) from gt_private.news_drive_backup_v1 where status = 'done'),
    'items', coalesce((select jsonb_agg(jsonb_build_object(
        'news_id', n.id,
        'total', (select count(*) from gt_private.news_images_v1(n.cover_url, n.sections)),
        'done', count(b.id) filter (where b.status in ('done','skipped')),
        'failed', count(b.id) filter (where b.status = 'failed'),
        'pending', count(b.id) filter (where b.status = 'pending'),
        'folder_id', max(b.drive_folder_id),
        'cover_file_id', max(b.drive_file_id) filter (where b.role = 'cover'),
        'error', max(b.error) filter (where b.status = 'failed')))
      from public.gt_site_news_v1 n
      left join gt_private.news_drive_backup_v1 b on b.news_id = n.id
        and b.source_url in (select i.url from gt_private.news_images_v1(n.cover_url, n.sections) i)
      where n.deleted_at is null
      group by n.id), '[]'::jsonb));
end $$;
revoke all on function public.gt_admin_news_backup_v1() from public, anon;
grant execute on function public.gt_admin_news_backup_v1() to authenticated;

create or replace function public.gt_admin_news_backup_retry_v1(p_news uuid) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  if not gt_is_platform_admin_v1() then raise exception 'NOT_ADMIN' using errcode = '42501'; end if;
  update gt_private.news_drive_backup_v1 set status = 'pending', attempts = 0, error = null, updated_at = now()
  where news_id = p_news and status = 'failed';
  get diagnostics n = row_count;
  -- ภาพที่ยังไม่เคยเข้าคิว (เช่นข่าวที่สร้างก่อนมีระบบนี้)
  insert into gt_private.news_drive_backup_v1 (news_id, source_url, role, status)
  select s.id, i.url, i.role, case when i.url ~ 'drive\.google\.com' then 'skipped' else 'pending' end
  from public.gt_site_news_v1 s, gt_private.news_images_v1(s.cover_url, s.sections) i
  where s.id = p_news and s.deleted_at is null and i.url ~ '^(https://|/)'
  on conflict (news_id, source_url) do nothing;
  return n;
end $$;
revoke all on function public.gt_admin_news_backup_retry_v1(uuid) from public, anon;
grant execute on function public.gt_admin_news_backup_retry_v1(uuid) to authenticated;

-- เข้าคิวภาพของข่าวที่มีอยู่แล้ว
insert into gt_private.news_drive_backup_v1 (news_id, source_url, role, status)
select s.id, i.url, i.role, case when i.url ~ 'drive\.google\.com' then 'skipped' else 'pending' end
from public.gt_site_news_v1 s, gt_private.news_images_v1(s.cover_url, s.sections) i
where s.deleted_at is null and i.url ~ '^(https://|/)'
on conflict (news_id, source_url) do nothing;

-- โทเคนของตัวสำรอง: ใส่ sha256 ของโทเคนจริง (โทเคนจริงอยู่ในไฟล์ส่วนตัวบน Google Drive ของเจ้าของระบบ ไม่อยู่ใน repo)
-- insert into gt_private.sync_tokens_v1 (name, token_hash) values ('news-drive', '<sha256>')
--   on conflict (name) do update set token_hash = excluded.token_hash;
