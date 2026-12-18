-- ONLINE MATCH CENTER + ELO ELIGIBILITY, backend V1 (Scope E/F/G/H, section 17.2). Guide: docs/ONLINE_CENTER_BACKEND_V1.md
-- NOT RUN ON PRODUCTION YET. Needs gt_live_match_status_v1.sql first.
-- Results stay in gt_matches, H2H stays as it is, the ELO formula is untouched. Safe to run twice.

-- ───────────── 1. Event type and the right to count for ELO (single source of truth) ─────────────
create table if not exists public.gt_event_policy_v1 (
  tournament_id uuid primary key references public.gt_tournaments(id) on delete cascade,
  venue_type text check (venue_type in ('online', 'onsite')),          -- null = not confirmed: ELO waits
  entry_type text check (entry_type in ('open', 'club')),              -- club = club / small / not open to everyone
  platform text check (platform in ('ogs', 'other')),
  elo_requested boolean,                                               -- the checkbox; null = default (open yes, club no)
  approval text check (approval in ('pending', 'approved', 'rejected')), -- only for club + checkbox on
  request_reason text, requested_by uuid, requested_at timestamptz,
  decision_note text, decided_by uuid, decided_at timestamptz,
  updated_at timestamptz not null default now(), updated_by uuid
);
create table if not exists public.gt_division_elo_v1 (                 -- only divisions that differ from the event
  division_id uuid primary key references public.gt_divisions(id) on delete cascade,
  elo_requested boolean not null
);
create table if not exists gt_private.event_policy_log_v1 (
  id bigint generated always as identity primary key,
  tournament_id uuid not null, action text not null, reason text,
  before jsonb, after jsonb, actor uuid, created_at timestamptz not null default now()
);
-- Events of the central history. tournament_id set = follow that event's policy above.
create table if not exists gt_private.history_event_policy_v1 (
  event_id text primary key,
  tournament_id uuid references public.gt_tournaments(id) on delete set null,
  venue_type text check (venue_type in ('online', 'onsite')),
  elo_allowed boolean, note text, decided_by uuid, decided_at timestamptz not null default now()
);

-- Helpers the platform admin appoints to approve special ELO requests. Nothing else: no publishing, no history, no other admin area.
create table if not exists gt_private.elo_approvers_v1 (
  user_id uuid primary key, added_by uuid, added_at timestamptz not null default now()
);
create or replace function gt_private.can_approve_elo_v1() returns boolean language sql stable security definer set search_path to 'public' as $$
  select auth.uid() is not null and (gt_is_platform_admin_v1() or exists (select 1 from gt_private.elo_approvers_v1 a where a.user_id = auth.uid()))
$$;

-- {status, reason}: status = rated | non_rated | pending | unconfirmed. Everything (badges, ELO) reads this.
create or replace function gt_private.elo_status_v1(p_tournament uuid, p_division uuid default null)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare p gt_event_policy_v1%rowtype; v_want boolean;
begin
  select * into p from gt_event_policy_v1 x where x.tournament_id = p_tournament;
  if p.venue_type = 'online' then return jsonb_build_object('status', 'non_rated', 'reason', 'online'); end if;
  if p.venue_type is null or p.entry_type is null then return jsonb_build_object('status', 'unconfirmed', 'reason', 'type_unknown'); end if;
  v_want := coalesce((select d.elo_requested from gt_division_elo_v1 d join gt_divisions v on v.id = d.division_id
                      where d.division_id = p_division and v.tournament_id = p_tournament), p.elo_requested, p.entry_type = 'open');
  if not v_want then
    return jsonb_build_object('status', 'non_rated', 'reason', case when p.entry_type = 'club' then 'club_default' else 'organizer_off' end);
  end if;
  if p.entry_type = 'open' then return jsonb_build_object('status', 'rated', 'reason', 'open'); end if;
  return case p.approval when 'approved' then jsonb_build_object('status', 'rated', 'reason', 'club_approved')
                         when 'rejected' then jsonb_build_object('status', 'non_rated', 'reason', 'club_rejected')
                         else jsonb_build_object('status', 'pending', 'reason', 'club_pending') end;
end $$;

create or replace function gt_private.elo_status_map_v1(p_tournament uuid)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object('event', gt_private.elo_status_v1(p_tournament)) ||
    coalesce((select jsonb_object_agg(d.id, gt_private.elo_status_v1(p_tournament, d.id)) from gt_divisions d where d.tournament_id = p_tournament), '{}'::jsonb)
$$;

create or replace function gt_private.history_event_online_v1(p_event text)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select coalesce((select h.venue_type = 'online' or p.venue_type = 'online' from gt_private.history_event_policy_v1 h
                   left join gt_event_policy_v1 p on p.tournament_id = h.tournament_id where h.event_id = p_event), false)
$$;

create or replace function gt_private.history_elo_status_v1(p_event text, p_division text)
returns text language plpgsql stable security definer set search_path to 'public' as $$
declare h gt_private.history_event_policy_v1%rowtype; v text[];
begin
  select * into h from gt_private.history_event_policy_v1 x where x.event_id = p_event;
  if not found then return 'unconfirmed'; end if;
  if gt_private.history_event_online_v1(p_event) then return 'non_rated'; end if;
  if h.tournament_id is null then return case when h.elo_allowed then 'rated' when not h.elo_allowed then 'non_rated' else 'unconfirmed' end; end if;
  select array_agg(distinct gt_private.elo_status_v1(d.tournament_id, d.id)->>'status') into v from gt_divisions d
   where d.tournament_id = h.tournament_id and regexp_replace(lower(d.name), '[[:space:]–-]', '', 'g') = regexp_replace(lower(p_division), '[[:space:]–-]', '', 'g');
  if v is null then -- division name differs: only safe when the whole event has one status
    select array_agg(distinct gt_private.elo_status_v1(d.tournament_id, d.id)->>'status') into v from gt_divisions d where d.tournament_id = h.tournament_id;
  end if;
  return case when cardinality(v) = 1 then v[1] else 'unconfirmed' end;
