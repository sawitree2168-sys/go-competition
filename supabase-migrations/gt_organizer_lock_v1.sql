-- ล็อกส่วนผู้จัด (organizer area lock)
-- • ผู้ใช้กด "ล็อกส่วนผู้จัด" หรือ "เข้าสู่หน้าจับคู่" → บันทึกสถานะล็อกฝั่งเซิร์ฟเวอร์ (ต่อบัญชี)
-- • ระหว่างล็อก: RPC ส่วนผู้จัด (ตั้งค่างาน การเงิน รางวัล/โอนเงิน เอกสารรับเงิน ใบประกาศ จัดการกรรมการ)
--   ถูกปฏิเสธด้วย ORGANIZER_LOCKED · ไฟล์สลิป/เอกสารการเงินของผู้จัดก็เปิดไม่ได้
--   หน้าจับคู่ ลงผล เช็คอิน ประกาศ ยังใช้งานได้ตามเดิม
-- • ปลดล็อก: ต้องยืนยันรหัสผ่านบัญชีใหม่ — เซิร์ฟเวอร์ตรวจว่า JWT มาจากการเข้าสู่ระบบด้วยรหัสผ่านภายใน 3 นาที (amr)
--   ไม่มีรหัสผ่านใดถูกเก็บหรือฝังในหน้าเว็บ

create table if not exists gt_private.organizer_lock_v1 (
  user_id uuid primary key,
  locked_at timestamptz,
  unlocked_at timestamptz,
  locked_from text check (locked_from is null or length(locked_from) <= 80)
);
revoke all on gt_private.organizer_lock_v1 from public, anon, authenticated;

create or replace function gt_private.organizer_locked_v1() returns boolean
language sql stable security definer set search_path = public, gt_private as $$
  select coalesce((select l.locked_at is not null and (l.unlocked_at is null or l.unlocked_at < l.locked_at)
                   from gt_private.organizer_lock_v1 l where l.user_id = auth.uid()), false)
$$;

create or replace function gt_private.organizer_area_require_v1() returns void
language plpgsql stable security definer set search_path = public, gt_private as $$
begin
  if gt_private.organizer_locked_v1() then
    raise exception 'ORGANIZER_LOCKED' using errcode = '42501', hint = 'ส่วนผู้จัดถูกล็อก ยืนยันรหัสผ่านเพื่อปลดล็อก';
  end if;
end $$;

create or replace function public.gt_organizer_lock_state_v1() returns jsonb
language sql stable security definer set search_path = public, gt_private, auth as $$
  select jsonb_build_object(
    'locked', gt_private.organizer_locked_v1(),
    'locked_at', (select locked_at from gt_private.organizer_lock_v1 where user_id = auth.uid()),
    'has_password', coalesce((select u.encrypted_password is not null and u.encrypted_password <> '' from auth.users u where u.id = auth.uid()), false))
$$;

create or replace function public.gt_organizer_lock_v1(p_from text default null) returns jsonb
language plpgsql security definer set search_path = public, gt_private as $$
begin
  if auth.uid() is null then raise exception 'ต้องเข้าสู่ระบบก่อน' using errcode = '42501'; end if;
  insert into gt_private.organizer_lock_v1 (user_id, locked_at, locked_from) values (auth.uid(), now(), left(p_from, 80))
  on conflict (user_id) do update set locked_at = now(), locked_from = left(p_from, 80);
  return jsonb_build_object('ok', true, 'locked', true);
end $$;

-- ปลดล็อกได้เฉพาะเมื่อ session นี้เพิ่งยืนยันด้วยรหัสผ่าน (signInWithPassword) ภายใน 180 วินาที
create or replace function public.gt_organizer_unlock_v1() returns jsonb
language plpgsql security definer set search_path = public, gt_private as $$
declare v_ts bigint;
begin
  if auth.uid() is null then raise exception 'ต้องเข้าสู่ระบบก่อน' using errcode = '42501'; end if;
  select max((x->>'timestamp')::bigint) into v_ts
  from jsonb_array_elements(case when jsonb_typeof(auth.jwt()->'amr') = 'array' then auth.jwt()->'amr' else '[]'::jsonb end) x
  where x->>'method' = 'password';
  if v_ts is null or v_ts < extract(epoch from now())::bigint - 180 then
    raise exception 'REAUTH_REQUIRED' using errcode = '42501', hint = 'กรุณากรอกรหัสผ่านอีกครั้ง';
  end if;
  insert into gt_private.organizer_lock_v1 (user_id, unlocked_at) values (auth.uid(), now())
  on conflict (user_id) do update set unlocked_at = now();
  return jsonb_build_object('ok', true, 'locked', false);
end $$;

