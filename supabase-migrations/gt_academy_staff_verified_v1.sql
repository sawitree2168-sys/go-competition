-- รีเซ็ตรหัสผ่านของนักเรียน/ครู ได้เฉพาะเจ้าของหรือครูที่ได้รับอนุมัติแล้ว (ครูเล็กอนุมัติ 20 ธ.ค. 2569)
-- ครูใหม่ยังเข้าใช้ ดูผล และทำรายงานได้ทันทีเหมือนเดิม · ผู้อนุมัติ = แอดมินระบบ หรือเจ้าของสถาบันที่ได้รับอนุมัติแล้ว
create table if not exists gt_private.academy_staff_verified_v1 (
  academy_id uuid not null references public.gt_academies(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  verified_by uuid, verified_at timestamptz not null default now(),
  primary key (academy_id, user_id));
revoke all on gt_private.academy_staff_verified_v1 from public, anon, authenticated;
alter table gt_private.academy_staff_verified_v1 enable row level security;

-- บัญชีเจ้าของสถาบันที่เปิดด้วยรหัสที่แจกให้แล้ว นับว่าอนุมัติแล้ว (เฉพาะที่มีอยู่วันนี้)
insert into gt_private.academy_staff_verified_v1 (academy_id, user_id)
select s.academy_id, s.user_id from public.gt_academy_staff s join gt_private.easy_accounts_v1 e on e.user_id = s.user_id and e.kind = 'institution'
where s.role = 'manager' and s.status = 'active' on conflict do nothing;

create or replace function gt_private.academy_staff_trusted_v1(p_academy uuid, p_user uuid, p_manager boolean default false) returns boolean
 language sql stable security definer set search_path = public, gt_private, pg_temp
as $$ select exists (select 1 from public.gt_academy_staff s join gt_private.academy_staff_verified_v1 v on v.academy_id = s.academy_id and v.user_id = s.user_id
  where s.academy_id = p_academy and s.user_id = p_user and s.status = 'active' and (s.role = 'manager' or (s.role = 'teacher' and not p_manager))) $$;

-- เอาออกจากสถาบันแล้ว สิทธิ์ที่อนุมัติไว้หมดไปด้วย
create or replace function gt_private.academy_staff_unverify_v1() returns trigger
 language plpgsql security definer set search_path = public, gt_private, pg_temp
as $$ begin
  if tg_op = 'DELETE' or new.status <> 'active' then delete from gt_private.academy_staff_verified_v1 where academy_id = old.academy_id and user_id = old.user_id; end if;
  return null; end $$;
drop trigger if exists gt_academy_staff_unverify_v1 on public.gt_academy_staff;
create trigger gt_academy_staff_unverify_v1 after update or delete on public.gt_academy_staff for each row execute function gt_private.academy_staff_unverify_v1();

create or replace function public.gt_easy_can_reset_v1(p_actor uuid, p_target uuid) returns text
 language sql stable security definer set search_path = public
as $$
  select e.kind from gt_private.easy_accounts_v1 e
  where e.user_id = p_target and p_actor <> p_target and e.kind not in ('owner')
    and (exists (select 1 from gt_staff_members s where s.user_id = p_actor and s.active and s.role in ('owner','admin'))
      or (e.kind = 'teacher' and exists (select 1 from gt_academy_staff t where t.user_id = e.user_id and t.status = 'active' and gt_private.academy_staff_trusted_v1(t.academy_id, p_actor, true)))
      or (e.kind = 'athlete' and exists (select 1 from gt_athletes a where a.claimed_by = e.user_id and (
            exists (select 1 from gt_teacher_athletes ta where ta.teacher_user_id = p_actor and ta.athlete_id = a.id and gt_private.academy_staff_trusted_v1(ta.academy_id, p_actor))
            or exists (select 1 from gt_academy_memberships am where am.athlete_id = a.id and gt_private.academy_staff_trusted_v1(am.academy_id, p_actor))))));
$$;

create or replace function public.gt_my_resettable_people_v1(p_query text) returns jsonb
 language plpgsql stable security definer set search_path = public
as $$
declare me uuid := auth.uid(); q text := gt_private.easy_key(p_query);
begin
  if me is null then raise exception 'SIGN_IN' using errcode = '42501'; end if;
  if length(q) < 2 then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(x) from (
    select e.user_id, e.display_name as name, e.kind from gt_private.easy_accounts_v1 e
    where e.user_id <> me and gt_private.easy_key(e.display_name) like '%' || q || '%' and public.gt_easy_can_reset_v1(me, e.user_id) is not null
    order by e.display_name limit 20) x), '[]'::jsonb);