end $$;

-- ELO gate for every way in (recalculation, future import, publishing). Scores already published are not touched.
insert into gt_private.history_event_policy_v1 (event_id, elo_allowed, note)
  select distinct m.event_id, true, 'อยู่ในชุดคะแนน ELO ก่อนมีกติกานี้ (Scope E/F)' from gt_elo_internal.replay_matches m
  on conflict (event_id) do nothing;

create or replace function gt_private.elo_match_gate_v1() returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v text := gt_private.history_elo_status_v1(new.event_id, new.division);
begin
  if v <> 'rated' then raise exception 'ELO_NOT_ELIGIBLE' using detail = format('%s / %s: %s', new.event_id, new.division, v), errcode = '23514'; end if;
  return new;
end $$;
drop trigger if exists gt_elo_match_gate_v1 on gt_elo_internal.replay_matches;
create trigger gt_elo_match_gate_v1 before insert or update on gt_elo_internal.replay_matches for each row execute function gt_private.elo_match_gate_v1();

create or replace function gt_private.elo_publish_gate_v1() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if new.action = 'publish' and exists (select 1 from (select distinct m.event_id, m.division from gt_elo_internal.replay_matches m where m.run_id = new.run_id) x
      where gt_private.history_elo_status_v1(x.event_id, x.division) <> 'rated') then
    raise exception 'ELO_NOT_ELIGIBLE' using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists gt_elo_publish_gate_v1 on gt_elo_internal.publication_history;
create trigger gt_elo_publish_gate_v1 before insert on gt_elo_internal.publication_history for each row execute function gt_private.elo_publish_gate_v1();

-- People who signed up, to tell them when the status changes.
create or replace function gt_private.event_people_v1(p_tournament uuid, out n integer, out users uuid[], out go_ids text[])
language sql stable security definer set search_path to 'public' as $$
  with a as (select w.submitted_by u, w.athlete_id, lower(w.full_name) nm from gt_web_applications w where w.tournament_id = p_tournament and w.status <> 'rejected'
             union all select null, r.athlete_id, (select lower(x.full_name) from gt_athletes x where x.id = r.athlete_id) from gt_registrations r
                       where r.tournament_id = p_tournament and r.registration_status = 'confirmed')
  select count(distinct coalesce(a.athlete_id::text, a.nm))::int, array_remove(array_agg(distinct a.u), null), array_remove(array_agg(distinct t.go_id), null)
  from a left join gt_athletes t on t.id = a.athlete_id
$$;

create or replace function gt_private.event_policy_changed_v1(p_tournament uuid, p_before jsonb, p_after jsonb)
returns void language plpgsql security definer set search_path to 'public' as $$
declare t record; x record;
begin
  if (select bool_and(v.value->>'status' = 'unconfirmed') from jsonb_each(p_before) v) then return; end if; -- first time set
  select title, published into t from gt_tournaments where id = p_tournament;
  if not coalesce(t.published, false) then return; end if;
  select * into x from gt_private.event_people_v1(p_tournament);
  perform gt_private.notify_v1(x.users, x.go_ids, 'elo_status_changed', 'สถานะการเก็บคะแนน ELO เปลี่ยนแปลง',
    t.title || ' · ' || case p_after->'event'->>'status' when 'rated' then 'เก็บคะแนน ELO' when 'pending' then 'รออนุมัติการเก็บคะแนน ELO — ยังไม่ยืนยัน'
      when 'non_rated' then 'ไม่เก็บคะแนน ELO — บันทึกผลและสถิติเท่านั้น' else 'รอยืนยันสถานะ' end || ' · ตรวจสอบรุ่นของท่านในหน้ารายการ',
    '/tournaments/' || p_tournament, null);
end $$;

