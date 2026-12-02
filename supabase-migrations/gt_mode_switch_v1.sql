-- Mode switcher ("สลับโหมด"): one account, several roles.
-- * gt_my_access_v1 now also tells the academy's own status (archived academies are not offered as a mode).
-- * Linking an account to an athlete profile that it does not own yet goes through a request that the
--   platform owner/admin approves. Matching is by exact GO ID only, never by a similar name, and an athlete
--   profile already linked to another account is never moved. Passwords are not touched.

create or replace function public.gt_my_access_v1()
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select jsonb_build_object(
    'user_id', auth.uid(),
    'platform_role', (select s.role from gt_staff_members s where s.user_id = auth.uid() and s.active and s.role = any (array['owner','admin']) limit 1),
    'organizers', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name, 'status', o.status, 'role', m.role) order by o.name)
                            from gt_organizer_members m join gt_organizers o on o.id = m.organizer_id
                            where m.user_id = auth.uid() and m.active), '[]'::jsonb),
    'academies', coalesce((select jsonb_agg(jsonb_build_object('id', ac.id, 'name', ac.name, 'status', s.status, 'role', s.role, 'academy_status', ac.status) order by ac.name)
                           from gt_academy_staff s join gt_academies ac on ac.id = s.academy_id
                           where s.user_id = auth.uid() and s.status in ('active', 'pending')), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'title', t.title, 'event_date', t.event_date, 'role', r.role) order by t.event_date desc)
                        from gt_event_roles_v1 r join gt_tournaments t on t.id = r.tournament_id where r.user_id = auth.uid()), '[]'::jsonb),
    'referee', coalesce((select jsonb_agg(jsonb_build_object('access_id', x.id, 'id', t.id, 'title', t.title, 'event_date', t.event_date) order by t.event_date desc)
                         from gt_referee_access x join gt_tournaments t on t.id = x.tournament_id
                         where x.user_id = auth.uid() and x.revoked_at is null and x.expires_at > now()), '[]'::jsonb),
    'easy', (select jsonb_build_object('kind', e.kind, 'name', e.display_name, 'using_default', e.using_default,
                                       'has_recovery', e.recovery_phone is not null and e.recovery_birth is not null)
             from gt_private.easy_accounts_v1 e where e.user_id = auth.uid()),
    'athlete', (select jsonb_build_object('id', a.id, 'go_id', a.go_id, 'name', a.full_name, 'rank', a.current_rank,
                  'has_profile', exists (select 1 from gt_registrations r join gt_tournaments t on t.id = r.tournament_id
                                         where r.athlete_id = a.id and t.published and r.registration_status in ('confirmed', 'withdrawn')))
                from gt_athletes a where a.claimed_by = auth.uid() and auth.uid() is not null limit 1));
$function$;

create table if not exists gt_private.athlete_link_requests_v1 (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  go_id text not null,
  athlete_name text not null,
  note text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  created_at timestamptz not null default now(),
  decided_by uuid references auth.users(id),
  decided_at timestamptz,
  decision_note text
);
create unique index if not exists athlete_link_one_pending_v1 on gt_private.athlete_link_requests_v1 (user_id) where status = 'pending';
alter table gt_private.athlete_link_requests_v1 enable row level security;

/** GO ID typed by a person → canonical "GO…" (spaces, dashes, lower case allowed). */
create or replace function gt_private.norm_go_id(p text) returns text
 language sql immutable as $$ select upper(regexp_replace(coalesce(p, ''), '[\s\-_.]', '', 'g')) $$;

/** Registry candidate for an exact GO ID: {go_id, full_name, source_rank, dan_number, user_id} or null. */
create or replace function gt_private.athlete_by_go_id_v1(p_go_id text) returns jsonb
 language plpgsql stable security definer set search_path to 'public', 'gt_private'
as $$
declare v_id text := gt_private.norm_go_id(p_go_id); who jsonb; cand jsonb;
begin
  if v_id !~ '^GO[0-9]{6,24}$' then return null; end if;
  who := public.gt_athlete_identify_v1(v_id);
  if who is null or who->>'kind' is distinct from 'go_id' or who->>'go_id' is distinct from v_id then return null; end if;
  select v into cand from jsonb_array_elements(public.gt_athlete_login_lookup_v1(who->>'full_name')) v where v->>'go_id' = v_id limit 1;
  return cand;
