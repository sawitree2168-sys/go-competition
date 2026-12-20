-- ระบบอัตโนมัติ + ย้อนกลับได้ (ครูเล็กสั่ง 20 ธ.ค. 2569: คนเยอะ ดูแลไม่ทั่วถึง ให้ระบบเดินเอง เข้ามาเฉพาะตอนมีปัญหา และกดย้อนกลับได้)
-- 1) ครูใหม่อนุมัติเองเมื่อครบ 3 วัน  2) สถาบันที่ไม่มีเจ้าของ ตั้งครูคนแรกที่อนุมัติแล้วเป็นเจ้าของ
-- 3) ทุกอย่างที่เกิดกับครู/สถาบัน/การรีเซ็ตรหัส ถูกบันทึกและย้อนกลับได้ 30 วัน

create table if not exists gt_private.auto_log_v1 (
  id bigint generated always as identity primary key, at timestamptz not null default now(),
  kind text not null check (kind in ('join','approve','owner','role','remove','rename','new_academy','reset','swap','claim')),
  academy_id uuid, user_id uuid, actor uuid, old jsonb, new jsonb, undone_at timestamptz, undone_by uuid);
create index if not exists auto_log_v1_at on gt_private.auto_log_v1 (at desc);
create index if not exists auto_log_v1_actor on gt_private.auto_log_v1 (actor, kind, at);
alter table gt_private.auto_log_v1 enable row level security;
revoke all on gt_private.auto_log_v1 from public, anon, authenticated;
alter table gt_private.academy_staff_verified_v1 add column if not exists state text not null default 'ok' check (state in ('ok','blocked'));

create or replace function gt_private.academy_staff_trusted_v1(p_academy uuid, p_user uuid, p_manager boolean default false) returns boolean
 language sql stable security definer set search_path = public, gt_private, pg_temp
as $$ select exists (select 1 from public.gt_academy_staff s join gt_private.academy_staff_verified_v1 v on v.academy_id = s.academy_id and v.user_id = s.user_id and v.state = 'ok'
  where s.academy_id = p_academy and s.user_id = p_user and s.status = 'active' and (s.role = 'manager' or (s.role = 'teacher' and not p_manager))) $$;

create or replace function gt_private.person_label_v1(p_user uuid) returns text
 language sql stable security definer set search_path = public, gt_private, pg_temp
as $$ select coalesce((select t.full_name from gt_athletes t where t.claimed_by = p_user limit 1), (select e.display_name from gt_private.easy_accounts_v1 e where e.user_id = p_user),
  (select coalesce(nullif(btrim(u.raw_user_meta_data->>'display_name'), ''), split_part(u.email, '@', 1)) from auth.users u where u.id = p_user), 'บัญชีที่ลบแล้ว') $$;

-- ---------- บันทึกทุกการเปลี่ยนแปลง ----------
create or replace function gt_private.auto_log_staff_v1() returns trigger
 language plpgsql security definer set search_path = public, gt_private, pg_temp
as $$ begin
  if current_setting('gt.quiet', true) = '1' then return null; end if;
  if tg_op = 'INSERT' then
    insert into gt_private.auto_log_v1 (kind, academy_id, user_id, actor, new) values ('join', new.academy_id, new.user_id, coalesce(auth.uid(), new.user_id), jsonb_build_object('role', new.role, 'status', new.status));
  elsif new.role is distinct from old.role or new.status is distinct from old.status then
    insert into gt_private.auto_log_v1 (kind, academy_id, user_id, actor, old, new)
    values (case when new.status = 'revoked' then 'remove' else 'role' end, new.academy_id, new.user_id, auth.uid(), jsonb_build_object('role', old.role, 'status', old.status), jsonb_build_object('role', new.role, 'status', new.status));
  end if;
  return null; end $$;
create or replace trigger gt_auto_log_staff_v1 after insert or update on public.gt_academy_staff for each row execute function gt_private.auto_log_staff_v1();

create or replace function gt_private.auto_log_academy_v1() returns trigger
 language plpgsql security definer set search_path = public, gt_private, pg_temp
as $$ begin
  if current_setting('gt.quiet', true) = '1' or auth.uid() is null or new.workspace_type = 'independent_coach' then return null; end if;
  if tg_op = 'INSERT' then insert into gt_private.auto_log_v1 (kind, academy_id, actor, new) values ('new_academy', new.id, auth.uid(), jsonb_build_object('name', new.name));
  elsif new.name is distinct from old.name then insert into gt_private.auto_log_v1 (kind, academy_id, actor, old, new) values ('rename', new.id, auth.uid(), jsonb_build_object('name', old.name), jsonb_build_object('name', new.name)); end if;
  return null; end $$;
create or replace trigger gt_auto_log_academy_v1 after insert or update of name on public.gt_academies for each row execute function gt_private.auto_log_academy_v1();