create or replace function public.gt_staff_event_policy_v1(p_tournament uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not gt_private.can_manage_payouts_v1(p_tournament) then raise exception 'ORGANIZER_ONLY' using errcode = '42501'; end if;
  return jsonb_build_object(
    'policy', (select to_jsonb(p) - 'requested_by' - 'decided_by' - 'updated_by' from gt_event_policy_v1 p where p.tournament_id = p_tournament),
    'division_overrides', coalesce((select jsonb_object_agg(e.division_id, e.elo_requested) from gt_division_elo_v1 e join gt_divisions d on d.id = e.division_id where d.tournament_id = p_tournament), '{}'::jsonb),
    'elo', gt_private.elo_status_map_v1(p_tournament),
    'applicants', (select x.n from gt_private.event_people_v1(p_tournament) x),
    'can_approve', gt_private.can_approve_elo_v1(),
    'log', coalesce((select jsonb_agg(jsonb_build_object('action', l.action, 'reason', l.reason, 'before', l.before, 'after', l.after, 'at', l.created_at) order by l.id desc)
                     from (select * from gt_private.event_policy_log_v1 z where z.tournament_id = p_tournament order by z.id desc limit 20) l), '[]'::jsonb));
end $$;

create or replace function public.gt_staff_set_event_policy_v1(p_tournament uuid, p jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  o gt_event_policy_v1%rowtype; v_before jsonb; v_after jsonb; v_people integer; v_admin boolean := gt_is_platform_admin_v1();
  v_venue text := nullif(p->>'venue_type', ''); v_entry text := nullif(p->>'entry_type', ''); v_platform text := nullif(p->>'platform', '');
  v_want boolean := (p->>'elo_requested')::boolean; v_div jsonb := coalesce(p->'divisions', '{}'::jsonb);
  v_reason text := nullif(btrim(p->>'reason'), ''); v_special boolean; v_appr text;
begin
  if not gt_private.can_manage_payouts_v1(p_tournament) then raise exception 'ORGANIZER_ONLY' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_tournament::text, 41));
  if v_venue not in ('online', 'onsite') or v_entry not in ('open', 'club') or v_platform not in ('ogs', 'other') or jsonb_typeof(v_div) <> 'object' then
    return jsonb_build_object('ok', false, 'error', 'INVALID');
  end if;
  if exists (select 1 from jsonb_each(v_div) x where jsonb_typeof(x.value) <> 'boolean' or not exists (select 1 from gt_divisions d where d.id::text = x.key and d.tournament_id = p_tournament)) then
    return jsonb_build_object('ok', false, 'error', 'INVALID_DIVISION');
  end if;
  if char_length(v_reason) > 500 then return jsonb_build_object('ok', false, 'error', 'TOO_LONG'); end if;
  if v_venue = 'online' then v_want := null; v_div := '{}'; v_platform := coalesce(v_platform, 'ogs'); else v_platform := null; end if; -- online never counts

  select * into o from gt_event_policy_v1 x where x.tournament_id = p_tournament;
  if o.venue_type is not null and v_venue is distinct from o.venue_type and not v_admin
     and exists (select 1 from gt_matches m where m.tournament_id = p_tournament and m.state in ('submitted', 'verified')) then
    return jsonb_build_object('ok', false, 'error', 'RESULTS_EXIST');
  end if;
  v_before := gt_private.elo_status_map_v1(p_tournament);
  v_special := v_venue = 'onsite' and v_entry = 'club' and (coalesce(v_want, false) or exists (select 1 from jsonb_each(v_div) x where x.value = 'true'::jsonb));
  if v_special then
    if o.approval in ('approved', 'pending') and o.venue_type = 'onsite' and o.entry_type = 'club' then v_appr := o.approval;
    elsif char_length(coalesce(v_reason, '')) < 5 then return jsonb_build_object('ok', false, 'error', 'REASON_REQUIRED');
    else v_appr := 'pending'; end if;
  end if;

  begin
    insert into gt_event_policy_v1 as e (tournament_id, venue_type, entry_type, platform, elo_requested, approval, request_reason, requested_by, requested_at, updated_at, updated_by)
    values (p_tournament, v_venue, v_entry, v_platform, v_want, v_appr, case when v_special then v_reason end, case when v_special then auth.uid() end, case when v_special then now() end, now(), auth.uid())
    on conflict (tournament_id) do update set venue_type = excluded.venue_type, entry_type = excluded.entry_type, platform = excluded.platform,
      elo_requested = excluded.elo_requested, approval = excluded.approval,
      request_reason = case when not v_special then null when o.approval is not distinct from v_appr then e.request_reason else excluded.request_reason end,
      requested_by = case when not v_special then null when o.approval is not distinct from v_appr then e.requested_by else excluded.requested_by end,
      requested_at = case when not v_special then null when o.approval is not distinct from v_appr then e.requested_at else excluded.requested_at end,
      decision_note = case when v_appr = 'approved' then e.decision_note end, decided_by = case when v_appr = 'approved' then e.decided_by end,
      decided_at = case when v_appr = 'approved' then e.decided_at end, updated_at = now(), updated_by = auth.uid();
    delete from gt_division_elo_v1 x using gt_divisions d where d.id = x.division_id and d.tournament_id = p_tournament;
    insert into gt_division_elo_v1 (division_id, elo_requested) select x.key::uuid, x.value::boolean from jsonb_each(v_div) x;
    v_after := gt_private.elo_status_map_v1(p_tournament);
    if v_after is distinct from v_before then
      -- already in the published scores: only the platform admin, with a reason; scores are never recalculated here
      if exists (select 1 from gt_private.history_event_policy_v1 h join gt_elo_internal.replay_matches m on m.event_id = h.event_id
                 where h.tournament_id = p_tournament and m.run_id = (select q.run_id from gt_elo_internal.publication_history q order by q.id desc limit 1))
         and (not v_admin or char_length(coalesce(v_reason, '')) < 5) then raise exception 'ELO_ALREADY_PUBLISHED'; end if;
      select x.n into v_people from gt_private.event_people_v1(p_tournament) x;
      if v_people > 0 and not coalesce((p->>'confirm')::boolean, false) then raise exception 'CONFIRM_REQUIRED'; end if;
    end if;
  exception when raise_exception then
    return jsonb_build_object('ok', false, 'error', sqlerrm, 'applicants', v_people, 'before', v_before, 'after', v_after);
  end;
  insert into gt_private.event_policy_log_v1 (tournament_id, action, reason, before, after, actor)
  values (p_tournament, 'set', v_reason, v_before, v_after || jsonb_build_object('input', p - 'reason' - 'confirm'), auth.uid());
  if v_after is distinct from v_before then perform gt_private.event_policy_changed_v1(p_tournament, v_before, v_after); end if;
  return jsonb_build_object('ok', true, 'elo', v_after, 'approval', v_appr);
end $$;

create or replace function public.gt_admin_elo_approvers_v1()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform gt_private.elo_admin_guard_v1();
  return coalesce((select jsonb_agg(jsonb_build_object('user_id', a.user_id, 'name', coalesce(e.display_name, '?'), 'added_at', a.added_at) order by a.added_at)
                   from gt_private.elo_approvers_v1 a left join gt_private.easy_accounts_v1 e on e.user_id = a.user_id), '[]'::jsonb);