end $$;

/** Signed-in: who is this GO ID? Shows only name and level (already public in the athlete directory). */
create or replace function public.gt_athlete_link_lookup_v1(p_go_id text) returns jsonb
 language plpgsql stable security definer set search_path to 'public', 'gt_private'
as $$
declare c jsonb;
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'error', 'SIGNED_OUT'); end if;
  c := gt_private.athlete_by_go_id_v1(p_go_id);
  if c is null then return jsonb_build_object('ok', false, 'error', 'NOT_FOUND'); end if;
  return jsonb_build_object('ok', true, 'go_id', c->>'go_id', 'name', c->>'full_name', 'rank', nullif(c->>'source_rank', ''),
    'linked', c->>'user_id' is not null, 'mine', (c->>'user_id')::uuid is not distinct from auth.uid());
end $$;

/** My latest link request (or null). */
create or replace function public.gt_my_athlete_link_v1() returns jsonb
 language sql stable security definer set search_path to 'public', 'gt_private'
as $$
  select jsonb_build_object('id', r.id, 'go_id', r.go_id, 'name', r.athlete_name, 'status', r.status, 'created_at', r.created_at, 'decision_note', r.decision_note)
  from gt_private.athlete_link_requests_v1 r where r.user_id = auth.uid() order by r.created_at desc limit 1
$$;

/** Ask the admin to link this account to the athlete with this exact GO ID. */
create or replace function public.gt_athlete_link_request_v1(p_go_id text, p_note text default null) returns jsonb
 language plpgsql security definer set search_path to 'public', 'gt_private'
as $$
declare v_uid uuid := auth.uid(); c jsonb;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'error', 'SIGNED_OUT'); end if;
  if exists (select 1 from gt_athletes where claimed_by = v_uid) then return jsonb_build_object('ok', false, 'error', 'HAS_ATHLETE'); end if;
  if exists (select 1 from gt_private.athlete_link_requests_v1 where user_id = v_uid and status = 'pending') then return jsonb_build_object('ok', false, 'error', 'PENDING'); end if;
  c := gt_private.athlete_by_go_id_v1(p_go_id);
  if c is null then return jsonb_build_object('ok', false, 'error', 'NOT_FOUND'); end if;
  if c->>'user_id' is not null then return jsonb_build_object('ok', false, 'error', 'LINKED_ELSEWHERE'); end if;
  insert into gt_private.athlete_link_requests_v1 (user_id, go_id, athlete_name, note)
  values (v_uid, c->>'go_id', c->>'full_name', nullif(left(btrim(coalesce(p_note, '')), 300), ''));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.gt_athlete_link_cancel_v1() returns jsonb
 language sql security definer set search_path to 'public', 'gt_private'
as $$
  with u as (update gt_private.athlete_link_requests_v1 set status = 'cancelled', decided_at = now()
             where user_id = auth.uid() and status = 'pending' returning 1)
  select jsonb_build_object('ok', exists (select 1 from u))
$$;

/** Platform owner/admin: link requests (pending first). */
create or replace function public.gt_athlete_link_requests_v1(p_status text default 'pending') returns jsonb
 language plpgsql stable security definer set search_path to 'public', 'gt_private'
