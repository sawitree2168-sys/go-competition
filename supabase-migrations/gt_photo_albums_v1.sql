-- อัลบั้มภาพการแข่งขัน: cards with cover, event name, date and a Google Drive folder link.
-- Public sees published albums; only the platform owner/admins add or edit. Albums are hidden, never deleted, from the site.
create table if not exists public.gt_photo_albums_v1 (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 2 and 200),
  event_date date,
  cover_url text check (cover_url is null or cover_url ~ '^https://\S+$'),
  drive_url text not null check (drive_url ~ '^https://drive\.google\.com/\S+$'),
  published boolean not null default true,
  sort_order int not null default 0,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists gt_photo_albums_v1_list_idx on public.gt_photo_albums_v1(published, event_date desc);
alter table public.gt_photo_albums_v1 enable row level security;
revoke all on public.gt_photo_albums_v1 from public, anon, authenticated;
grant select on public.gt_photo_albums_v1 to anon, authenticated;
grant insert, update on public.gt_photo_albums_v1 to authenticated;
create policy gt_photo_albums_read on public.gt_photo_albums_v1 for select to anon, authenticated
  using (published or public.gt_is_platform_admin_v1());
create policy gt_photo_albums_insert on public.gt_photo_albums_v1 for insert to authenticated
  with check (public.gt_is_platform_admin_v1());
create policy gt_photo_albums_update on public.gt_photo_albums_v1 for update to authenticated
  using (public.gt_is_platform_admin_v1()) with check (public.gt_is_platform_admin_v1());

-- Cover images go to the public site-assets bucket under photo-albums/
create policy gt_photo_album_cover_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'gt-site-assets' and name ~ '^photo-albums/[0-9a-f-]{36}\.(jpg|png|webp)$' and (select public.gt_is_platform_admin_v1()));