end $$;
create or replace function public.gt_admin_set_elo_approver_v1(p_user uuid, p_on boolean)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
begin
  perform gt_private.elo_admin_guard_v1();
  if p_on then
    if not exists (select 1 from gt_private.easy_accounts_v1 e where e.user_id = p_user) then return jsonb_build_object('ok', false, 'error', 'NOT_FOUND'); end if;
    insert into gt_private.elo_approvers_v1 (user_id, added_by) values (p_user, auth.uid()) on conflict do nothing;
  else
    delete from gt_private.elo_approvers_v1 where user_id = p_user;
  end if;
  insert into gt_match_audit_v1 (action, after, actor) values ('set_elo_approver', jsonb_build_object('user', p_user, 'on', coalesce(p_on, false)), auth.uid());
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.gt_admin_elo_requests_v1()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not gt_private.can_approve_elo_v1() then raise exception 'NOT_ALLOWED' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('tournament_id', t.id, 'title', t.title, 'event_date', t.event_date, 'reason', p.request_reason, 'requested_at', p.requested_at) order by p.requested_at)
                   from gt_event_policy_v1 p join gt_tournaments t on t.id = p.tournament_id where p.approval = 'pending'), '[]'::jsonb);
end $$;

create or replace function public.gt_admin_decide_elo_request_v1(p_tournament uuid, p_approve boolean, p_note text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_before jsonb; v_after jsonb; v_note text := left(btrim(coalesce(p_note, '')), 500);
begin
  if not gt_private.can_approve_elo_v1() then raise exception 'NOT_ALLOWED' using errcode = '42501'; end if;
  if p_approve is null or char_length(v_note) < 5 then return jsonb_build_object('ok', false, 'error', 'REASON_REQUIRED'); end if;
  perform pg_advisory_xact_lock(hashtextextended(p_tournament::text, 41));
  -- a helper never approves an event they asked for or organize themselves
  if not gt_is_platform_admin_v1() and (gt_private.can_manage_payouts_v1(p_tournament)
     or exists (select 1 from gt_event_policy_v1 x where x.tournament_id = p_tournament and x.requested_by = auth.uid())) then
    return jsonb_build_object('ok', false, 'error', 'OWN_REQUEST');
  end if;
  v_before := gt_private.elo_status_map_v1(p_tournament);
  update gt_event_policy_v1 set approval = case when p_approve then 'approved' else 'rejected' end, decision_note = v_note, decided_by = auth.uid(), decided_at = now()
   where tournament_id = p_tournament and approval = 'pending';
  if not found then return jsonb_build_object('ok', false, 'error', 'NOT_PENDING'); end if;
  v_after := gt_private.elo_status_map_v1(p_tournament);
  insert into gt_private.event_policy_log_v1 (tournament_id, action, reason, before, after, actor)
  values (p_tournament, case when p_approve then 'approve' else 'reject' end, v_note, v_before, v_after, auth.uid());
  perform gt_private.event_policy_changed_v1(p_tournament, v_before, v_after);
  return jsonb_build_object('ok', true, 'elo', v_after);
end $$;

-- Platform admin: say what a central-history event is, or link it to an event on this site. Never changes scores.
create or replace function public.gt_admin_set_history_event_policy_v1(p_event text, p jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_note text := btrim(coalesce(p->>'note', ''));
begin
  perform gt_private.elo_admin_guard_v1();
  if not exists (select 1 from gt_history_events e where e.id = p_event) then return jsonb_build_object('ok', false, 'error', 'NOT_FOUND'); end if;
  if char_length(v_note) < 5 then return jsonb_build_object('ok', false, 'error', 'REASON_REQUIRED'); end if;
  insert into gt_private.history_event_policy_v1 as h (event_id, tournament_id, venue_type, elo_allowed, note, decided_by)
  values (p_event, (p->>'tournament_id')::uuid, nullif(p->>'venue_type', ''), (p->>'elo_allowed')::boolean, left(v_note, 500), auth.uid())
  on conflict (event_id) do update set tournament_id = excluded.tournament_id, venue_type = excluded.venue_type, elo_allowed = excluded.elo_allowed, note = excluded.note, decided_by = excluded.decided_by, decided_at = now();
  return jsonb_build_object('ok', true, 'online', gt_private.history_event_online_v1(p_event),
    'in_published_elo', exists (select 1 from gt_elo_internal.replay_matches m where m.event_id = p_event
      and m.run_id = (select q.run_id from gt_elo_internal.publication_history q order by q.id desc limit 1)));
end $$;

-- Public: badges for cards, lists, event page and the last step before signing up.
create or replace function public.gt_public_event_policy_v1(p_tournaments uuid[])
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_object_agg(t.id, jsonb_build_object('venue_type', p.venue_type, 'platform', p.platform, 'elo', gt_private.elo_status_map_v1(t.id))), '{}'::jsonb)
  from gt_tournaments t left join gt_event_policy_v1 p on p.tournament_id = t.id
  where t.id = any(p_tournaments) and cardinality(p_tournaments) <= 200 and (t.published or gt_can_manage_tournament_v1(t.id))
$$;

-- Public: ids of online events, to split online results from on-site ones in profiles and H2H.
create or replace function public.gt_public_online_events_v1()
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'tournaments', coalesce((select jsonb_agg(p.tournament_id) from gt_event_policy_v1 p join gt_tournaments t on t.id = p.tournament_id where p.venue_type = 'online' and t.published), '[]'::jsonb),
    'history_events', coalesce((select jsonb_agg(h.event_id) from gt_private.history_event_policy_v1 h where gt_private.history_event_online_v1(h.event_id)), '[]'::jsonb))
