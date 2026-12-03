-- กรรมการ 2 แบบ: ได้ค่าตอบแทน (paid) / จิตอาสา (volunteer)
-- • ค่าเริ่มต้น = ได้ค่าตอบแทน (กรรมการเดิมทุกคนคงเดิม)
-- • จิตอาสา: ไม่ขึ้นในรายชื่อที่เลือกจ่ายค่าตอบแทน · เซิร์ฟเวอร์ไม่ให้สร้างรายการค่าตอบแทนกรรมการให้
-- • เปลี่ยนเป็นจิตอาสาไม่ได้ ถ้ายังมีรายการค่าตอบแทนที่ไม่ได้ยกเลิก (ต้องยกเลิกในหน้าเอกสารการรับเงินก่อน)

alter table public.gt_referee_access add column if not exists pay_type text not null default 'paid';
do $c$ begin
  if not exists (select 1 from pg_constraint where conname = 'gt_referee_access_pay_type_chk') then
    alter table public.gt_referee_access add constraint gt_referee_access_pay_type_chk check (pay_type in ('paid', 'volunteer'));
  end if;
end $c$;

create or replace function gt_private.referee_is_volunteer_v1(p_tournament uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from gt_referee_access r where r.tournament_id = p_tournament and r.user_id = p_user
                 and r.revoked_at is null and r.pay_type = 'volunteer')
     and not exists (select 1 from gt_referee_access r where r.tournament_id = p_tournament and r.user_id = p_user
                 and r.revoked_at is null and r.pay_type = 'paid')
$$;
revoke all on function gt_private.referee_is_volunteer_v1(uuid, uuid) from public, anon, authenticated;

create or replace function public.gt_staff_set_referee_pay_type_v1(p_id uuid, p_type text) returns jsonb
language plpgsql security definer set search_path = public, gt_private as $$
declare v_t uuid; v_user uuid; v_actor uuid;
begin
  perform gt_private.organizer_area_require_v1();
  if p_type not in ('paid', 'volunteer') then raise exception 'INVALID_PAY_TYPE'; end if;
  select tournament_id, user_id into v_t, v_user from gt_referee_access where id = p_id and revoked_at is null;
  if v_t is null then raise exception 'ไม่พบกรรมการคนนี้ (อาจถูกลบแล้ว)'; end if;
  v_actor := gt_require_tournament_staff_v1(v_t);
  if p_type = 'volunteer' and v_user is not null and exists (
       select 1 from gt_private.payout_items_v1 p where p.tournament_id = v_t and p.kind = 'referee'
         and p.recipient_user = v_user and p.cancelled_at is null) then
    raise exception 'กรรมการคนนี้มีรายการค่าตอบแทนอยู่แล้ว · ยกเลิกรายการในหน้า “เอกสารการรับเงิน” ก่อน แล้วค่อยเปลี่ยนเป็นจิตอาสา';
  end if;
  if v_user is not null then
    update gt_referee_access set pay_type = p_type where tournament_id = v_t and user_id = v_user and revoked_at is null;
  else
    update gt_referee_access set pay_type = p_type where id = p_id;
  end if;
  insert into gt_match_audit_v1 (action, after, actor)
  values ('set_referee_pay_type', jsonb_build_object('tournament', v_t, 'referee', p_id, 'user', v_user, 'pay_type', p_type), v_actor);
  return jsonb_build_object('ok', true, 'pay_type', p_type);
end $$;
revoke all on function public.gt_staff_set_referee_pay_type_v1(uuid, text) from public, anon;
grant execute on function public.gt_staff_set_referee_pay_type_v1(uuid, text) to authenticated;

-- กันสร้างรายการค่าตอบแทนกรรมการให้กรรมการจิตอาสา (ทุกเส้นทาง)
create or replace function gt_private.payout_no_volunteer_tg_v1() returns trigger
language plpgsql security definer set search_path = public, gt_private as $$
begin
  if new.kind = 'referee' and new.cancelled_at is null and new.recipient_user is not null
     and (tg_op = 'INSERT' or old.cancelled_at is not null or old.recipient_user is distinct from new.recipient_user)
     and gt_private.referee_is_volunteer_v1(new.tournament_id, new.recipient_user) then
    raise exception 'กรรมการคนนี้เป็นจิตอาสา (ไม่มีค่าตอบแทน) · เปลี่ยนเป็น “ได้ค่าตอบแทน” ที่หน้าจัดการกรรมการก่อน';
  end if;
  return new;
end $$;
drop trigger if exists payout_no_volunteer_v1 on gt_private.payout_items_v1;
create trigger payout_no_volunteer_v1 before insert or update on gt_private.payout_items_v1
  for each row execute function gt_private.payout_no_volunteer_tg_v1();