-- ---------- อนุมัติ / ระงับ ----------
create or replace function public.gt_academy_verify_staff_v1(p_academy uuid, p_user uuid, p_on boolean) returns jsonb
 language plpgsql security definer set search_path = public, gt_private, pg_temp
as $$
declare v_admin boolean := public.gt_is_platform_admin_v1();
begin
  if auth.uid() is null or not (coalesce(v_admin, false) or (auth.uid() <> p_user and gt_private.academy_staff_trusted_v1(p_academy, auth.uid()))) then return jsonb_build_object('ok', false, 'error', 'NOT_ALLOWED'); end if;
  if not exists (select 1 from gt_academy_staff where academy_id = p_academy and user_id = p_user and status = 'active') then return jsonb_build_object('ok', false, 'error', 'NOT_FOUND'); end if;
  -- ครูด้วยกันยกเลิกสิทธิ์ของเจ้าของไม่ได้
  if not coalesce(v_admin, false) and not p_on and exists (select 1 from gt_academy_staff where academy_id = p_academy and user_id = p_user and role = 'manager') then return jsonb_build_object('ok', false, 'error', 'NOT_ALLOWED'); end if;
  insert into gt_private.academy_staff_verified_v1 (academy_id, user_id, verified_by, state) values (p_academy, p_user, auth.uid(), case when p_on then 'ok' else 'blocked' end)
  on conflict (academy_id, user_id) do update set state = excluded.state, verified_by = excluded.verified_by, verified_at = now();
  if p_on then insert into gt_private.auto_log_v1 (kind, academy_id, user_id, actor) values ('approve', p_academy, p_user, auth.uid()); end if;
  return jsonb_build_object('ok', true);
end $$;

-- นักเรียนของสถาบันเดียวกันที่กดเป็นครูเอง ไม่อนุมัติอัตโนมัติ (กันเด็กรีเซ็ตรหัสเพื่อน)
create or replace function public.gt_academy_verified_staff_v1(p_academy uuid) returns jsonb
 language plpgsql stable security definer set search_path = public, gt_private, pg_temp
as $$ begin
  if auth.uid() is null or coalesce(gt_private.academy_role(p_academy), '') not in ('active', 'admin') then return jsonb_build_object('ok', false); end if;
  return jsonb_build_object('ok', true, 'can_verify', coalesce(public.gt_is_platform_admin_v1(), false) or gt_private.academy_staff_trusted_v1(p_academy, auth.uid()),
    'users', coalesce((select jsonb_agg(s.user_id) from gt_academy_staff s where s.academy_id = p_academy and s.status = 'active'
      and (gt_private.academy_staff_trusted_v1(p_academy, s.user_id) or exists (select 1 from gt_staff_members m where m.user_id = s.user_id and m.active and m.role in ('owner','admin')))), '[]'::jsonb));
end $$;

create or replace function gt_private.staff_is_student_v1(p_academy uuid, p_user uuid) returns boolean
 language sql stable security definer set search_path = public, gt_private, pg_temp
as $$ select exists (select 1 from gt_athletes t where t.claimed_by = p_user and (exists (select 1 from gt_academy_memberships m where m.academy_id = p_academy and m.athlete_id = t.id)
   or gt_private.norm_inst(t.school_name) = (select gt_private.norm_inst(a.name) from gt_academies a where a.id = p_academy))) $$;

create or replace function gt_private.auto_run_v1() returns void
 language plpgsql security definer set search_path = public, gt_private, pg_temp
as $$ begin
  perform set_config('gt.quiet', '1', true);
  with due as (select s.academy_id, s.user_id from gt_academy_staff s join gt_academies a on a.id = s.academy_id and a.status = 'active'
      where s.status = 'active' and s.created_at < now() - interval '3 days'
        and not exists (select 1 from gt_private.academy_staff_verified_v1 v where v.academy_id = s.academy_id and v.user_id = s.user_id)
        and not exists (select 1 from gt_staff_members m where m.user_id = s.user_id and m.active)
        and not gt_private.staff_is_student_v1(s.academy_id, s.user_id)),
  ins as (insert into gt_private.academy_staff_verified_v1 (academy_id, user_id) select academy_id, user_id from due on conflict do nothing returning academy_id, user_id)
  insert into gt_private.auto_log_v1 (kind, academy_id, user_id) select 'approve', academy_id, user_id from ins;
  with pick as (select distinct on (s.academy_id) s.academy_id, s.user_id from gt_academy_staff s join gt_academies a on a.id = s.academy_id and a.status = 'active' and a.workspace_type = 'academy'
      where s.role = 'teacher' and gt_private.academy_staff_trusted_v1(s.academy_id, s.user_id)
        and not exists (select 1 from gt_academy_staff o where o.academy_id = s.academy_id and o.role = 'manager' and o.status = 'active')
        and not exists (select 1 from gt_private.auto_log_v1 l where l.kind = 'owner' and l.academy_id = s.academy_id and l.undone_at is not null)
      order by s.academy_id, s.created_at),
  up as (update gt_academy_staff s set role = 'manager' from pick where s.academy_id = pick.academy_id and s.user_id = pick.user_id returning s.academy_id, s.user_id)
  insert into gt_private.auto_log_v1 (kind, academy_id, user_id, old, new) select 'owner', academy_id, user_id, '{"role":"teacher","status":"active"}', '{"role":"manager","status":"active"}' from up;
  -- รหัสเดิม (แบบเข้ารหัส) เก็บไว้ย้อนกลับได้ 30 วันเท่านั้น
  update gt_private.auto_log_v1 set old = null where kind = 'reset' and old is not null and at < now() - interval '30 days';
  perform set_config('gt.quiet', '', true);