as $$
begin
  if not exists (select 1 from gt_staff_members s where s.user_id = auth.uid() and s.active and s.role in ('owner', 'admin')) then
    return jsonb_build_object('ok', false, 'error', 'NOT_ALLOWED');
  end if;
  return jsonb_build_object('ok', true, 'items', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', r.id, 'go_id', r.go_id, 'athlete_name', r.athlete_name, 'note', r.note, 'status', r.status, 'created_at', r.created_at,
      'decided_at', r.decided_at, 'decision_note', r.decision_note,
      'account_name', coalesce(e.display_name, case when u.email like '%.go-tournament.invalid' then null else u.email end, 'บัญชีไม่มีชื่อ'),
      'account_kind', e.kind,
      'account_roles', (select coalesce(jsonb_agg(distinct x), '[]'::jsonb) from (
          select 'สถาบัน: ' || ac.name x from gt_academy_staff s join gt_academies ac on ac.id = s.academy_id where s.user_id = r.user_id and s.status = 'active'
          union all select 'ผู้จัด: ' || o.name from gt_organizer_members m join gt_organizers o on o.id = m.organizer_id where m.user_id = r.user_id and m.active
          union all select 'กรรมการ: ' || t.title from gt_referee_access x join gt_tournaments t on t.id = x.tournament_id where x.user_id = r.user_id and x.revoked_at is null and x.expires_at > now()) q),
      'still_free', (gt_private.athlete_by_go_id_v1(r.go_id)->>'user_id') is null)
      order by (r.status = 'pending') desc, r.created_at desc)
    from gt_private.athlete_link_requests_v1 r
    join auth.users u on u.id = r.user_id
    left join gt_private.easy_accounts_v1 e on e.user_id = r.user_id
    where p_status = 'all' or r.status = p_status), '[]'::jsonb));
end $$;

/** Platform owner/admin approves (links) or rejects. Never moves a profile already linked elsewhere. */
create or replace function public.gt_athlete_link_decide_v1(p_id uuid, p_approve boolean, p_note text default null) returns jsonb
 language plpgsql security definer set search_path to 'public', 'gt_private'
as $$
declare r gt_private.athlete_link_requests_v1%rowtype; c jsonb; n int;
begin
  if not exists (select 1 from gt_staff_members s where s.user_id = auth.uid() and s.active and s.role in ('owner', 'admin')) then
    return jsonb_build_object('ok', false, 'error', 'NOT_ALLOWED');
  end if;
  select * into r from gt_private.athlete_link_requests_v1 where id = p_id for update;
  if not found or r.status <> 'pending' then return jsonb_build_object('ok', false, 'error', 'NOT_PENDING'); end if;
  if not p_approve then
    update gt_private.athlete_link_requests_v1 set status = 'rejected', decided_by = auth.uid(), decided_at = now(),
      decision_note = nullif(left(btrim(coalesce(p_note, '')), 300), '') where id = p_id;
    return jsonb_build_object('ok', true, 'status', 'rejected');
  end if;
  perform pg_advisory_xact_lock(hashtextextended(r.go_id, 0));
  if exists (select 1 from gt_athletes where claimed_by = r.user_id) then return jsonb_build_object('ok', false, 'error', 'HAS_ATHLETE'); end if;
  c := gt_private.athlete_by_go_id_v1(r.go_id);
  if c is null then return jsonb_build_object('ok', false, 'error', 'NOT_FOUND'); end if;
  if c->>'user_id' is not null then return jsonb_build_object('ok', false, 'error', 'LINKED_ELSEWHERE'); end if;
  insert into gt_athletes (go_id, full_name, current_rank, claimed_by, profile_public)
  values (r.go_id, c->>'full_name', nullif(c->>'source_rank', ''), r.user_id, false)
  on conflict (go_id) do update set claimed_by = excluded.claimed_by where gt_athletes.claimed_by is null;
  get diagnostics n = row_count;
  if n = 0 then return jsonb_build_object('ok', false, 'error', 'LINKED_ELSEWHERE'); end if;
  update gt_private.athlete_link_requests_v1 set status = 'approved', decided_by = auth.uid(), decided_at = now(),
    decision_note = nullif(left(btrim(coalesce(p_note, '')), 300), '') where id = p_id;
  return jsonb_build_object('ok', true, 'status', 'approved');
end $$;

revoke all on function public.gt_athlete_link_lookup_v1(text), public.gt_my_athlete_link_v1(), public.gt_athlete_link_request_v1(text, text),
  public.gt_athlete_link_cancel_v1(), public.gt_athlete_link_requests_v1(text), public.gt_athlete_link_decide_v1(uuid, boolean, text) from public, anon;
grant execute on function public.gt_athlete_link_lookup_v1(text), public.gt_my_athlete_link_v1(), public.gt_athlete_link_request_v1(text, text),
  public.gt_athlete_link_cancel_v1(), public.gt_athlete_link_requests_v1(text), public.gt_athlete_link_decide_v1(uuid, boolean, text) to authenticated;
revoke all on function gt_private.athlete_by_go_id_v1(text) from public, anon, authenticated;
