-- ระบบจัดการข่าวสาร (18 ธ.ค. 2569) — แอดมินเพิ่ม/แก้/ซ่อน/ปักหมุด/เผยแพร่ข่าวเองได้ ไม่ต้อง deploy
-- ข่าวอัตโนมัติเดิม (สรุปผล / รับสมัคร / ประกาศงาน / ดั้งใหม่) ยังคงสร้างจากข้อมูลจริงเหมือนเดิม
-- ไม่ลบข้อมูลจริง: "ลบ" = ใส่ deleted_at (ไม่แสดงที่ใดอีก) · ภาพอยู่ใน bucket เดิม gt-site-assets/news/<ปี>/<id ข่าว>/

create table if not exists public.gt_site_news_v1 (
  id uuid primary key default gen_random_uuid(),
  legacy_key text unique,
  title text not null check (char_length(btrim(title)) between 3 and 200),
  summary text not null default '' check (char_length(summary) <= 600),
  body text not null default '' check (char_length(body) <= 20000),
  sections jsonb not null default '[]'::jsonb check (jsonb_typeof(sections) = 'array' and jsonb_array_length(sections) <= 20),
  category text not null default 'announcement' check (category in ('announcement','results','registration','article','activity')),
  news_date date not null default ((now() at time zone 'Asia/Bangkok')::date),
  link_url text check (link_url is null or link_url ~ '^(https://|/)[^\s]*$'),
  link_label text check (link_label is null or char_length(link_label) <= 60),
  cover_url text check (cover_url is null or cover_url ~ '^(https://|/)[^\s]*$'),
  cover_alt text check (cover_alt is null or char_length(cover_alt) <= 300),
  status text not null default 'draft' check (status in ('draft','published','hidden')),
  pinned boolean not null default false,
  published_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_by uuid default auth.uid()
);
create index if not exists gt_site_news_v1_live on public.gt_site_news_v1 (pinned desc, news_date desc) where status = 'published' and deleted_at is null;

create or replace function gt_private.site_news_touch_v1() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  new.updated_at := now();
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    new.published_at := now();
  end if;
  return new;
end $$;
drop trigger if exists gt_site_news_touch_v1 on public.gt_site_news_v1;
create trigger gt_site_news_touch_v1 before insert or update on public.gt_site_news_v1
  for each row execute function gt_private.site_news_touch_v1();

alter table public.gt_site_news_v1 enable row level security;
revoke all on public.gt_site_news_v1 from anon, authenticated;
grant select on public.gt_site_news_v1 to anon, authenticated;
grant insert, update on public.gt_site_news_v1 to authenticated;

drop policy if exists gt_site_news_read_anon on public.gt_site_news_v1;
create policy gt_site_news_read_anon on public.gt_site_news_v1 for select to anon
  using (status = 'published' and deleted_at is null);
drop policy if exists gt_site_news_read_auth on public.gt_site_news_v1;
create policy gt_site_news_read_auth on public.gt_site_news_v1 for select to authenticated
  using ((status = 'published' and deleted_at is null) or (select gt_is_platform_admin_v1()));
drop policy if exists gt_site_news_insert on public.gt_site_news_v1;
create policy gt_site_news_insert on public.gt_site_news_v1 for insert to authenticated
  with check ((select gt_is_platform_admin_v1()));
drop policy if exists gt_site_news_update on public.gt_site_news_v1;
create policy gt_site_news_update on public.gt_site_news_v1 for update to authenticated
  using ((select gt_is_platform_admin_v1())) with check ((select gt_is_platform_admin_v1()));

-- ภาพข่าว: news/<ปี ค.ศ.>/<uuid ข่าว>/<ชื่อไฟล์>.(jpg|png|webp) — เฉพาะเจ้าของระบบ
drop policy if exists gt_site_news_image_upload_v1 on storage.objects;
create policy gt_site_news_image_upload_v1 on storage.objects for insert to authenticated
  with check (bucket_id = 'gt-site-assets'
    and name ~ '^news/[0-9]{4}/[0-9a-f-]{36}/[A-Za-z0-9_-]{1,60}\.(jpg|png|webp)$'
    and (select gt_is_platform_admin_v1()));

-- ข่าว ELO RATING เดิม (เคยเขียนไว้ในโค้ด) ย้ายเข้าระบบจัดการข่าว — ภาพปก /images/elo-rating-cover.jpg
-- + 6 หัวข้อพร้อมภาพประกอบที่อนุมัติแล้ว (elo-rating-overview/rules/progress, elo-division-awards/exam/ten-days)
-- แถวจริงสร้างและแก้แล้วในฐานข้อมูล 18 ธ.ค. 2569 (legacy_key = 'elo-rating-launch', ปักหมุด, เผยแพร่, ลิงก์ /elo-rating)
