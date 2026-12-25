-- Automatic slip checking (owner request, 26 Dec 2026): she cannot look at every slip herself.
-- The website server asks a slip-checking service (EasySlip) for the real transfer and reports it here with the server token.
-- Off until auto_confirm is switched on. Every automatic decision is logged and can be undone; an undone gift is never auto-decided again.
alter table public.gt_supporter_settings_v1 add column if not exists auto_confirm boolean not null default false;
alter table public.gt_supporter_gifts_v1 add column if not exists trans_ref text, add column if not exists transferred_at timestamptz,
  add column if not exists auto_result text, add column if not exists auto_checked_at timestamptz, add column if not exists auto_tries integer not null default 0;
create unique index if not exists gt_supporter_gifts_ref_v3 on public.gt_supporter_gifts_v1(trans_ref) where status = 'confirmed' and trans_ref is not null;

-- At most 10 slips a day per person (protects the checking quota).
create or replace function public.gt_supporter_send_guard_v1() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if gt_private.supporter_locked_v1(new.user_id) then raise exception 'กรุณาตั้งรหัสผ่านของตัวเองก่อน เพื่อความปลอดภัยของสลิป'; end if;
  if (select count(*) from public.gt_supporter_gifts_v1 g where g.user_id = new.user_id and g.created_at > now() - interval '1 day') >= 10 then raise exception 'วันนี้ส่งสลิปครบ 10 ครั้งแล้ว กรุณาส่งใหม่พรุ่งนี้'; end if;
  return new;
end $$;