end $$;

-- ใครได้รับอนุมัติแล้วในสถาบันนี้ และฉันอนุมัติได้ไหม
create or replace function public.gt_academy_verified_staff_v1(p_academy uuid) returns jsonb
 language plpgsql stable security definer set search_path = public, gt_private, pg_temp
as $$ begin
  if auth.uid() is null or coalesce(gt_private.academy_role(p_academy), '') not in ('active', 'admin') then return jsonb_build_object('ok', false); end if;
  return jsonb_build_object('ok', true, 'can_verify', public.gt_is_platform_admin_v1() or gt_private.academy_staff_trusted_v1(p_academy, auth.uid(), true),
    'users', coalesce((select jsonb_agg(s.user_id) from gt_academy_staff s where s.academy_id = p_academy and s.status = 'active'
      and (gt_private.academy_staff_trusted_v1(p_academy, s.user_id) or exists (select 1 from gt_staff_members m where m.user_id = s.user_id and m.active and m.role in ('owner','admin')))), '[]'::jsonb));
end $$;

create or replace function public.gt_academy_verify_staff_v1(p_academy uuid, p_user uuid, p_on boolean) returns jsonb
 language plpgsql security definer set search_path = public, gt_private, pg_temp
as $$
declare v_admin boolean := public.gt_is_platform_admin_v1();
begin
  if auth.uid() is null or not (coalesce(v_admin, false) or (auth.uid() <> p_user and gt_private.academy_staff_trusted_v1(p_academy, auth.uid(), true))) then return jsonb_build_object('ok', false, 'error', 'NOT_ALLOWED'); end if;
  if not exists (select 1 from gt_academy_staff where academy_id = p_academy and user_id = p_user and status = 'active') then return jsonb_build_object('ok', false, 'error', 'NOT_FOUND'); end if;
  if p_on then insert into gt_private.academy_staff_verified_v1 (academy_id, user_id, verified_by) values (p_academy, p_user, auth.uid()) on conflict do nothing;
  else delete from gt_private.academy_staff_verified_v1 where academy_id = p_academy and user_id = p_user; end if;
  return jsonb_build_object('ok', true);
end $$;

-- หน้าเจ้าของระบบ: ครูและเจ้าของที่ยังไม่ได้รับอนุมัติ ทุกสถาบัน
create or replace function public.gt_platform_unverified_staff_v1() returns jsonb
 language plpgsql stable security definer set search_path = public, gt_private, pg_temp
as $$ begin
  perform gt_require_platform_admin_v1();
  return coalesce((select jsonb_agg(jsonb_build_object('academy_id', a.id, 'academy', regexp_replace(a.name, ' · [0-9a-f]{8}$', ''), 'user_id', s.user_id, 'role', s.role, 'solo', a.workspace_type = 'independent_coach', 'since', s.created_at,
      'name', coalesce(e.display_name, nullif(btrim(u.raw_user_meta_data->>'display_name'), ''), split_part(u.email, '@', 1)), 'athlete', t.full_name, 'go_id', t.go_id) order by s.created_at desc)
    from gt_academy_staff s join gt_academies a on a.id = s.academy_id and a.status = 'active' join auth.users u on u.id = s.user_id
    left join gt_private.easy_accounts_v1 e on e.user_id = s.user_id left join gt_athletes t on t.claimed_by = s.user_id
    where s.status = 'active' and not gt_private.academy_staff_trusted_v1(s.academy_id, s.user_id)
      and not exists (select 1 from gt_staff_members m where m.user_id = s.user_id and m.active and m.role in ('owner','admin'))), '[]'::jsonb);
end $$;
revoke all on function gt_private.academy_staff_trusted_v1(uuid, uuid, boolean), gt_private.academy_staff_unverify_v1() from public, anon, authenticated;
revoke all on function public.gt_academy_verified_staff_v1(uuid), public.gt_academy_verify_staff_v1(uuid, uuid, boolean), public.gt_platform_unverified_staff_v1() from public, anon;
grant execute on function public.gt_academy_verified_staff_v1(uuid), public.gt_academy_verify_staff_v1(uuid, uuid, boolean), public.gt_platform_unverified_staff_v1() to authenticated;