end $$;

-- ---------- รีเซ็ตรหัส: จำรหัสเดิมไว้ย้อนกลับ และจำกัดวันละ 10 ครั้งต่อครู ----------
create or replace function gt_private.easy_reset_kind_v1(p_actor uuid, p_target uuid) returns text
 language sql stable security definer set search_path = public
as $$
  select e.kind from gt_private.easy_accounts_v1 e
  where e.user_id = p_target and p_actor <> p_target and e.kind not in ('owner')
    and (exists (select 1 from gt_staff_members s where s.user_id = p_actor and s.active and s.role in ('owner','admin'))
      or (e.kind = 'teacher' and exists (select 1 from gt_academy_staff t where t.user_id = e.user_id and t.status = 'active' and gt_private.academy_staff_trusted_v1(t.academy_id, p_actor)))
      or (e.kind = 'athlete' and exists (select 1 from gt_athletes a where a.claimed_by = e.user_id and (
            exists (select 1 from gt_teacher_athletes ta where ta.teacher_user_id = p_actor and ta.athlete_id = a.id and gt_private.academy_staff_trusted_v1(ta.academy_id, p_actor))
            or exists (select 1 from gt_academy_memberships am where am.athlete_id = a.id and gt_private.academy_staff_trusted_v1(am.academy_id, p_actor))))));
$$;
-- เรียกโดย Edge Function easy-login ก่อนรีเซ็ตจริงเท่านั้น
create or replace function public.gt_easy_can_reset_v1(p_actor uuid, p_target uuid) returns text
 language plpgsql volatile security definer set search_path = public, gt_private, pg_temp
as $$
declare k text := gt_private.easy_reset_kind_v1(p_actor, p_target);
begin
  if k is null then return null; end if;
  if not exists (select 1 from gt_staff_members s where s.user_id = p_actor and s.active and s.role in ('owner','admin'))
     and (select count(*) from gt_private.auto_log_v1 where kind = 'reset' and actor = p_actor and at > now() - interval '1 day') >= 10 then return null; end if;
  insert into gt_private.auto_log_v1 (kind, academy_id, user_id, actor, old)
  select 'reset', (select s.academy_id from gt_academy_staff s where s.user_id = p_actor and s.status = 'active' and exists (select 1 from gt_athletes a join gt_academy_memberships m on m.athlete_id = a.id where a.claimed_by = p_target and m.academy_id = s.academy_id) limit 1),
    p_target, p_actor, jsonb_build_object('hash', u.encrypted_password, 'using_default', e.using_default)
  from auth.users u left join gt_private.easy_accounts_v1 e on e.user_id = u.id where u.id = p_target;
  return k;
end $$;
create or replace function public.gt_my_resettable_people_v1(p_query text) returns jsonb
 language plpgsql stable security definer set search_path = public
as $$
declare me uuid := auth.uid(); q text := gt_private.easy_key(p_query);
begin
  if me is null then raise exception 'SIGN_IN' using errcode = '42501'; end if;
  if length(q) < 2 then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(x) from (
    select e.user_id, e.display_name as name, e.kind from gt_private.easy_accounts_v1 e
    where e.user_id <> me and gt_private.easy_key(e.display_name) like '%' || q || '%' and gt_private.easy_reset_kind_v1(me, e.user_id) is not null
    order by e.display_name limit 20) x), '[]'::jsonb);
end $$;

-- ---------- ย้อนกลับ ----------
create or replace function gt_private.auto_undo_one_v1(p_id bigint, p_by uuid, p_redo boolean) returns text
 language plpgsql security definer set search_path = public, gt_private, pg_temp