-- Step 1: the server, acting for the signed-in owner (or an admin), reserves one check. Returns the slip path, or null when there is nothing to check.
create or replace function public.gt_supporter_auto_claim_v1(p_token text, p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v_path text;
begin
  if not coalesce(gt_private.sync_token_ok_v1(p_token), false) then raise exception 'not allowed'; end if;
  update public.gt_supporter_gifts_v1 g set auto_checked_at = now(), auto_tries = g.auto_tries + 1
   where g.id = p_id and g.status = 'pending' and g.auto_tries < 6 and (g.auto_checked_at is null or g.auto_checked_at < now() - interval '1 minute')
     and exists (select 1 from public.gt_supporter_settings_v1 s where s.auto_confirm)
     and not exists (select 1 from gt_private.supporter_gift_log_v1 l where l.gift_id = g.id and l.action = 'undo')
     and not gt_private.supporter_locked_v1(auth.uid()) and (g.user_id = auth.uid() or public.gt_is_platform_admin_v1())
   returning g.slip_path into v_path;
  return v_path;
end $$;

-- Step 2: what the checking service answered. p = {code: ok|not_found|wait|error, ref, amount, at, matched}
create or replace function public.gt_supporter_auto_result_v1(p_token text, p_id uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare g public.gt_supporter_gifts_v1; v_code text := p->>'code'; v_amount integer; v_at timestamptz; v_ref text; v_new text; v_note text := ''; v_why text;
begin
  if not coalesce(gt_private.sync_token_ok_v1(p_token), false) then raise exception 'not allowed'; end if;
  perform pg_advisory_xact_lock(hashtext('gt_supporter_auto'));
  select * into g from public.gt_supporter_gifts_v1 where id = p_id for update;
  if g.id is null or g.status <> 'pending' or g.auto_checked_at is null
     or not exists (select 1 from public.gt_supporter_settings_v1 s where s.auto_confirm)
     or exists (select 1 from gt_private.supporter_gift_log_v1 l where l.gift_id = g.id and l.action = 'undo') then
    return jsonb_build_object('status', g.status, 'note', g.note);
  end if;
  if v_code = 'ok' then
    v_ref := nullif(trim(p->>'ref'), ''); v_at := (p->>'at')::timestamptz;
    v_amount := case when (p->>'amount')::numeric between 0 and 1000000 then floor((p->>'amount')::numeric)::integer end;
    if v_ref is null or v_at is null or v_amount is null or v_amount < 1 then v_why := 'ข้อมูลจากบริการตรวจสลิปไม่ครบ';
    elsif not coalesce((p->>'matched')::boolean, false) then v_new := 'rejected'; v_note := 'บัญชีผู้รับในสลิปไม่ใช่บัญชีของเว็บ กรุณาตรวจว่าแนบสลิปถูกใบ';
    elsif exists (select 1 from public.gt_supporter_gifts_v1 d where d.trans_ref = v_ref and d.id <> g.id and d.status = 'confirmed') then v_new := 'rejected'; v_note := 'สลิปใบนี้เคยใช้แล้ว';
    elsif v_at < g.created_at - interval '3 days' or v_at > g.created_at + interval '1 day' then v_why := 'เป็นสลิปเก่าเกิน 3 วัน อาจเป็นเงินค่าอื่น';
    else v_new := 'confirmed'; end if;
  elsif v_code = 'not_found' then v_new := 'rejected'; v_note := 'ตรวจสลิปไม่พบ ถ้าเพิ่งโอน รอ 5 นาทีแล้วส่งใหม่ โดยใช้รูปสลิปเต็มใบที่เห็น QR ชัด';
  elsif v_code = 'wait' then v_why := 'ธนาคารยังไม่ยืนยันรายการ';
  else v_why := 'บริการตรวจสลิปขัดข้อง'; end if;
  if v_new is not null then
    insert into gt_private.supporter_gift_log_v1(gift_id, action, old_row) values (g.id, 'auto_' || v_new, to_jsonb(g));
  end if;
  update public.gt_supporter_gifts_v1 set status = coalesce(v_new, 'pending'), note = v_note, auto_result = coalesce(v_why, v_new),
    confirmed_amount = case when v_new = 'confirmed' then v_amount end, reviewed_at = case when v_new is not null then now() end,
    trans_ref = coalesce(v_ref, trans_ref), transferred_at = coalesce(v_at, transferred_at)
   where id = g.id;
  return jsonb_build_object('status', coalesce(v_new, 'pending'), 'note', v_note);
end $$;

create or replace function public.gt_supporter_set_auto_v1(p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not gt_private.supporter_admin_ok_v1() then raise exception 'เฉพาะผู้ดูแลระบบ'; end if;
  update public.gt_supporter_settings_v1 set auto_confirm = coalesce(p_on, false), updated_at = now(), updated_by = auth.uid() where id;
end $$;

create or replace function public.gt_supporter_admin_v1() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce(gt_private.supporter_admin_ok_v1(), false) then raise exception 'เฉพาะผู้ดูแลระบบ'; end if;
  return jsonb_build_object(
    'settings', (select to_jsonb(s) - 'updated_by' - 'id' from public.gt_supporter_settings_v1 s),
    'gifts', coalesce((select jsonb_agg(to_jsonb(t) order by (t.status = 'pending') desc, t.created_at desc) from (
      select g.id, g.amount, g.confirmed_amount, g.slip_path, g.status, g.note, g.created_at, g.reviewed_at, p.display_name, p.anonymous, g.auto_result, g.transferred_at,
             g.status <> 'pending' and g.reviewed_by is null as by_system,
             gt_private.supporter_total_v1(g.user_id) as total,
             exists (select 1 from public.gt_supporter_gifts_v1 d where d.id <> g.id and (d.slip_hash = g.slip_hash or d.trans_ref = g.trans_ref)) as same_slip
        from public.gt_supporter_gifts_v1 g join public.gt_supporters_v1 p on p.user_id = g.user_id
       order by (g.status = 'pending') desc, g.created_at desc limit 500) t), '[]'::jsonb));
end $$;

revoke all on function public.gt_supporter_auto_claim_v1(text, uuid), public.gt_supporter_auto_result_v1(text, uuid, jsonb), public.gt_supporter_set_auto_v1(boolean) from public, anon, authenticated;
grant execute on function public.gt_supporter_auto_claim_v1(text, uuid), public.gt_supporter_auto_result_v1(text, uuid, jsonb), public.gt_supporter_set_auto_v1(boolean) to authenticated;