$$;

-- ───────────── 2. Playing-site account: one per person per event, fixed once saved ─────────────
create table if not exists public.gt_event_handles_v1 (
  tournament_id uuid not null references public.gt_tournaments(id) on delete cascade,
  athlete_id uuid not null references public.gt_athletes(id) on delete cascade,
  platform text not null, handle text not null check (handle = btrim(handle) and char_length(handle) between 2 and 40 and handle !~ '[[:cntrl:]<>"]'),
  created_at timestamptz not null default now(), created_by uuid,
  primary key (tournament_id, athlete_id)
);
create unique index if not exists gt_event_handles_one_owner_v1 on public.gt_event_handles_v1 (tournament_id, lower(handle));

create or replace function gt_private.my_athlete_id_v1() returns uuid language sql stable security definer set search_path to 'public' as $$
  select a.id from gt_athletes a where auth.uid() is not null and a.claimed_by = auth.uid() limit 1
$$;

create or replace function public.gt_my_event_handle_v1(p_tournament uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v_me uuid := gt_private.my_athlete_id_v1(); v_platform text;
begin
  select p.platform into v_platform from gt_event_policy_v1 p where p.tournament_id = p_tournament and p.venue_type = 'online';
  return jsonb_build_object('signed_in', auth.uid() is not null, 'has_profile', v_me is not null, 'online', v_platform is not null, 'platform', v_platform,
    'handle', (select h.handle from gt_event_handles_v1 h where h.tournament_id = p_tournament and h.athlete_id = v_me),
    'suggested', (select h.handle from gt_event_handles_v1 h where h.athlete_id = v_me and h.platform = v_platform order by h.created_at desc limit 1));
end $$;

create or replace function public.gt_my_set_event_handle_v1(p_tournament uuid, p_handle text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_me uuid := gt_private.my_athlete_id_v1(); v_platform text; v text := btrim(coalesce(p_handle, '')); v_old text;
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'error', 'LOGIN_REQUIRED'); end if;
  if v_me is null then return jsonb_build_object('ok', false, 'error', 'PROFILE_REQUIRED'); end if;
  select p.platform into v_platform from gt_event_policy_v1 p join gt_tournaments t on t.id = p.tournament_id where p.tournament_id = p_tournament and p.venue_type = 'online' and t.published;
  if v_platform is null then return jsonb_build_object('ok', false, 'error', 'NOT_ONLINE'); end if;
  if char_length(v) not between 2 and 40 or v ~ '[[:cntrl:]<>"]' then return jsonb_build_object('ok', false, 'error', 'HANDLE'); end if;
  select h.handle into v_old from gt_event_handles_v1 h where h.tournament_id = p_tournament and h.athlete_id = v_me;
  if v_old is not null then return case when v_old = v then jsonb_build_object('ok', true, 'handle', v) else jsonb_build_object('ok', false, 'error', 'LOCKED', 'handle', v_old) end; end if;
  if not exists (select 1 from gt_registrations r where r.tournament_id = p_tournament and r.athlete_id = v_me and r.registration_status = 'confirmed')
     and not exists (select 1 from gt_web_applications w where w.tournament_id = p_tournament and w.athlete_id = v_me and w.status <> 'rejected') then
    return jsonb_build_object('ok', false, 'error', 'NOT_REGISTERED');
  end if;
  insert into gt_event_handles_v1 (tournament_id, athlete_id, platform, handle, created_by) values (p_tournament, v_me, v_platform, v, auth.uid());
  return jsonb_build_object('ok', true, 'handle', v);
exception when unique_violation then return jsonb_build_object('ok', false, 'error', 'TAKEN');
end $$;

-- Organizer: add a missing ID any time; correct a typing mistake only before round 1 is announced.
create or replace function public.gt_staff_set_event_handle_v1(p_tournament uuid, p_athlete uuid, p_handle text, p_reason text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_actor uuid := gt_require_tournament_staff_v1(p_tournament); v text := btrim(coalesce(p_handle, '')); v_old text; v_platform text;
begin
  select p.platform into v_platform from gt_event_policy_v1 p where p.tournament_id = p_tournament and p.venue_type = 'online';
  if v_platform is null then return jsonb_build_object('ok', false, 'error', 'NOT_ONLINE'); end if;
  if char_length(v) not between 2 and 40 or v ~ '[[:cntrl:]<>"]' then return jsonb_build_object('ok', false, 'error', 'HANDLE'); end if;
  if not exists (select 1 from gt_registrations r where r.tournament_id = p_tournament and r.athlete_id = p_athlete)
     and not exists (select 1 from gt_web_applications w where w.tournament_id = p_tournament and w.athlete_id = p_athlete) then return jsonb_build_object('ok', false, 'error', 'NOT_REGISTERED'); end if;
  select h.handle into v_old from gt_event_handles_v1 h where h.tournament_id = p_tournament and h.athlete_id = p_athlete;
  if v_old is not null then
    if exists (select 1 from gt_matches m where m.tournament_id = p_tournament and m.state <> 'void') then return jsonb_build_object('ok', false, 'error', 'LOCKED', 'handle', v_old); end if;
    if char_length(btrim(coalesce(p_reason, ''))) < 5 then return jsonb_build_object('ok', false, 'error', 'REASON_REQUIRED'); end if;
  end if;
  insert into gt_event_handles_v1 (tournament_id, athlete_id, platform, handle, created_by) values (p_tournament, p_athlete, v_platform, v, v_actor)
  on conflict (tournament_id, athlete_id) do update set handle = excluded.handle, platform = excluded.platform, created_by = excluded.created_by, created_at = now();
  insert into gt_match_audit_v1 (action, before, after, actor) values ('set_event_handle', jsonb_build_object('handle', v_old),
    jsonb_build_object('tournament', p_tournament, 'athlete', p_athlete, 'handle', v, 'reason', left(btrim(p_reason), 300)), v_actor);
  return jsonb_build_object('ok', true, 'handle', v);
exception when unique_violation then return jsonb_build_object('ok', false, 'error', 'TAKEN');
end $$;

-- Online events: sign up signed in, for your own profile (institutions and organizers may still enter their students).
create or replace function gt_private.online_application_guard_v1() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if exists (select 1 from gt_event_policy_v1 p where p.tournament_id = new.tournament_id and p.venue_type = 'online') then
    if auth.uid() is null then raise exception 'LOGIN_REQUIRED' using errcode = '42501'; end if;
    if new.athlete_id is not null and new.academy_id is null and new.athlete_id is distinct from gt_private.my_athlete_id_v1() and not gt_can_manage_tournament_v1(new.tournament_id) then
      raise exception 'OWN_PROFILE_REQUIRED' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists gt_web_application_online_guard_v1 on public.gt_web_applications;
create trigger gt_web_application_online_guard_v1 before insert on public.gt_web_applications for each row execute function gt_private.online_application_guard_v1();

-- ───────────── 3. Room / game-record links and results sent by the players ─────────────
create table if not exists public.gt_match_links_v1 (
  match_id uuid primary key references public.gt_matches(id) on delete cascade,
  room_url text, record_url text, updated_at timestamptz not null default now(), updated_by uuid
);
create table if not exists public.gt_match_reports_v1 (
  match_id uuid not null references public.gt_matches(id) on delete cascade,
  athlete_id uuid not null references public.gt_athletes(id) on delete cascade,
  claim text not null check (claim in ('black_win', 'white_win')),
  game_url text, reported_by uuid not null, reported_at timestamptz not null default now(),
  returned_at timestamptz, return_note text,
  primary key (match_id, athlete_id)
);
create or replace function gt_private.ogs_url_v1(p text) returns text language sql immutable set search_path to 'pg_catalog' as $$
  select 'https://online-go.com/game/' || substring(btrim(p) from '^https://online-go\.com/(?:game|game/view)/([0-9]{1,12})(?:[/?#].*)?$')
$$;

-- Only the two players of the game (or staff) may act; returns the match when allowed.
create or replace function gt_private.my_online_match_v1(p_match uuid, out m gt_matches, out me uuid, out err text)
language plpgsql security definer set search_path to 'public' as $$
begin
  me := gt_private.my_athlete_id_v1();
  if auth.uid() is null then err := 'LOGIN_REQUIRED'; return; end if;
  select * into m from gt_matches x where x.id = p_match for update;
  if not found or me is null or me not in (m.black_athlete_id, m.white_athlete_id) then err := 'NOT_YOUR_MATCH'; return; end if;
  if not exists (select 1 from gt_event_policy_v1 p join gt_tournaments t on t.id = p.tournament_id where p.tournament_id = m.tournament_id and p.venue_type = 'online' and t.published and not t.pairing_preview) then err := 'NOT_ONLINE'; return; end if;
  if m.state = 'verified' then err := 'ALREADY_CONFIRMED'; return; end if;
  if m.state = 'void' then err := 'MATCH_VOID'; return; end if;
  if gt_private.results_locked_v1(m.tournament_id) then err := 'RESULTS_NOT_OPEN'; end if;
end $$;

create or replace function public.gt_my_report_result_v1(p_match uuid, p_i_won boolean, p_game_url text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare c record; v_url text := nullif(btrim(p_game_url), ''); v_ogs text; v_claim text;
begin
  select * into c from gt_private.my_online_match_v1(p_match);
  if c.err is not null then return jsonb_build_object('ok', false, 'error', c.err); end if;
  if p_i_won is null then return jsonb_build_object('ok', false, 'error', 'INVALID_RESULT'); end if;
  if v_url is not null then
    v_ogs := gt_private.ogs_url_v1(v_url);
    if v_ogs is null then return jsonb_build_object('ok', false, 'error', 'GAME_URL'); end if;
  end if;
  v_claim := case when p_i_won = (c.me = (c.m).black_athlete_id) then 'black_win' else 'white_win' end;
  insert into gt_match_reports_v1 as r (match_id, athlete_id, claim, game_url, reported_by) values (p_match, c.me, v_claim, v_ogs, auth.uid())
  on conflict (match_id, athlete_id) do update set claim = excluded.claim, game_url = coalesce(excluded.game_url, r.game_url), reported_by = excluded.reported_by, reported_at = now(), returned_at = null, return_note = null;
  -- "submitted" = waiting for the referee. The winner is not written here, so nothing unchecked becomes public.
  update gt_matches set state = 'submitted' where id = p_match and state = 'pending';
  insert into gt_match_audit_v1 (match_id, division_id, action, after, actor) values (p_match, (c.m).division_id, 'athlete_report', jsonb_build_object('claim', v_claim, 'game_url', v_ogs, 'athlete', c.me), auth.uid());
  return jsonb_build_object('ok', true, 'status', 'waiting_review');
end $$;

create or replace function public.gt_my_set_room_v1(p_match uuid, p_url text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare c record; v text := gt_private.ogs_url_v1(p_url);
begin
  select * into c from gt_private.my_online_match_v1(p_match);
  if c.err is not null then return jsonb_build_object('ok', false, 'error', c.err); end if;
  if v is null then return jsonb_build_object('ok', false, 'error', 'GAME_URL'); end if;
  insert into gt_match_links_v1 (match_id, room_url, updated_by) values (p_match, v, auth.uid())
  on conflict (match_id) do update set room_url = excluded.room_url, updated_at = clock_timestamp(), updated_by = excluded.updated_by;
  return jsonb_build_object('ok', true, 'room_url', v);
end $$;

-- My current online games (latest round first).
create or replace function public.gt_my_online_matches_v1(p_tournament uuid)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_agg(jsonb_build_object('match_id', m.id, 'division_id', m.division_id, 'round', m.round_number, 'board', m.board_number, 'state', m.state,
      'my_colour', case when m.black_athlete_id = me.id then 'black' else 'white' end,
      'opponent', jsonb_build_object('athlete_id', o.id, 'name', o.full_name, 'handle', h.handle),
      'platform', p.platform, 'room_url', l.room_url,
      'can_report', m.state in ('pending', 'submitted') and not gt_private.results_locked_v1(m.tournament_id),
      'my_report', case when r.match_id is not null then jsonb_build_object('i_won', (r.claim = 'black_win') = (m.black_athlete_id = me.id), 'game_url', r.game_url, 'at', r.reported_at, 'returned', r.returned_at is not null, 'return_note', r.return_note) end
    ) order by m.round_number desc, m.board_number), '[]'::jsonb)
  from (select gt_private.my_athlete_id_v1() id) me
  join gt_matches m on me.id in (m.black_athlete_id, m.white_athlete_id) and m.tournament_id = p_tournament and m.state <> 'void'
  join gt_event_policy_v1 p on p.tournament_id = m.tournament_id and p.venue_type = 'online'
  join gt_tournaments t on t.id = m.tournament_id and t.published and not t.pairing_preview
  join gt_athletes o on o.id = case when m.black_athlete_id = me.id then m.white_athlete_id else m.black_athlete_id end
  left join gt_event_handles_v1 h on h.tournament_id = m.tournament_id and h.athlete_id = o.id
  left join gt_match_links_v1 l on l.match_id = m.id
  left join gt_match_reports_v1 r on r.match_id = m.id and r.athlete_id = me.id
$$;

-- Public extras for the pairing cards; join with gt_division_board_v2 by match_id. Handles are public by the owner's rule.
create or replace function public.gt_public_online_matches_v1(p_division uuid)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_object_agg(m.id, jsonb_build_object('platform', p.platform, 'black_handle', b.handle, 'white_handle', w.handle, 'room_url', l.room_url,
      'record_url', case when m.state = 'verified' then coalesce(l.record_url, (select r.game_url from gt_match_reports_v1 r where r.match_id = m.id and r.claim = m.result_code and r.game_url is not null order by r.reported_at limit 1), l.room_url) end)), '{}'::jsonb)
  from gt_matches m join gt_event_policy_v1 p on p.tournament_id = m.tournament_id and p.venue_type = 'online'
  join gt_tournaments t on t.id = m.tournament_id and ((t.published and not t.pairing_preview) or gt_can_manage_tournament_v1(t.id))
  left join gt_event_handles_v1 b on b.tournament_id = m.tournament_id and b.athlete_id = m.black_athlete_id
  left join gt_event_handles_v1 w on w.tournament_id = m.tournament_id and w.athlete_id = m.white_athlete_id
  left join gt_match_links_v1 l on l.match_id = m.id
  where m.division_id = p_division and m.state <> 'void'
$$;

-- Staff / referees: what the players sent. Confirm with the existing gt_staff_record_result_v1 / gt_referee_record_result_v2.
create or replace function gt_private.match_reports_v1(p_division uuid)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_agg(x.j order by x.b), '[]'::jsonb) from (
    select m.board_number b, jsonb_build_object('match_id', m.id, 'round', m.round_number, 'pool', m.pool_label, 'board', m.board_number,
      'agreement', case when count(*) = 1 then 'one_side' when count(distinct r.claim) = 1 then 'agreed' else 'conflict' end,
      'claim', case when count(distinct r.claim) = 1 then min(r.claim) end,
      'reports', jsonb_agg(jsonb_build_object('side', case when r.athlete_id = m.black_athlete_id then 'black' else 'white' end, 'claim', r.claim, 'game_url', r.game_url, 'at', r.reported_at) order by r.reported_at)) j
    from gt_matches m join gt_match_reports_v1 r on r.match_id = m.id and r.returned_at is null
    where m.division_id = p_division and m.state = 'submitted' group by m.id) x
$$;
create or replace function public.gt_staff_match_reports_v1(p_division uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform gt_require_tournament_staff_v1((select d.tournament_id from gt_divisions d where d.id = p_division));
  return gt_private.match_reports_v1(p_division);
end $$;
create or replace function public.gt_referee_match_reports_v1(p_token text, p_code text, p_division uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare c record;
begin
  select * into c from gt_private.referee_check(p_token, p_code);
  if c.err is not null then return jsonb_build_object('ok', false, 'error', c.err); end if;
  if not exists (select 1 from gt_divisions d where d.id = p_division and d.tournament_id = (c.acc).tournament_id) then return jsonb_build_object('ok', false, 'error', 'NOT_THIS_EVENT'); end if;
  return jsonb_build_object('ok', true, 'reports', gt_private.match_reports_v1(p_division));
end $$;
create or replace function public.gt_staff_return_report_v1(p_match uuid, p_note text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare m gt_matches%rowtype; v_actor uuid;
begin
  select * into m from gt_matches x where x.id = p_match for update;
  v_actor := gt_require_tournament_staff_v1(m.tournament_id);
  if m.state <> 'submitted' then return jsonb_build_object('ok', false, 'error', 'NOT_SUBMITTED'); end if;
  update gt_match_reports_v1 set returned_at = now(), return_note = nullif(left(btrim(p_note), 300), '') where match_id = p_match;
  update gt_matches set state = 'pending' where id = p_match;
  insert into gt_match_audit_v1 (match_id, division_id, action, after, actor) values (p_match, m.division_id, 'return_report', jsonb_build_object('note', left(btrim(p_note), 300)), v_actor);
  return jsonb_build_object('ok', true);
end $$;
create or replace function public.gt_staff_set_match_links_v1(p_match uuid, p_room text, p_record text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_actor uuid := gt_require_tournament_staff_v1((select m.tournament_id from gt_matches m where m.id = p_match));
  v_room text := nullif(btrim(p_room), ''); v_rec text := nullif(btrim(p_record), '');
begin
  if v_room !~* '^https://[a-z0-9.-]+\.[a-z]{2,}(/[^[:space:]<>"]*)?$' or v_rec !~* '^https://[a-z0-9.-]+\.[a-z]{2,}(/[^[:space:]<>"]*)?$' or char_length(v_room) > 300 or char_length(v_rec) > 300 then return jsonb_build_object('ok', false, 'error', 'GAME_URL'); end if;
  insert into gt_match_links_v1 (match_id, room_url, record_url, updated_by) values (p_match, v_room, v_rec, v_actor)
  on conflict (match_id) do update set room_url = excluded.room_url, record_url = excluded.record_url, updated_at = clock_timestamp(), updated_by = excluded.updated_by;
  return jsonb_build_object('ok', true);
end $$;

-- ───────────── 4. Small additions to existing functions (one line each; stops if the text is not as expected) ─────────────
do $patch$
declare x record; v_oid oid; v_def text;
begin
  for x in select * from (values
    ('gt_private.history_level_timeline_v1(text)', 'join public.gt_history_events e on e.id = m.event_id',
     'join public.gt_history_events e on e.id = m.event_id and not gt_private.history_event_online_v1(m.event_id)', 'history_event_online_v1'),
    ('public.gt_division_live_v1(uuid)', ') then md5(',
     ') then md5(coalesce((select max(l.updated_at)::text from public.gt_match_links_v1 l join public.gt_matches lm on lm.id = l.match_id where lm.division_id = p_division), '''') || ''|'' || ', 'gt_match_links_v1'),
    ('public.gt_public_live_status_v1(uuid)', '''started'', exists',
     '''pending_boards'', case when s.show_table and a.pending between 1 and 3 then (select jsonb_agg(q.board_number order by q.board_number) from g q where q.division_id = a.division_id and q.pool = a.pool and q.r = a.r and q.state = ''pending'') end, ''started'', exists', 'pending_boards')
  ) v(fn, old, new, marker) loop
    v_oid := x.fn::regprocedure; v_def := pg_get_functiondef(v_oid);
    if strpos(v_def, x.marker) > 0 then continue; end if;
    if length(v_def) - length(replace(v_def, x.old, '')) <> length(x.old) then raise exception 'UNEXPECTED_SOURCE %', x.fn; end if;
    execute replace(v_def, x.old, x.new);
  end loop;
end $patch$;

-- ───────────── 5. Access: tables closed, functions only ─────────────
do $acl$
declare t text; f regprocedure;
begin
  foreach t in array array['public.gt_event_policy_v1', 'public.gt_division_elo_v1', 'public.gt_event_handles_v1', 'public.gt_match_links_v1', 'public.gt_match_reports_v1', 'gt_private.event_policy_log_v1', 'gt_private.history_event_policy_v1', 'gt_private.elo_approvers_v1'] loop
    execute format('alter table %s enable row level security', t); execute format('revoke all on %s from anon, authenticated', t);
  end loop;
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace where (n.nspname = 'gt_private' and p.proname in ('can_approve_elo_v1','elo_status_v1','elo_status_map_v1','history_event_online_v1','history_elo_status_v1','elo_match_gate_v1','elo_publish_gate_v1','event_people_v1','event_policy_changed_v1','my_athlete_id_v1','online_application_guard_v1','ogs_url_v1','my_online_match_v1','match_reports_v1'))
    or (n.nspname = 'public' and p.proname in ('gt_staff_event_policy_v1','gt_staff_set_event_policy_v1','gt_admin_elo_approvers_v1','gt_admin_set_elo_approver_v1','gt_admin_elo_requests_v1','gt_admin_decide_elo_request_v1','gt_admin_set_history_event_policy_v1','gt_my_event_handle_v1','gt_my_set_event_handle_v1','gt_staff_set_event_handle_v1','gt_my_report_result_v1','gt_my_set_room_v1','gt_my_online_matches_v1','gt_staff_match_reports_v1','gt_staff_return_report_v1','gt_staff_set_match_links_v1','gt_public_event_policy_v1','gt_public_online_events_v1','gt_public_online_matches_v1','gt_referee_match_reports_v1')) loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    if f::text ~ '^(public\.)?gt_(staff|admin|my)_' then execute format('grant execute on function %s to authenticated', f);
    elsif f::text ~ '^(public\.)?gt_(public|referee)_' then execute format('grant execute on function %s to anon, authenticated', f); end if;
  end loop;
  grant execute on function public.gt_my_event_handle_v1(uuid) to anon; -- tells a visitor that signing in is needed
end $acl$;