as $$
declare l gt_private.auto_log_v1%rowtype; v jsonb;
begin
  select * into l from gt_private.auto_log_v1 where id = p_id for update;
  if not found then return 'NOT_FOUND'; end if;
  if (l.undone_at is not null) <> p_redo then return 'ALREADY'; end if;
  if l.kind = 'claim' or (l.kind = 'reset' and p_redo) then return 'NO_UNDO'; end if;
  if l.kind = 'reset' and l.old->>'hash' is null then return 'TOO_OLD'; end if;
  if l.kind = 'rename' and exists (select 1 from gt_academies where name = (case when p_redo then l.new else l.old end)->>'name' and id <> l.academy_id) then return 'NAME_TAKEN'; end if;
  perform set_config('gt.quiet', '1', true);
  if l.kind = 'reset' then
    update auth.users set encrypted_password = l.old->>'hash', updated_at = now() where id = l.user_id;
    delete from auth.sessions where user_id = l.user_id;  -- คนที่เข้าด้วยรหัสที่ถูกรีเซ็ต หลุดออกทันที
    update gt_private.easy_accounts_v1 set using_default = coalesce((l.old->>'using_default')::boolean, using_default) where user_id = l.user_id;
    insert into gt_private.easy_audit_v1 (action, target, actor, note) values ('reset_undo', l.user_id, p_by, 'auto_log ' || l.id);
  elsif l.kind = 'approve' then
    insert into gt_private.academy_staff_verified_v1 (academy_id, user_id, verified_by, state) values (l.academy_id, l.user_id, p_by, case when p_redo then 'ok' else 'blocked' end)
    on conflict (academy_id, user_id) do update set state = excluded.state, verified_by = excluded.verified_by, verified_at = now();
  elsif l.kind in ('join', 'owner', 'role', 'remove') then
    v := case when p_redo then l.new else coalesce(l.old, '{"status":"revoked"}') end;
    update gt_academy_staff set role = coalesce(v->>'role', role), status = v->>'status' where academy_id = l.academy_id and user_id = l.user_id;
  elsif l.kind = 'rename' then
    v := case when p_redo then l.new else l.old end;
    update gt_academies set name = v->>'name' where id = l.academy_id;
  elsif l.kind = 'swap' then  -- user_id = เจ้าของใหม่, old.user_id = เจ้าของเดิม
    update gt_academy_staff set role = case when p_redo then 'manager' else 'teacher' end where academy_id = l.academy_id and user_id = l.user_id;
    update gt_academy_staff set role = case when p_redo then 'teacher' else 'manager' end where academy_id = l.academy_id and user_id = (l.old->>'user_id')::uuid and status = 'active';
  elsif l.kind = 'new_academy' then
    update gt_academies set status = case when p_redo then 'active' else 'archived' end where id = l.academy_id;
  end if;
  update gt_private.auto_log_v1 set undone_at = case when p_redo then null else now() end, undone_by = case when p_redo then null else p_by end where id = p_id;
  perform set_config('gt.quiet', '', true);
  return 'OK';
end $$;

create or replace function public.gt_auto_undo_v1(p_id bigint, p_redo boolean default false) returns jsonb
 language plpgsql security definer set search_path = public, gt_private, pg_temp
as $$
declare l gt_private.auto_log_v1%rowtype; r text;
begin
  select * into l from gt_private.auto_log_v1 where id = p_id;
  if auth.uid() is null or l.id is null or not (coalesce(public.gt_is_platform_admin_v1(), false)
     -- เจ้าของสถาบันย้อนได้เฉพาะเรื่องครูและการรีเซ็ตในสถาบันตัวเอง ไม่รวมเรื่องของตัวเองและของเจ้าของคนอื่น
     or (l.kind in ('join', 'approve', 'reset') and l.user_id <> auth.uid() and gt_private.academy_staff_trusted_v1(l.academy_id, auth.uid())
         and not exists (select 1 from gt_academy_staff s where s.academy_id = l.academy_id and s.user_id = l.user_id and s.role = 'manager' and s.status = 'active'))) then
    return jsonb_build_object('ok', false, 'error', 'NOT_ALLOWED'); end if;
  r := gt_private.auto_undo_one_v1(p_id, auth.uid(), p_redo);
  return jsonb_build_object('ok', r = 'OK', 'error', nullif(r, 'OK'));
end $$;

-- ระงับคนนี้: ออกจากทุกสถาบัน และย้อนรหัสทุกบัญชีที่เขารีเซ็ตใน 30 วัน
create or replace function public.gt_auto_stop_person_v1(p_user uuid) returns jsonb
 language plpgsql security definer set search_path = public, gt_private, pg_temp
