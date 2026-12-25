-- Supporter Rank (owner request, 26 Dec 2026). Applied 26 Dec 2026 with the owner's approval.
-- 1 baht = 1 XP, never expires. Only contributions an admin has confirmed count.
-- New tables and functions only: no existing table, result, rating or level is changed.
-- Starts closed (open = false): nobody can send a slip until the admin opens it and adds a QR.

create table if not exists public.gt_supporter_settings_v1 (
  id boolean primary key default true check (id),
  open boolean not null default false,
  qr_path text check (qr_path is null or qr_path ~ '^supporter-qr/[0-9a-f-]{36}\.(jpg|png|webp)$'),
  account_label text not null default '' check (length(account_label) <= 120),
  updated_at timestamptz not null default now(),
  updated_by uuid
);
insert into public.gt_supporter_settings_v1(id) values (true) on conflict (id) do nothing;

create table if not exists public.gt_supporters_v1 (
  user_id uuid primary key,
  display_name text not null check (length(trim(display_name)) between 1 and 80),
  anonymous boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.gt_supporter_gifts_v1 (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.gt_supporters_v1(user_id),
  amount integer not null check (amount between 1 and 1000000),
  confirmed_amount integer check (confirmed_amount between 1 and 1000000),
  slip_path text not null unique,
  slip_hash text not null check (slip_hash ~ '^[0-9a-f]{64}$'),
  status text not null default 'pending' check (status in ('pending','confirmed','rejected')),
  note text not null default '' check (length(note) <= 300),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid,
  check ((status = 'confirmed') = (confirmed_amount is not null))
);
create index if not exists gt_supporter_gifts_user_v1 on public.gt_supporter_gifts_v1(user_id, status);
create index if not exists gt_supporter_gifts_hash_v1 on public.gt_supporter_gifts_v1(slip_hash);

-- Every admin decision is kept, so it can be traced and undone.
create table if not exists gt_private.supporter_gift_log_v1 (
  id bigint generated always as identity primary key,
  gift_id uuid not null, action text not null, old_row jsonb not null,
  by_user uuid, at timestamptz not null default now()
);

alter table public.gt_supporter_settings_v1 enable row level security;
alter table public.gt_supporters_v1 enable row level security;
alter table public.gt_supporter_gifts_v1 enable row level security;
revoke all on public.gt_supporter_settings_v1, public.gt_supporters_v1, public.gt_supporter_gifts_v1 from public, anon, authenticated;
revoke all on gt_private.supporter_gift_log_v1 from public, anon, authenticated;

create or replace function gt_private.supporter_level_v1(p_total bigint) returns integer
language sql immutable set search_path = '' as $$
  select case when p_total >= 20000 then 8 when p_total >= 10000 then 7 when p_total >= 5000 then 6 when p_total >= 3000 then 5
              when p_total >= 1000 then 4 when p_total >= 500 then 3 when p_total >= 300 then 2 when p_total >= 100 then 1 else 0 end
$$;
create or replace function gt_private.supporter_total_v1(p_user uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(g.confirmed_amount), 0)::bigint from public.gt_supporter_gifts_v1 g where g.user_id = p_user and g.status = 'confirmed'
$$;
revoke all on function gt_private.supporter_level_v1(bigint), gt_private.supporter_total_v1(uuid) from public, anon, authenticated;

-- Public page: open or closed, and names with level (LV.2 up). Never amounts, never the QR, never user ids.
create or replace function public.gt_supporters_public_v1() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'open', coalesce((select s.open and s.qr_path is not null from public.gt_supporter_settings_v1 s), false),
    'supporters', coalesce((select jsonb_agg(jsonb_build_object('name', t.name, 'level', t.level) order by t.level desc, t.first_at, t.name) from (
      select case when p.anonymous then 'ไม่ประสงค์ออกนาม' else p.display_name end as name,
             gt_private.supporter_level_v1(sum(g.confirmed_amount)) as level, min(g.reviewed_at) as first_at
        from public.gt_supporters_v1 p join public.gt_supporter_gifts_v1 g on g.user_id = p.user_id and g.status = 'confirmed'
       group by p.user_id, p.anonymous, p.display_name having sum(g.confirmed_amount) >= 300
       order by 2 desc, 3 limit 500) t), '[]'::jsonb))
$$;