-- รายชื่อกรรมการ: เพิ่ม pay_type
create or replace function public.gt_staff_referee_roster_v1(p_tournament uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform gt_private.organizer_area_require_v1();
  perform gt_require_tournament_staff_v1(p_tournament);
  return coalesce((select jsonb_agg(x order by (x->>'active')::boolean desc, x->>'name') from (
    select jsonb_build_object(
      'id', r.id,
      'name', coalesce(e.display_name, r.referee_name),
      'kind', case when r.user_id is null then 'link' else 'account' end,
      'user_id', r.user_id,
      'pay_type', r.pay_type,
      'expires_at', r.expires_at,
      'revoked_at', r.revoked_at,
      'last_used_at', r.last_used_at,
      'created_at', r.created_at,
      'locked', r.failed_attempts >= 8,
      'active', r.revoked_at is null and r.expires_at > now(),
      'match', case when r.user_id is null and r.revoked_at is null and r.expires_at > now() then (
        select case when count(*) = 1 then jsonb_build_object('user_id', min(m.user_id::text), 'name', min(m.display_name)) end
        from gt_private.easy_accounts_v1 m
        where gt_private.easy_key(m.display_name) = gt_private.easy_key(r.referee_name)
          and not exists (select 1 from gt_referee_access y where y.tournament_id = p_tournament and y.user_id = m.user_id
                          and y.revoked_at is null and y.expires_at > now())) end) x
    from gt_referee_access r left join gt_private.easy_accounts_v1 e on e.user_id = r.user_id
    where r.tournament_id = p_tournament) q), '[]'::jsonb);
end $$;

-- ผูกลิงก์เข้ากับบัญชี: คงประเภทเดิม (จิตอาสา/ได้ค่าตอบแทน)
create or replace function public.gt_staff_link_referee_account_v1(p_id uuid, p_user uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_t uuid; v_actor uuid; v_type text;
begin
  perform gt_private.organizer_area_require_v1();
  select tournament_id, pay_type into v_t, v_type from gt_referee_access where id = p_id and user_id is null and revoked_at is null;
  if v_t is null then raise exception 'ลิงก์นี้ถูกยกเลิกหรือผูกบัญชีแล้ว'; end if;
  v_actor := gt_require_tournament_staff_v1(v_t);
  perform public.gt_staff_set_event_role_v1(v_t, p_user, 'referee', true);
  update gt_referee_access set pay_type = v_type where tournament_id = v_t and user_id = p_user and revoked_at is null;
  update gt_referee_access set revoked_at = now() where id = p_id;
  insert into gt_match_audit_v1 (action, after, actor)
  values ('link_referee_account', jsonb_build_object('tournament', v_t, 'referee', p_id, 'user', p_user), v_actor);
  return jsonb_build_object('ok', true);
end $$;

-- ผู้มีสิทธิ์รับค่าตอบแทน: ไม่รวมจิตอาสา + บอกจำนวนจิตอาสา
create or replace function public.gt_staff_payout_candidates_v1(p_tournament uuid) returns jsonb
language plpgsql stable security definer set search_path = public, gt_private as $$
begin
  perform gt_private.organizer_area_require_v1();
  if not gt_private.can_manage_payouts_v1(p_tournament) then return jsonb_build_object('ok', false, 'error', 'NOT_ALLOWED'); end if;
  return jsonb_build_object('ok', true,
    'referees', coalesce((select jsonb_agg(x order by x->>'name') from (
      select distinct on (r.user_id) jsonb_build_object('user_id', r.user_id,
        'name', coalesce((select a.full_name from gt_athletes a where a.claimed_by = r.user_id limit 1), (select e.display_name from gt_private.easy_accounts_v1 e where e.user_id = r.user_id), r.referee_name)) x
      from gt_referee_access r where r.tournament_id = p_tournament and r.user_id is not null and r.revoked_at is null
        and not gt_private.referee_is_volunteer_v1(p_tournament, r.user_id)) q), '[]'::jsonb),
    'volunteers', (select count(distinct r.user_id) from gt_referee_access r where r.tournament_id = p_tournament
        and r.user_id is not null and r.revoked_at is null and gt_private.referee_is_volunteer_v1(p_tournament, r.user_id)),
    'winners', coalesce((select jsonb_agg(jsonb_build_object('athlete_id', w.athlete_id, 'name', coalesce(a.full_name, w.name), 'go_id', a.go_id,
        'division', w.division, 'pool', w.pool, 'place', w.place, 'cash', w.cash, 'has_account', a.claimed_by is not null) order by w.division, w.pool nulls first, w.place)
      from gt_private.prize_winners_v1(p_tournament) w left join gt_athletes a on a.id = w.athlete_id where w.cash > 0), '[]'::jsonb),
    'title', (select title from gt_tournaments where id = p_tournament));
end $$;
