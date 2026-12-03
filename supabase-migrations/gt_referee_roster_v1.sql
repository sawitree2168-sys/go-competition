-- รายชื่อกรรมการรวมที่เดียว (มีบัญชี + แบบลิงก์) · เพิ่ม / ลบ / ผูกลิงก์เข้ากับบัญชี
-- • gt_staff_referee_roster_v1: ทุกแถวของงาน พร้อมชนิด (account | link) และบัญชีที่ชื่อตรงกัน (สำหรับปุ่ม "ผูกกับบัญชี")
-- • gt_staff_link_referee_account_v1: เปลี่ยนกรรมการแบบลิงก์ให้เป็นกรรมการจากบัญชี (โหมดกรรมการขึ้นในโปรไฟล์) แล้วยกเลิกลิงก์เดิม
-- ทั้งสองตัวเป็นส่วนผู้จัด → ถูกปฏิเสธระหว่างล็อกส่วนผู้จัด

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

create or replace function public.gt_staff_link_referee_account_v1(p_id uuid, p_user uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_t uuid; v_actor uuid;
begin
  perform gt_private.organizer_area_require_v1();
  select tournament_id into v_t from gt_referee_access where id = p_id and user_id is null and revoked_at is null;
  if v_t is null then raise exception 'ลิงก์นี้ถูกยกเลิกหรือผูกบัญชีแล้ว'; end if;
  v_actor := gt_require_tournament_staff_v1(v_t);
  perform public.gt_staff_set_event_role_v1(v_t, p_user, 'referee', true);
  update gt_referee_access set revoked_at = now() where id = p_id;
  insert into gt_match_audit_v1 (action, after, actor)
  values ('link_referee_account', jsonb_build_object('tournament', v_t, 'referee', p_id, 'user', p_user), v_actor);
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.gt_staff_referee_roster_v1(uuid), public.gt_staff_link_referee_account_v1(uuid, uuid) from public, anon;
grant execute on function public.gt_staff_referee_roster_v1(uuid), public.gt_staff_link_referee_account_v1(uuid, uuid) to authenticated;
