-- 20 Dec 2026: an account that still signs in with a shared default password cannot reset other people's passwords
-- until it sets its own. Platform admins are exempt. Nothing else changes for these accounts.
create or replace function gt_private.easy_reset_kind_v1(p_actor uuid, p_target uuid) returns text
 language sql stable security definer set search_path = public
as $$
  select e.kind from gt_private.easy_accounts_v1 e
  where e.user_id = p_target and p_actor <> p_target and e.kind not in ('owner')
    and (exists (select 1 from gt_staff_members s where s.user_id = p_actor and s.active and s.role in ('owner','admin'))
      or (not exists (select 1 from gt_private.easy_accounts_v1 d where d.user_id = p_actor and d.using_default) and (
        (e.kind = 'teacher' and exists (select 1 from gt_academy_staff t where t.user_id = e.user_id and t.status = 'active' and gt_private.academy_staff_trusted_v1(t.academy_id, p_actor)))
        or (e.kind = 'athlete' and exists (select 1 from gt_athletes a where a.claimed_by = e.user_id and (
            exists (select 1 from gt_teacher_athletes ta where ta.teacher_user_id = p_actor and ta.athlete_id = a.id and gt_private.academy_staff_trusted_v1(ta.academy_id, p_actor))
            or exists (select 1 from gt_academy_memberships am where am.athlete_id = a.id and gt_private.academy_staff_trusted_v1(am.academy_id, p_actor))))))));
$$;