-- Badge on a public athlete profile: level only, and none when the supporter chose not to be named.
create or replace function public.gt_supporter_badge_v1(p_athlete uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select nullif(gt_private.supporter_level_v1(gt_private.supporter_total_v1(a.claimed_by)), 0)
    from public.gt_athletes a join public.gt_supporters_v1 p on p.user_id = a.claimed_by
   where a.id = p_athlete and not p.anonymous
$$;

create or replace function public.gt_my_supporter_v1() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u uuid := auth.uid(); s public.gt_supporter_settings_v1; p public.gt_supporters_v1;
begin
  if u is null then raise exception 'ต้องเข้าสู่ระบบก่อน'; end if;
  select * into s from public.gt_supporter_settings_v1;
  select * into p from public.gt_supporters_v1 where user_id = u;
  return jsonb_build_object('open', coalesce(s.open and s.qr_path is not null, false),
    'qr_path', case when s.open then s.qr_path end, 'account_label', case when s.open then s.account_label else '' end,
    'display_name', coalesce(p.display_name, (select a.full_name from public.gt_athletes a where a.claimed_by = u limit 1), ''),
    'anonymous', coalesce(p.anonymous, false), 'total', gt_private.supporter_total_v1(u),
    'gifts', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'amount', coalesce(g.confirmed_amount, g.amount), 'status', g.status, 'note', g.note, 'created_at', g.created_at) order by g.created_at desc)
                         from public.gt_supporter_gifts_v1 g where g.user_id = u), '[]'::jsonb));
end $$;

create or replace function public.gt_supporter_send_v1(p_amount integer, p_slip text, p_hash text, p_name text, p_anonymous boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); v_id uuid;
begin
  if u is null then raise exception 'ต้องเข้าสู่ระบบก่อน'; end if;
  if not exists (select 1 from public.gt_supporter_settings_v1 where open and qr_path is not null) then raise exception 'ยังไม่เปิดรับการสนับสนุน'; end if;
  if p_amount is null or p_amount not between 1 and 1000000 then raise exception 'จำนวนเงินไม่ถูกต้อง'; end if;
  if coalesce(trim(p_name), '') = '' or length(trim(p_name)) > 80 then raise exception 'กรุณาใส่ชื่อ (ไม่เกิน 80 ตัวอักษร)'; end if;
  if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' or p_slip is null or p_slip !~ ('^supporter/' || u::text || '/[0-9a-f-]{36}\.(jpg|png|webp)$')
     or not exists (select 1 from storage.objects o where o.bucket_id = 'gt-payment-slips' and o.name = p_slip) then raise exception 'ไม่พบไฟล์สลิป กรุณาแนบใหม่'; end if;
  insert into public.gt_supporters_v1(user_id, display_name, anonymous) values (u, trim(p_name), coalesce(p_anonymous, false))
    on conflict (user_id) do update set display_name = excluded.display_name, anonymous = excluded.anonymous, updated_at = now();
  perform 1 from public.gt_supporters_v1 where user_id = u for update;
  if exists (select 1 from public.gt_supporter_gifts_v1 where user_id = u and slip_hash = p_hash and status <> 'rejected') then raise exception 'สลิปนี้ส่งมาแล้ว ไม่ต้องส่งซ้ำ'; end if;
  if (select count(*) from public.gt_supporter_gifts_v1 where user_id = u and status = 'pending') >= 5 then raise exception 'มีสลิปรอตรวจ 5 รายการแล้ว กรุณารอการตรวจก่อน'; end if;
  insert into public.gt_supporter_gifts_v1(user_id, amount, slip_path, slip_hash) values (u, p_amount, p_slip, p_hash) returning id into v_id;
  return jsonb_build_object('id', v_id);
end $$;

