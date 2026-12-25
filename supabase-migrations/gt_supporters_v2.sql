-- Slip privacy (owner request, 26 Dec 2026): a slip shows a person's full name and bank details.
-- Only its signed-in owner and platform admins may open it. Many accounts still use a shared default password,
-- so such an account cannot send or see slips and amounts until it sets its own. The badge stays public.
create or replace function gt_private.supporter_locked_v1(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from gt_private.easy_accounts_v1 e where e.user_id = p_user and e.using_default)
$$;
revoke all on function gt_private.supporter_locked_v1(uuid) from public, anon, authenticated;

create or replace function public.gt_my_supporter_v1() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u uuid := auth.uid(); s public.gt_supporter_settings_v1; p public.gt_supporters_v1; v_locked boolean;
begin
  if u is null then raise exception 'ต้องเข้าสู่ระบบก่อน'; end if;
  v_locked := gt_private.supporter_locked_v1(u);
  select * into s from public.gt_supporter_settings_v1;
  select * into p from public.gt_supporters_v1 where user_id = u;
  return jsonb_build_object('open', coalesce(s.open and s.qr_path is not null, false), 'locked', v_locked,
    'qr_path', case when s.open and not v_locked then s.qr_path end, 'account_label', case when s.open and not v_locked then s.account_label else '' end,
    'display_name', case when v_locked then '' else coalesce(p.display_name, (select a.full_name from public.gt_athletes a where a.claimed_by = u limit 1), '') end,
    'anonymous', coalesce(p.anonymous, false), 'total', case when v_locked then 0 else gt_private.supporter_total_v1(u) end,
    'gifts', case when v_locked then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'amount', coalesce(g.confirmed_amount, g.amount), 'status', g.status, 'note', g.note, 'created_at', g.created_at, 'slip_path', g.slip_path) order by g.created_at desc)
                         from public.gt_supporter_gifts_v1 g where g.user_id = u), '[]'::jsonb) end);
end $$;

create or replace function public.gt_supporter_send_guard_v1() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if gt_private.supporter_locked_v1(new.user_id) then raise exception 'กรุณาตั้งรหัสผ่านของตัวเองก่อน เพื่อความปลอดภัยของสลิป'; end if;
  return new;
end $$;
revoke all on function public.gt_supporter_send_guard_v1() from public, anon, authenticated;
drop trigger if exists gt_supporter_send_guard_v1 on public.gt_supporter_gifts_v1;
create trigger gt_supporter_send_guard_v1 before insert on public.gt_supporter_gifts_v1 for each row execute function public.gt_supporter_send_guard_v1();

-- Same public badge for profiles opened from competition history (they are addressed by GO ID).
create or replace function public.gt_supporter_badge_by_go_v1(p_go_id text) returns integer
language sql stable security definer set search_path = '' as $$
  select public.gt_supporter_badge_v1(a.id) from public.gt_athletes a
   where a.claimed_by is not null and upper(btrim(a.go_id)) = upper(btrim(p_go_id)) order by a.created_at limit 1
$$;
revoke all on function public.gt_supporter_badge_by_go_v1(text) from public, anon, authenticated;
grant execute on function public.gt_supporter_badge_by_go_v1(text) to anon, authenticated;

-- Admin side: an admin account on the shared default password may not see slips, confirm money or change the QR.
create or replace function gt_private.supporter_admin_ok_v1() returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce(public.gt_is_platform_admin_v1(), false) then return false; end if;
  if gt_private.supporter_locked_v1(auth.uid()) then raise exception 'บัญชีแอดมินนี้ยังใช้รหัสเริ่มต้น กรุณาตั้งรหัสผ่านใหม่ก่อน จึงจะดูสลิปและรับเงินได้'; end if;
  return true;
end $$;
revoke all on function gt_private.supporter_admin_ok_v1() from public, anon, authenticated;
do $do$
declare f text; d text;
begin
  foreach f in array array['public.gt_supporter_admin_v1()','public.gt_supporter_review_v1(uuid,text,integer,text)','public.gt_supporter_settings_save_v1(boolean,text,text)'] loop
    d := pg_get_functiondef(f::regprocedure);
    if position('public.gt_is_platform_admin_v1()' in d) > 0 then execute replace(d, 'public.gt_is_platform_admin_v1()', 'gt_private.supporter_admin_ok_v1()');
    elsif position('gt_private.supporter_admin_ok_v1()' in d) = 0 then raise exception 'unexpected definition of %', f; end if;
  end loop;
end $do$;
create or replace function public.gt_can_view_supporter_file_v1(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and not gt_private.supporter_locked_v1(auth.uid()) and (coalesce(public.gt_is_platform_admin_v1(), false)
    or split_part(p_name, '/', 1) = 'supporter' and split_part(p_name, '/', 2) = auth.uid()::text
    or exists (select 1 from public.gt_supporter_settings_v1 s where s.open and s.qr_path = p_name))
$$;
-- Older bucket-wide policies cannot open supporter files past the rule above. Files of other systems are not affected.
drop policy if exists gt_supporter_file_only_v2 on storage.objects;
create policy gt_supporter_file_only_v2 on storage.objects as restrictive for select to authenticated
  using (bucket_id <> 'gt-payment-slips' or (name not like 'supporter/%' and name not like 'supporter-qr/%') or public.gt_can_view_supporter_file_v1(name));