revoke all on function gt_private.organizer_locked_v1(), gt_private.organizer_area_require_v1() from public, anon, authenticated;
revoke all on function public.gt_organizer_lock_state_v1(), public.gt_organizer_lock_v1(text), public.gt_organizer_unlock_v1() from public, anon;
grant execute on function public.gt_organizer_lock_state_v1(), public.gt_organizer_lock_v1(text), public.gt_organizer_unlock_v1() to authenticated;

-- ใส่ตัวตรวจล็อกไว้บรรทัดแรกของ RPC ส่วนผู้จัดทุกตัว (plpgsql)
do $inject$
declare f regprocedure; def text; fixed text;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prolang = (select oid from pg_language where lanname = 'plpgsql') and p.proname = any (array[
    'gt_staff_save_event_design_v1', 'gt_staff_set_registration_mode_v1', 'gt_staff_set_venue_v1', 'gt_staff_set_bye_sos_mode_v1',
    'gt_staff_payment_settings_v1', 'gt_staff_set_payment_v1', 'gt_staff_unconfirm_payment_v1',
    'gt_staff_change_policy_v1', 'gt_staff_set_change_policy_v1', 'gt_staff_list_requests_v1', 'gt_staff_decide_request_v1', 'gt_staff_refund_done_v1',
    'gt_staff_finance_v1', 'gt_staff_finance_save_v1', 'gt_staff_finance_delete_v1',
    'gt_staff_prize_setup_v1', 'gt_staff_set_prize_rule_v3', 'gt_staff_set_prizes_open_v1', 'gt_staff_prize_board_v1', 'gt_staff_mark_prize_v1',
    'gt_staff_payout_candidates_v1', 'gt_staff_payout_event_get_v2', 'gt_staff_payout_event_save_v2', 'gt_staff_payout_upsert_v1',
    'gt_staff_certificate_review_v2', 'gt_staff_certificate_confirm_v2', 'gt_staff_set_certificate_template_v1', 'gt_staff_set_certificates_v1',
    'gt_staff_create_referee_v1', 'gt_staff_list_referees_v1', 'gt_staff_revoke_referee_v1',
    'gt_staff_event_people_v1', 'gt_staff_people_search_v1', 'gt_staff_set_event_role_v1'])
  loop
    def := pg_get_functiondef(f);
    continue when position('organizer_area_require_v1' in def) > 0;
    fixed := regexp_replace(def, '\mbegin\M', 'begin perform gt_private.organizer_area_require_v1();', 'i');
    if fixed = def then raise exception 'no begin in %', f; end if;
    execute fixed;
  end loop;
end $inject$;

-- ตัวตรวจสิทธิ์การเงิน/เอกสารรับเงิน (ใช้ทั้ง RPC และไฟล์ใน storage) คืนค่า false ระหว่างล็อก
create or replace function gt_private.can_manage_payouts_v1(p_tournament uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and not gt_private.organizer_locked_v1() and (gt_is_platform_admin_v1()
    or exists (select 1 from gt_tournaments t join gt_organizers o on o.id = t.organizer_id and o.status = 'active'
               join gt_organizer_members m on m.organizer_id = o.id and m.user_id = auth.uid() and m.active where t.id = p_tournament))
$$;

create or replace function gt_private.finance_can_v1(p_tournament uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and not gt_private.organizer_locked_v1() and (
    gt_is_platform_admin_v1()
    or exists (select 1 from gt_tournaments t
               join gt_organizers o on o.id = t.organizer_id and o.status = 'active'
               join gt_organizer_members m on m.organizer_id = o.id and m.user_id = auth.uid() and m.active
               where t.id = p_tournament))
$$;

-- สลิปเงินรางวัล: ฝั่งผู้จัดเปิดไม่ได้ระหว่างล็อก (นักกีฬาเจ้าของยังเปิดของตัวเองได้)
create or replace function public.gt_can_view_prize_file_v1(p_name text) returns boolean
language sql stable security definer set search_path = public, gt_private as $$
  select auth.uid() is not null and (
    exists (select 1 from gt_prize_status_v1 st join gt_divisions d on d.id = st.division_id join gt_athletes a on a.id = st.athlete_id
            where (st.slip_path = p_name or st.proof_path = p_name)
              and (a.claimed_by = auth.uid() or (gt_can_manage_tournament_v1(d.tournament_id) and not gt_private.organizer_locked_v1())))
    or exists (select 1 from gt_private.athlete_payout_v1 p
               join gt_registrations r on r.athlete_id = p.athlete_id
               join gt_prize_rules_v1 ru on ru.division_id = r.division_id and ru.cash > 0
               join gt_divisions d on d.id = r.division_id
               where p.qr_path = p_name and gt_can_manage_tournament_v1(d.tournament_id) and not gt_private.organizer_locked_v1()))
$$;
