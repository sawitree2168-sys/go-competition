-- เชิญสถาบัน (20 Dec 2026): which institutions have no teacher account yet, what waits for their students, who was invited.
-- Platform admin only. The owner sends the messages herself; this only remembers it.
create table if not exists gt_private.academy_invites_v1 (
  academy_id uuid primary key references public.gt_academies(id) on delete cascade,
  status text not null check (status in ('invited', 'skip')),
  times int not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
alter table gt_private.academy_invites_v1 enable row level security;
revoke all on gt_private.academy_invites_v1 from public, anon, authenticated;

create or replace function public.gt_platform_mark_academy_invite_v1(p_academy uuid, p_status text)
returns jsonb language plpgsql security definer set search_path to 'public', 'gt_private', 'pg_temp' as $$
begin
  perform gt_require_platform_admin_v1();
  if p_status is null then delete from gt_private.academy_invites_v1 where academy_id = p_academy; return jsonb_build_object('ok', true); end if;
  if p_status not in ('invited', 'skip') or not exists (select 1 from gt_academies where id = p_academy) then return jsonb_build_object('ok', false, 'error', 'BAD_INPUT'); end if;
  insert into gt_private.academy_invites_v1 (academy_id, status, updated_by) values (p_academy, p_status, auth.uid())
  on conflict (academy_id) do update set times = case when excluded.status = 'invited' and academy_invites_v1.status = 'invited' then academy_invites_v1.times + 1 else 1 end,
    status = excluded.status, updated_at = now(), updated_by = auth.uid();
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.gt_platform_mark_academy_invite_v1(uuid, text) from public, anon;
grant execute on function public.gt_platform_mark_academy_invite_v1(uuid, text) to authenticated;

-- Same rules as gt_private.academy_students(uuid), for every institution in one pass (0.2 s instead of 57 s). Keep the two in step.
create or replace function gt_private.academy_students_all_v1()
returns table(academy_id uuid, athlete_id uuid) language sql stable security definer set search_path to 'public', 'gt_private', 'pg_temp' as $$
  with ac as materialized (select a.id, gt_private.norm_inst(a.name) n from gt_academies a where a.status = 'active' and a.workspace_type = 'academy'),
  src as materialized (
    select r.athlete_id, r.display_institution inst from gt_registrations r join gt_tournaments t on t.id = r.tournament_id and t.published where r.registration_status = 'confirmed'
    union select a.id, a.school_name from gt_athletes a
    union select x.athlete_id, h.institution from gt_private.history_institutions_v1() h join gt_private.history_athlete_person_v1() x on x.person_id = h.person_id
  ),
  names as materialized (select distinct inst from src where btrim(coalesce(inst, '')) <> ''),
  hit as materialized (select distinct names.inst, ac.id from names cross join lateral unnest(gt_private.institution_keys_v2(names.inst)) k join ac on ac.n = k)
  select hit.id, src.athlete_id from src join hit on hit.inst = src.inst
  union select m.academy_id, m.athlete_id from gt_academy_memberships m join ac on ac.id = m.academy_id where m.membership_status = 'verified'
  union select l.academy_id, l.athlete_id from gt_teacher_athletes l join ac on ac.id = l.academy_id
    where exists (select 1 from gt_academy_staff s where s.academy_id = l.academy_id and s.user_id = l.teacher_user_id and s.status = 'active')
$$;
revoke all on function gt_private.academy_students_all_v1() from public, anon, authenticated;

create or replace function public.gt_platform_academy_invites_v1()
returns jsonb language plpgsql stable security definer set search_path to 'public', 'gt_private', 'pg_temp' as $$
begin
  perform gt_require_platform_admin_v1();
  return (
    with ac as materialized (select a.id, a.name, gt_private.norm_inst(a.name) n from gt_academies a where a.status = 'active' and coalesce(a.workspace_type, 'academy') = 'academy'),
    st as materialized (select * from gt_private.academy_students_all_v1()),
    ev as materialized (select distinct st.academy_id, st.athlete_id, t.id tid, t.title, t.event_date
           from st join gt_registrations r on r.athlete_id = st.athlete_id and r.registration_status = 'confirmed'
           join gt_tournaments t on t.id = r.tournament_id and t.published and not t.pairing_preview),
    lt as materialized (select distinct on (academy_id) academy_id, tid, title, event_date from ev order by academy_id, event_date desc nulls last, title),
    kids as (select ev.academy_id, count(*)::int n from ev join lt on lt.academy_id = ev.academy_id and lt.tid = ev.tid group by 1),
    dl as materialized (select distinct tournament_id tid, athlete_id, detail->>'div' div, detail->>'grp' grp from gt_private.usage_events_v1
             where feature = 'cert_download' and detail->>'by' is distinct from 'institution'),
    snap as materialized (select s.*, exists (select 1 from dl where dl.tid = s.tid and dl.athlete_id = s.athlete_id and case when dl.div is not null then dl.div = s.div else dl.grp = s.grp end) done
             from (select c.tournament_id tid, c.division_id::text div, (e->>'a')::uuid athlete_id,
                     case when e->>'kind' = 'medal' or (e->>'kind' = 'placement' and (e->>'pos')::int <= 6) then 'award' else 'participation' end grp
                   from gt_private.cert_confirm_v2 c join gt_tournaments t on t.id = c.tournament_id and t.published and not t.pairing_preview and t.certificates_open
                   cross join lateral jsonb_array_elements(c.snapshot) e) s),
    cert as (select lt.academy_id, count(*)::int n, count(*) filter (where not snap.done)::int waiting
             from lt join st on st.academy_id = lt.academy_id join snap on snap.tid = lt.tid and snap.athlete_id = st.athlete_id group by 1),
    up as materialized (select u.id, u.raw_user_meta_data->>'display_name' name, u.email, u.email_confirmed_at is not null confirmed, u.created_at, gt_private.norm_inst(u.raw_user_meta_data->>'institution') n
             from auth.users u where u.raw_user_meta_data->>'member_role' = 'teacher' and btrim(coalesce(u.raw_user_meta_data->>'institution', '')) <> '')
    select coalesce(jsonb_agg(jsonb_build_object('id', ac.id, 'name', ac.name, 'kids', coalesce(k.n, 0), 'event', lt.title, 'event_date', lt.event_date,
        'certs', coalesce(c.n, 0), 'certs_waiting', coalesce(c.waiting, 0), 'invite', i.status, 'invite_times', i.times, 'invite_at', i.updated_at,
        'staff', coalesce((select jsonb_agg(jsonb_build_object('user_id', s.user_id, 'role', s.role, 'since', s.created_at,
                    'name', coalesce(nullif(btrim(u.raw_user_meta_data->>'full_name'), ''), nullif(btrim(u.raw_user_meta_data->>'display_name'), ''), split_part(u.email, '@', 1))) order by s.role, s.created_at)
                  from gt_academy_staff s join auth.users u on u.id = s.user_id where s.academy_id = ac.id and s.status = 'active'), '[]'::jsonb),
        -- signed up as a teacher of this institution but never finished
        'signups', coalesce((select jsonb_agg(jsonb_build_object('name', up.name, 'email', up.email, 'confirmed', up.confirmed, 'at', up.created_at) order by up.created_at desc)
                  from up where up.n = ac.n and not exists (select 1 from gt_academy_staff s where s.academy_id = ac.id and s.user_id = up.id)), '[]'::jsonb))
      order by coalesce(k.n, 0) desc, ac.name), '[]'::jsonb)
    from ac left join lt on lt.academy_id = ac.id left join kids k on k.academy_id = ac.id left join cert c on c.academy_id = ac.id
    left join gt_private.academy_invites_v1 i on i.academy_id = ac.id);
end $$;
revoke all on function public.gt_platform_academy_invites_v1() from public, anon;
grant execute on function public.gt_platform_academy_invites_v1() to authenticated;