as $$
declare r record; n int := 0; a int := 0;
begin
  perform gt_require_platform_admin_v1();
  if p_user = auth.uid() or exists (select 1 from gt_staff_members m where m.user_id = p_user and m.active and m.role in ('owner','admin')) then return jsonb_build_object('ok', false, 'error', 'NOT_ALLOWED'); end if;
  -- รหัสเดิมจริงคือของรายการแรกสุด จึงย้อนจากใหม่ไปเก่า
  for r in select id from gt_private.auto_log_v1 where kind = 'reset' and actor = p_user and undone_at is null and old is not null order by at desc loop
    if gt_private.auto_undo_one_v1(r.id, auth.uid(), false) = 'OK' then n := n + 1; end if;
  end loop;
  perform set_config('gt.quiet', '', true);
  update gt_academy_staff set status = 'revoked' where user_id = p_user and status <> 'revoked';  -- มีบันทึก ย้อนกลับได้
  get diagnostics a = row_count;
  return jsonb_build_object('ok', true, 'resets', n, 'academies', a);
end $$;

create or replace function gt_private.auto_attention_v1() returns jsonb
 language sql stable security definer set search_path = public, gt_private, pg_temp
as $$ select coalesce(jsonb_agg(jsonb_build_object('user_id', u, 'name', gt_private.person_label_v1(u), 'why', why, 'n', n, 'academy_id', ac, 'academy', (select name from gt_academies where id = ac))), '[]') from (
  select l.actor u, 'resets' why, count(*) n, null::uuid ac from gt_private.auto_log_v1 l where l.kind = 'reset' and l.undone_at is null and l.at > now() - interval '1 day'
    and not exists (select 1 from gt_staff_members m where m.user_id = l.actor and m.active) group by 1 having count(*) >= 5
  union all select l.user_id, 'joins', count(*), null from gt_private.auto_log_v1 l where l.kind = 'join' and l.undone_at is null and l.at > now() - interval '7 days'
    and not exists (select 1 from gt_staff_members m where m.user_id = l.user_id and m.active)
    and exists (select 1 from gt_academy_staff s where s.user_id = l.user_id and s.status = 'active') group by 1 having count(*) >= 3
  union all select l.user_id, 'claim', 1, l.academy_id from gt_private.auto_log_v1 l join gt_academy_staff s on s.academy_id = l.academy_id and s.user_id = l.user_id and s.status = 'active' and s.role = 'teacher'
    where l.kind = 'claim' and l.undone_at is null) z $$;
create or replace function public.gt_auto_attention_v1() returns jsonb
 language plpgsql stable security definer set search_path = public, gt_private, pg_temp
as $$ begin if not coalesce(public.gt_is_platform_admin_v1(), false) then return '[]'; end if; return gt_private.auto_attention_v1(); end $$;

-- p_academy = null: เจ้าของระบบเห็นทุกสถาบัน · ระบุสถาบัน: เจ้าของสถาบันนั้นที่อนุมัติแล้ว
create or replace function public.gt_auto_feed_v1(p_academy uuid default null, p_limit int default 20) returns jsonb
 language plpgsql stable security definer set search_path = public, gt_private, pg_temp
as $$
declare v_admin boolean := coalesce(public.gt_is_platform_admin_v1(), false);
begin
  if auth.uid() is null or not (v_admin or (p_academy is not null and gt_private.academy_staff_trusted_v1(p_academy, auth.uid()))) then return jsonb_build_object('ok', false); end if;
  return jsonb_build_object('ok', true,
    'attention', case when v_admin and p_academy is null then gt_private.auto_attention_v1() else '[]' end,
    'total', (select count(*) from gt_private.auto_log_v1 l where p_academy is null or (l.academy_id = p_academy and l.kind in ('join','approve','reset'))),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'at', l.at, 'kind', l.kind, 'academy', regexp_replace(a.name, ' · [0-9a-f]{8}$', ''), 'user_id', l.user_id,
        'name', case when l.user_id is not null then gt_private.person_label_v1(l.user_id) end, 'actor_id', l.actor, 'actor', case when l.actor is not null and l.actor is distinct from l.user_id then gt_private.person_label_v1(l.actor) end,
        'auto', l.actor is null, 'old', l.old - 'hash', 'new', l.new, 'undone', l.undone_at is not null,
        'can', case when l.kind = 'claim' then false when l.kind = 'reset' then l.undone_at is null and l.old ? 'hash' else true end) order by l.at desc, l.id desc)
      from (select * from gt_private.auto_log_v1 l where (p_academy is null or (l.academy_id = p_academy and l.kind in ('join','approve','reset')))
              and (l.kind <> 'reset' or l.at > now() - interval '1 minute' or exists (select 1 from gt_private.easy_audit_v1 u where u.action = 'reset_default' and u.target = l.user_id and u.actor = l.actor and u.at between l.at and l.at + interval '1 minute'))
            order by l.at desc, l.id desc limit least(greatest(p_limit, 1), 200)) l left join gt_academies a on a.id = l.academy_id), '[]'));
end $$;

