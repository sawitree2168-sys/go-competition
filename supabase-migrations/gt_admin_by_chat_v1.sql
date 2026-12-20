-- Owner request, 20 Dec 2026: two ways to administer, side by side.
--  1. manual: the admin signs in and uses /organizer/institutions (unchanged)
--  2. by chat: the owner tells Claude, which calls gt_private.admin_by_chat_v1 through the database connector
-- Both write to gt_private.auto_log_v1, so either way can undo the other. Not callable from the website.
alter table gt_private.auto_log_v1 add column if not exists via text default nullif(current_setting('gt.via', true), '');

create or replace function gt_private.auto_log_academy_v1() returns trigger
 language plpgsql security definer set search_path = public, gt_private, pg_temp
as $$ begin
  if current_setting('gt.quiet', true) = '1' or (auth.uid() is null and coalesce(current_setting('gt.via', true), '') = '') or new.workspace_type = 'independent_coach' then return null; end if;
  if tg_op = 'INSERT' then insert into gt_private.auto_log_v1 (kind, academy_id, actor, new) values ('new_academy', new.id, auth.uid(), jsonb_build_object('name', new.name));
  elsif new.name is distinct from old.name then insert into gt_private.auto_log_v1 (kind, academy_id, actor, old, new) values ('rename', new.id, auth.uid(), jsonb_build_object('name', old.name), jsonb_build_object('name', new.name)); end if;
  return null; end $$;

create or replace function gt_private.auto_stop_person_v1(p_user uuid, p_by uuid) returns jsonb
 language plpgsql security definer set search_path = public, gt_private, pg_temp
as $$
declare r record; n int := 0; a int := 0;
begin
  if p_user = p_by or exists (select 1 from gt_staff_members m where m.user_id = p_user and m.active and m.role in ('owner','admin')) then return jsonb_build_object('ok', false, 'error', 'NOT_ALLOWED'); end if;
  for r in select id from gt_private.auto_log_v1 where kind = 'reset' and actor = p_user and undone_at is null and old is not null order by at desc loop
    if gt_private.auto_undo_one_v1(r.id, p_by, false) = 'OK' then n := n + 1; end if;
  end loop;
  perform set_config('gt.quiet', '', true);
  update gt_academy_staff set status = 'revoked' where user_id = p_user and status <> 'revoked';
  get diagnostics a = row_count;
  return jsonb_build_object('ok', true, 'resets', n, 'academies', a);
end $$;
create or replace function public.gt_auto_stop_person_v1(p_user uuid) returns jsonb
 language plpgsql security definer set search_path = public, gt_private, pg_temp
as $$ begin
  perform gt_require_platform_admin_v1();
  return gt_private.auto_stop_person_v1(p_user, auth.uid());
end $$;

-- actions: status | find {q} | approve, block, remove, owner {academy,user} | rename {academy,name,expected} | undo, redo {id} | stop {user}
create or replace function gt_private.admin_by_chat_v1(p_action text, p jsonb default '{}') returns jsonb
 language plpgsql security definer set search_path = public, gt_private, pg_temp