create or replace function public.gt_supporter_set_name_v1(p_name text, p_anonymous boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'ต้องเข้าสู่ระบบก่อน'; end if;
  if coalesce(trim(p_name), '') = '' or length(trim(p_name)) > 80 then raise exception 'กรุณาใส่ชื่อ (ไม่เกิน 80 ตัวอักษร)'; end if;
  update public.gt_supporters_v1 set display_name = trim(p_name), anonymous = coalesce(p_anonymous, false), updated_at = now() where user_id = auth.uid();
end $$;

-- Admin (platform admin only) ------------------------------------------------
create or replace function public.gt_supporter_admin_v1() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce(public.gt_is_platform_admin_v1(), false) then raise exception 'เฉพาะผู้ดูแลระบบ'; end if;
  return jsonb_build_object(
    'settings', (select to_jsonb(s) - 'updated_by' - 'id' from public.gt_supporter_settings_v1 s),
    'gifts', coalesce((select jsonb_agg(to_jsonb(t) order by (t.status = 'pending') desc, t.created_at desc) from (
      select g.id, g.amount, g.confirmed_amount, g.slip_path, g.status, g.note, g.created_at, g.reviewed_at, p.display_name, p.anonymous,
             gt_private.supporter_total_v1(g.user_id) as total,
             exists (select 1 from public.gt_supporter_gifts_v1 d where d.slip_hash = g.slip_hash and d.id <> g.id) as same_slip
        from public.gt_supporter_gifts_v1 g join public.gt_supporters_v1 p on p.user_id = g.user_id
       order by (g.status = 'pending') desc, g.created_at desc limit 500) t), '[]'::jsonb));
end $$;

-- p_action: confirm (p_amount = money really received) | reject | undo (back to waiting)
create or replace function public.gt_supporter_review_v1(p_id uuid, p_action text, p_amount integer default null, p_note text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare g public.gt_supporter_gifts_v1;
begin
  if not coalesce(public.gt_is_platform_admin_v1(), false) then raise exception 'เฉพาะผู้ดูแลระบบ'; end if;
  select * into g from public.gt_supporter_gifts_v1 where id = p_id for update;
  if g.id is null then raise exception 'ไม่พบรายการ'; end if;
  if p_action is null or p_action not in ('confirm','reject','undo') then raise exception 'คำสั่งไม่ถูกต้อง'; end if;
  if p_action = 'undo' and g.status = 'pending' or p_action <> 'undo' and g.status <> 'pending' then raise exception 'รายการนี้มีการเปลี่ยนแปลงแล้ว กรุณาโหลดใหม่'; end if;
  if p_action = 'confirm' and (p_amount is null or p_amount not between 1 and 1000000) then raise exception 'กรุณาใส่ยอดที่เงินเข้าจริง'; end if;
  insert into gt_private.supporter_gift_log_v1(gift_id, action, old_row, by_user) values (g.id, p_action, to_jsonb(g), auth.uid());
  update public.gt_supporter_gifts_v1 set
    status = case p_action when 'confirm' then 'confirmed' when 'reject' then 'rejected' else 'pending' end,
    confirmed_amount = case when p_action = 'confirm' then p_amount end,
    note = case when p_action = 'undo' then '' else left(coalesce(p_note, ''), 300) end,
    reviewed_at = case when p_action <> 'undo' then now() end, reviewed_by = case when p_action <> 'undo' then auth.uid() end
   where id = p_id;
end $$;

create or replace function public.gt_supporter_settings_save_v1(p_open boolean, p_label text, p_qr text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(public.gt_is_platform_admin_v1(), false) then raise exception 'เฉพาะผู้ดูแลระบบ'; end if;
  if p_open and coalesce(p_qr, (select qr_path from public.gt_supporter_settings_v1)) is null then raise exception 'ต้องใส่รูป QR ก่อนเปิดรับ'; end if;
  update public.gt_supporter_settings_v1 set open = coalesce(p_open, false), account_label = left(trim(coalesce(p_label, '')), 120),
    qr_path = coalesce(p_qr, qr_path), updated_at = now(), updated_by = auth.uid() where id;
end $$;

-- Private files, in the existing private bucket gt-payment-slips: slips under supporter/{user}/, the QR under supporter-qr/.
create or replace function public.gt_can_view_supporter_file_v1(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and (coalesce(public.gt_is_platform_admin_v1(), false)
    or split_part(p_name, '/', 1) = 'supporter' and split_part(p_name, '/', 2) = auth.uid()::text
    or exists (select 1 from public.gt_supporter_settings_v1 s where s.open and s.qr_path = p_name))
$$;
drop policy if exists gt_supporter_file_read_v1 on storage.objects;
create policy gt_supporter_file_read_v1 on storage.objects for select to authenticated
  using (bucket_id = 'gt-payment-slips' and (name like 'supporter/%' or name like 'supporter-qr/%') and public.gt_can_view_supporter_file_v1(name));
drop policy if exists gt_supporter_slip_upload_v1 on storage.objects;
create policy gt_supporter_slip_upload_v1 on storage.objects for insert to authenticated
  with check (bucket_id = 'gt-payment-slips' and name ~ ('^supporter/' || (select auth.uid())::text || '/[0-9a-f-]{36}\.(jpg|png|webp)$'));
drop policy if exists gt_supporter_qr_upload_v1 on storage.objects;
create policy gt_supporter_qr_upload_v1 on storage.objects for insert to authenticated
  with check (bucket_id = 'gt-payment-slips' and name ~ '^supporter-qr/[0-9a-f-]{36}\.(jpg|png|webp)$' and (select public.gt_is_platform_admin_v1()));

revoke all on function public.gt_supporters_public_v1(), public.gt_supporter_badge_v1(uuid), public.gt_my_supporter_v1(), public.gt_supporter_send_v1(integer, text, text, text, boolean),
  public.gt_supporter_set_name_v1(text, boolean), public.gt_supporter_admin_v1(), public.gt_supporter_review_v1(uuid, text, integer, text), public.gt_supporter_settings_save_v1(boolean, text, text),
  public.gt_can_view_supporter_file_v1(text) from public, anon, authenticated;
grant execute on function public.gt_supporters_public_v1(), public.gt_supporter_badge_v1(uuid) to anon, authenticated;
grant execute on function public.gt_my_supporter_v1(), public.gt_supporter_send_v1(integer, text, text, text, boolean), public.gt_supporter_set_name_v1(text, boolean),
  public.gt_supporter_admin_v1(), public.gt_supporter_review_v1(uuid, text, integer, text), public.gt_supporter_settings_save_v1(boolean, text, text), public.gt_can_view_supporter_file_v1(text) to authenticated;