create or replace function public.gt_platform_unverified_staff_v1() returns jsonb
 language plpgsql stable security definer set search_path = public, gt_private, pg_temp
as $$ begin
  perform gt_require_platform_admin_v1();
  return coalesce((select jsonb_agg(jsonb_build_object('academy_id', a.id, 'academy', regexp_replace(a.name, ' · [0-9a-f]{8}$', ''), 'user_id', s.user_id, 'role', s.role, 'solo', a.workspace_type = 'independent_coach', 'since', s.created_at,
      'name', gt_private.person_label_v1(s.user_id), 'auto_at', case when v.state is null and not gt_private.staff_is_student_v1(s.academy_id, s.user_id) then s.created_at + interval '3 days' end, 'blocked', v.state = 'blocked') order by s.created_at desc)
    from gt_academy_staff s join gt_academies a on a.id = s.academy_id and a.status = 'active' left join gt_private.academy_staff_verified_v1 v on v.academy_id = s.academy_id and v.user_id = s.user_id
    where s.status = 'active' and not gt_private.academy_staff_trusted_v1(s.academy_id, s.user_id)
      and not exists (select 1 from gt_staff_members m where m.user_id = s.user_id and m.active and m.role in ('owner','admin'))), '[]'::jsonb);
end $$;

-- ---------- เจ้าของกับครู ----------
-- กติกาครูเล็ก 20 ธ.ค. 2569 11:15: ต่างกันแค่ เจ้าของแก้โลโก้และชื่อสถาบันได้ (และโอนความเป็นเจ้าของ) ส่วนอื่นครูที่อนุมัติแล้วทำได้เหมือนกัน
create or replace function gt_private.academy_manages_v1(p_academy uuid) returns boolean
 language sql stable security definer set search_path = public, gt_private, pg_temp
as $$ select auth.uid() is not null and (coalesce(public.gt_is_platform_admin_v1(), false) or gt_private.academy_staff_trusted_v1(p_academy, auth.uid())
  or exists (select 1 from gt_academy_staff s where s.academy_id = p_academy and s.user_id = auth.uid() and s.role = 'manager' and s.status = 'active')) $$;

do $do$
declare f text; d text; n text;
  chk constant text := $r$(public\.gt_is_platform_admin_v1\(\)\s+or\s+)?exists\s*\(\s*select 1 from (public\.)?gt_academy_staff( s)?\s+where (s\.)?academy_id\s*=\s*p_academy and (s\.)?user_id\s*=\s*auth\.uid\(\) and (s\.)?role\s*=\s*'manager' and (s\.)?status\s*=\s*'active'\s*\)$r$;
begin
  foreach f in array array['gt_academy_roster_v2','gt_academy_add_teacher_v2','gt_academy_pending_staff_v3','gt_academy_review_staff_v3','gt_academy_assign_teacher_athletes_v1','gt_academy_team_v1'] loop
    select pg_get_functiondef(p.oid) into d from pg_proc p where p.proname = f and p.pronamespace = 'public'::regnamespace;
    n := regexp_replace(d, chk, 'gt_private.academy_manages_v1(p_academy)', 'i');
    if n = d and d not like '%academy_manages_v1%' then raise exception 'pattern not found in %', f; end if;
    if f = 'gt_academy_team_v1' and n not like '%can_owner%' then
      n := replace(n, $a$'can_manage', v_owner,$a$, $b$'can_manage', v_owner, 'can_owner', public.gt_is_platform_admin_v1() or exists (select 1 from gt_academy_staff where academy_id = p_academy and user_id = auth.uid() and role = 'manager' and status = 'active'),$b$);
      if n not like '%can_owner%' then raise exception 'can_owner not added'; end if;
    end if;
    execute n;
  end loop;
  -- เข้าร่วมสถาบันที่มีอยู่แล้ว เป็นครูเสมอ ตั้งตัวเองเป็นเจ้าของไม่ได้
  select pg_get_functiondef('public.gt_academy_join_v1(text,text)'::regprocedure) into d;
  n := replace(d, $a$case when v_new then 'manager' else p_role end$a$, $b$case when v_new then 'manager' else 'teacher' end$b$);
  if n = d and d not like $b$%else 'teacher' end%$b$ then raise exception 'join pattern'; end if;
  execute n;
end $do$;

create or replace function public.gt_academy_set_staff_role_v1(p_academy uuid, p_user uuid, p_role text) returns jsonb
 language plpgsql security definer set search_path = public, gt_private, pg_temp