as $$
declare ac uuid := (p->>'academy')::uuid; us uuid := (p->>'user')::uuid; q text := gt_private.easy_key(p->>'q'); v_from uuid; v_old text; v_name text; r text; s gt_academy_staff%rowtype;
begin
  if p_action = 'status' then
    return jsonb_build_object('attention', gt_private.auto_attention_v1(), 'recent', (select jsonb_agg(x) from (
      select l.id, l.at, l.kind, a.name academy, gt_private.person_label_v1(l.user_id) who, l.user_id, l.via, l.actor is null and l.via is null auto, l.undone_at is not null undone, l.old - 'hash' old, l.new
      from gt_private.auto_log_v1 l left join gt_academies a on a.id = l.academy_id order by l.at desc, l.id desc limit coalesce((p->>'limit')::int, 20)) x));
  elsif p_action = 'find' then
    if length(q) < 2 then return jsonb_build_object('ok', false, 'error', 'SHORT'); end if;
    return jsonb_build_object(
      'academies', (select jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'status', a.status, 'staff', (select jsonb_agg(jsonb_build_object('user', s2.user_id, 'name', gt_private.person_label_v1(s2.user_id), 'role', s2.role, 'status', s2.status, 'approved', gt_private.academy_staff_trusted_v1(a.id, s2.user_id))) from gt_academy_staff s2 where s2.academy_id = a.id)))
         from (select * from gt_academies where gt_private.easy_key(name) like '%' || q || '%' order by name limit 10) a),
      'people', (select jsonb_agg(jsonb_build_object('user', z.user_id, 'name', gt_private.person_label_v1(z.user_id), 'academy', a.name, 'academy_id', a.id, 'role', z.role, 'status', z.status)) from gt_academy_staff z join gt_academies a on a.id = z.academy_id where gt_private.easy_key(gt_private.person_label_v1(z.user_id)) like '%' || q || '%'));
  end if;
  perform set_config('gt.via', 'chat', true);
  if p_action in ('approve', 'block', 'remove', 'owner') then
    perform pg_advisory_xact_lock(hashtextextended(ac::text, 91));
    select * into s from gt_academy_staff where academy_id = ac and user_id = us and status = 'active';
    if not found then return jsonb_build_object('ok', false, 'error', 'NOT_FOUND'); end if;
    if p_action in ('approve', 'block') then
      insert into gt_private.academy_staff_verified_v1 (academy_id, user_id, state) values (ac, us, case when p_action = 'approve' then 'ok' else 'blocked' end)
      on conflict (academy_id, user_id) do update set state = excluded.state, verified_by = null, verified_at = now();
      if p_action = 'approve' then insert into gt_private.auto_log_v1 (kind, academy_id, user_id) values ('approve', ac, us); end if;
    elsif p_action = 'remove' then
      if s.role = 'manager' and (select count(*) from gt_academy_staff where academy_id = ac and role = 'manager' and status = 'active') <= 1 then return jsonb_build_object('ok', false, 'error', 'LAST_OWNER'); end if;
      update gt_academy_staff set status = 'revoked' where academy_id = ac and user_id = us;
    else
      if s.role = 'manager' then return jsonb_build_object('ok', false, 'error', 'ALREADY'); end if;
      select o.user_id into v_from from gt_academy_staff o where o.academy_id = ac and o.role = 'manager' and o.status = 'active'
        and not exists (select 1 from gt_private.easy_accounts_v1 e where e.user_id = o.user_id and e.kind = 'institution') and not exists (select 1 from gt_staff_members m where m.user_id = o.user_id and m.active) order by o.created_at limit 1;
      perform gt_private.academy_swap_v1(ac, v_from, us, null);
    end if;
  elsif p_action = 'rename' then
    v_name := regexp_replace(btrim(coalesce(p->>'name', '')), '[[:space:]]+', ' ', 'g');
    if char_length(v_name) not between 2 and 160 or gt_private.norm_inst(v_name) = '' then return jsonb_build_object('ok', false, 'error', 'BAD_NAME'); end if;
    select name into v_old from gt_academies where id = ac for update;
    if v_old is null or v_old is distinct from p->>'expected' then return jsonb_build_object('ok', false, 'error', 'NAME_CHANGED', 'now', v_old); end if;
    if exists (select 1 from gt_academies where name = v_name and id <> ac) then return jsonb_build_object('ok', false, 'error', 'NAME_TAKEN'); end if;
    update gt_academies set name = v_name where id = ac;
  elsif p_action in ('undo', 'redo') then
    r := gt_private.auto_undo_one_v1((p->>'id')::bigint, null, p_action = 'redo');
    return jsonb_build_object('ok', r = 'OK', 'error', nullif(r, 'OK'));
  elsif p_action = 'stop' then return gt_private.auto_stop_person_v1(us, null);
  else return jsonb_build_object('ok', false, 'error', 'ACTION'); end if;
  perform set_config('gt.via', '', true);
  return jsonb_build_object('ok', true, 'log', (select max(id) from gt_private.auto_log_v1 where via = 'chat' and at >= now()));
end $$;
revoke all on function gt_private.admin_by_chat_v1(text, jsonb), gt_private.auto_stop_person_v1(uuid, uuid) from public, anon, authenticated;

do $do$
declare d text := pg_get_functiondef('public.gt_auto_feed_v1(uuid,int)'::regprocedure); n text;
begin
  n := replace(d, $a$'auto', l.actor is null,$a$, $b$'auto', l.actor is null and l.via is null, 'via', l.via,$b$);
  if n = d and d not like '%l.via%' then raise exception 'feed pattern'; end if;
  execute n;
end $do$;