as $$
declare v_cur text; v_owners int; v_owner boolean := coalesce(public.gt_is_platform_admin_v1(), false) or exists (select 1 from gt_academy_staff where academy_id = p_academy and user_id = auth.uid() and role = 'manager' and status = 'active');
begin
  if p_role not in ('manager', 'teacher', 'remove') then return jsonb_build_object('ok', false, 'error', 'ROLE'); end if;
  perform pg_advisory_xact_lock(hashtextextended(p_academy::text, 91));
  select role into v_cur from gt_academy_staff where academy_id = p_academy and user_id = p_user and status = 'active';
  -- ครูที่อนุมัติแล้วเอาครูคนอื่นออกได้ แต่แตะเจ้าของหรือเปลี่ยนสิทธิ์ไม่ได้
  if auth.uid() is null or not (v_owner or (p_role = 'remove' and coalesce(v_cur, '') = 'teacher' and gt_private.academy_manages_v1(p_academy))) then return jsonb_build_object('ok', false, 'error', 'NOT_ALLOWED'); end if;
  if v_cur is null then return jsonb_build_object('ok', false, 'error', 'NOT_FOUND'); end if;
  select count(*) into v_owners from gt_academy_staff where academy_id = p_academy and role = 'manager' and status = 'active';
  if v_cur = 'manager' and p_role <> 'manager' and v_owners <= 1 then return jsonb_build_object('ok', false, 'error', 'LAST_OWNER'); end if;
  if p_role = 'remove' then update gt_academy_staff set status = 'revoked', granted_by = auth.uid() where academy_id = p_academy and user_id = p_user;
  else update gt_academy_staff set role = p_role, granted_by = auth.uid() where academy_id = p_academy and user_id = p_user; end if;
  return jsonb_build_object('ok', true);
end $$;

-- สลับเจ้าของ: เจ้าของเดิมกลายเป็นครู ครูที่เลือกกลายเป็นเจ้าของ (บันทึกเป็น 1 รายการ ย้อนกลับได้)
create or replace function gt_private.academy_swap_v1(p_academy uuid, p_from uuid, p_to uuid, p_actor uuid) returns void
 language plpgsql security definer set search_path = public, gt_private, pg_temp
as $$ begin
  perform set_config('gt.quiet', '1', true);
  update gt_academy_staff set role = 'manager' where academy_id = p_academy and user_id = p_to;
  update gt_academy_staff set role = 'teacher' where academy_id = p_academy and user_id = p_from;
  insert into gt_private.academy_staff_verified_v1 (academy_id, user_id, verified_by) values (p_academy, p_to, p_actor) on conflict (academy_id, user_id) do update set state = 'ok';
  insert into gt_private.auto_log_v1 (kind, academy_id, user_id, actor, old) values ('swap', p_academy, p_to, p_actor, jsonb_build_object('user_id', p_from, 'name', case when p_from is not null then gt_private.person_label_v1(p_from) end));
  update gt_private.auto_log_v1 set undone_at = now(), undone_by = p_actor where kind = 'claim' and academy_id = p_academy and undone_at is null;
  perform set_config('gt.quiet', '', true);
end $$;
create or replace function public.gt_academy_swap_owner_v1(p_academy uuid, p_to uuid) returns jsonb
 language plpgsql security definer set search_path = public, gt_private, pg_temp
as $$
declare v_admin boolean := coalesce(public.gt_is_platform_admin_v1(), false); v_from uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_academy::text, 91));
  if exists (select 1 from gt_academy_staff where academy_id = p_academy and user_id = auth.uid() and role = 'manager' and status = 'active') and not v_admin then v_from := auth.uid();
  elsif not v_admin then return jsonb_build_object('ok', false, 'error', 'NOT_ALLOWED');
  else -- ผู้ดูแลระบบ: สลับกับเจ้าของที่เป็นคน (ไม่แตะบัญชีชื่อสถาบันและบัญชีผู้ดูแลระบบ)
    select s.user_id into v_from from gt_academy_staff s where s.academy_id = p_academy and s.role = 'manager' and s.status = 'active' and s.user_id <> p_to
      and not exists (select 1 from gt_private.easy_accounts_v1 e where e.user_id = s.user_id and e.kind = 'institution') and not exists (select 1 from gt_staff_members m where m.user_id = s.user_id and m.active) order by s.created_at limit 1;
  end if;
  if not exists (select 1 from gt_academy_staff where academy_id = p_academy and user_id = p_to and role = 'teacher' and status = 'active') then return jsonb_build_object('ok', false, 'error', 'NOT_FOUND'); end if;
  perform gt_private.academy_swap_v1(p_academy, v_from, p_to, auth.uid());
  return jsonb_build_object('ok', true);
end $$;
-- "ฉันเป็นเจ้าของ": ถ้าเจ้าของตอนนี้ระบบตั้งให้เอง สลับทันที · ถ้ามีคนตั้งไว้ ส่งให้ผู้ดูแลระบบดู
create or replace function public.gt_academy_claim_owner_v1(p_academy uuid) returns jsonb
 language plpgsql security definer set search_path = public, gt_private, pg_temp
as $$
declare v_from uuid; v_n int;
begin
  if auth.uid() is null or not gt_private.academy_staff_trusted_v1(p_academy, auth.uid()) or exists (select 1 from gt_academy_staff where academy_id = p_academy and user_id = auth.uid() and role = 'manager') then return jsonb_build_object('ok', false, 'error', 'NOT_ALLOWED'); end if;
  perform pg_advisory_xact_lock(hashtextextended(p_academy::text, 91));
  select count(*) into v_n from gt_academy_staff where academy_id = p_academy and role = 'manager' and status = 'active';
  select user_id into v_from from gt_academy_staff where academy_id = p_academy and role = 'manager' and status = 'active' limit 1;
  if v_n = 1 and (select l.kind = 'owner' and l.actor is null from gt_private.auto_log_v1 l where l.academy_id = p_academy and l.user_id = v_from and l.kind in ('owner', 'swap', 'role') and l.undone_at is null order by l.id desc limit 1)
     and not exists (select 1 from gt_private.auto_log_v1 l where l.academy_id = p_academy and l.kind = 'swap') then
    perform gt_private.academy_swap_v1(p_academy, v_from, auth.uid(), auth.uid());
    return jsonb_build_object('ok', true, 'status', 'swapped');
  end if;
  if not exists (select 1 from gt_private.auto_log_v1 where kind = 'claim' and academy_id = p_academy and user_id = auth.uid() and undone_at is null) then
    insert into gt_private.auto_log_v1 (kind, academy_id, user_id, actor) values ('claim', p_academy, auth.uid(), auth.uid()); end if;
  return jsonb_build_object('ok', true, 'status', 'asked');
end $$;
-- ผู้ดูแลระบบไม่สลับให้: ปิดคำขอ
create or replace function public.gt_academy_dismiss_claim_v1(p_academy uuid, p_user uuid) returns jsonb
 language plpgsql security definer set search_path = public, gt_private, pg_temp
as $$ begin
  perform gt_require_platform_admin_v1();
  update gt_private.auto_log_v1 set undone_at = now(), undone_by = auth.uid() where kind = 'claim' and academy_id = p_academy and user_id = p_user and undone_at is null;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function gt_private.academy_manages_v1(uuid), gt_private.academy_swap_v1(uuid, uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function public.gt_academy_swap_owner_v1(uuid, uuid), public.gt_academy_claim_owner_v1(uuid), public.gt_academy_dismiss_claim_v1(uuid, uuid) from public, anon;
grant execute on function public.gt_academy_swap_owner_v1(uuid, uuid), public.gt_academy_claim_owner_v1(uuid), public.gt_academy_dismiss_claim_v1(uuid, uuid) to authenticated;

revoke all on function gt_private.person_label_v1(uuid), gt_private.auto_log_staff_v1(), gt_private.auto_log_academy_v1(), gt_private.staff_is_student_v1(uuid, uuid), gt_private.auto_run_v1(), gt_private.easy_reset_kind_v1(uuid, uuid), gt_private.auto_undo_one_v1(bigint, uuid, boolean), gt_private.auto_attention_v1() from public, anon, authenticated;
revoke all on function public.gt_auto_undo_v1(bigint, boolean), public.gt_auto_stop_person_v1(uuid), public.gt_auto_attention_v1(), public.gt_auto_feed_v1(uuid, int) from public, anon;
grant execute on function public.gt_auto_undo_v1(bigint, boolean), public.gt_auto_stop_person_v1(uuid), public.gt_auto_attention_v1(), public.gt_auto_feed_v1(uuid, int) to authenticated;
revoke all on function public.gt_easy_can_reset_v1(uuid, uuid) from public, anon, authenticated;
grant execute on function public.gt_easy_can_reset_v1(uuid, uuid) to service_role;

-- รายการที่เกิดก่อนมีระบบนี้ ให้ย้อนกลับได้ด้วย
insert into gt_private.auto_log_v1 (at, kind, academy_id, user_id, actor, new)
select s.created_at, 'join', s.academy_id, s.user_id, s.user_id, jsonb_build_object('role', s.role, 'status', s.status) from gt_academy_staff s
where s.status = 'active' and not exists (select 1 from gt_private.auto_log_v1) and not exists (select 1 from gt_staff_members m where m.user_id = s.user_id and m.active);
insert into gt_private.auto_log_v1 (at, kind, academy_id, user_id, actor)
select v.verified_at, 'approve', v.academy_id, v.user_id, v.verified_by from gt_private.academy_staff_verified_v1 v
where v.verified_by is not null and not exists (select 1 from gt_private.auto_log_v1 where kind = 'approve');

create extension if not exists pg_cron;
select cron.schedule('gt-auto-system', '17 * * * *', 'select gt_private.auto_run_v1()');
