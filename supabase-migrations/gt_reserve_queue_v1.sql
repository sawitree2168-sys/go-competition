-- รายชื่อสำรอง (1 Jan 2027, ครูเล็ก): a full division keeps taking entries as สำรอง 1, 2, 3 … in the order they
-- were sent. Nothing is stored about the place in the queue: it is worked out from the seats each time, so when
-- someone withdraws, is rejected or the limit is raised, everybody behind moves up by itself.
-- Someone who signed up as a reserve gets 100% back until the organiser approves the entry, whatever the date.
-- Replaces the "FULL = refused" part of gt_seat_guard_v1.
alter table gt_private.web_application_details_v1 add column if not exists was_reserve boolean not null default false;

-- 0 = has a seat (or is no longer waiting); 1, 2, 3 … = place among the reserves.
create or replace function gt_private.application_reserve_v1(p_id uuid) returns integer
language sql stable security definer set search_path = public as $$
  select coalesce((
    select case when a.status <> 'pending' or d.seats_limit is null then 0 else greatest(0,
      (select count(*) from gt_web_applications b where b.division_id = a.division_id and b.status = 'pending'
         and (b.created_at, b.id) <= (a.created_at, a.id))
      - greatest(0, d.seats_limit - (select count(*) from gt_registrations r where r.division_id = a.division_id and r.registration_status = 'confirmed')))
    end::int
    from gt_web_applications a join gt_divisions d on d.id = a.division_id where a.id = p_id), 0)
$$;
create or replace function gt_private.refund_percent_for_v1(p_id uuid, p_day date) returns integer
language sql stable security definer set search_path = public as $$
  select case when a.status = 'pending' and (coalesce(w.was_reserve, false) or gt_private.application_reserve_v1(a.id) > 0) then 100
              else gt_private.refund_percent_v1(a.tournament_id, p_day) end
  from gt_web_applications a left join gt_private.web_application_details_v1 w on w.application_id = a.id where a.id = p_id
$$;
revoke all on function gt_private.application_reserve_v1(uuid), gt_private.refund_percent_for_v1(uuid, date) from public, anon, authenticated;

-- Seats left per division: 5 = five left · 0 = full, the next entry is สำรอง 1 · -2 = the next entry is สำรอง 3.
create or replace function public.gt_event_seats_left_v1(p_tournament uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(d.id, d.seats_limit - gt_private.division_taken_v1(d.id)), '{}'::jsonb)
  from gt_divisions d join gt_tournaments t on t.id = d.tournament_id and t.published
  where d.tournament_id = p_tournament and d.seats_limit is not null
$$;

do $mig$
declare x record; v_def text;
begin
  for x in select * from (values
    (1, 'public.gt_register_v1(jsonb)', $a$  if v_div is not null and d.seats_limit is not null
     and gt_private.division_taken_v1(v_div) >= d.seats_limit then
    e := array_append(e, 'FULL');
  end if;
$a$, ''),
    (2, 'public.gt_register_v1(jsonb)', $a$  if d.seats_limit is not null and gt_private.division_taken_v1(v_div) >= d.seats_limit then
    return jsonb_build_object('ok', false, 'errors', jsonb_build_array('FULL'));
  end if;
$a$, ''),
    (3, 'public.gt_register_v1(jsonb)', $a$  return jsonb_build_object('ok', true, 'reference', upper(left(replace(v_id::text, '-', ''), 6)), 'name', v_name, 'fee', v_fee);$a$,
     $b$  update web_application_details_v1 set was_reserve = true where application_id = v_id and gt_private.application_reserve_v1(v_id) > 0;
  return jsonb_build_object('ok', true, 'reference', upper(left(replace(v_id::text, '-', ''), 6)), 'name', v_name, 'fee', v_fee,
                            'reserve', gt_private.application_reserve_v1(v_id));$b$),
    (4, 'public.gt_academy_group_apply_v1(uuid,uuid,uuid[])', $a$    elsif d.seats_limit is not null and gt_private.division_taken_v1(p_division) >= d.seats_limit then
      v_skipped := v_skipped || jsonb_build_object('name', a.full_name, 'why', 'FULL');
$a$, ''),
    (5, 'public.gt_academy_group_apply_v1(uuid,uuid,uuid[])', $a$return jsonb_build_object('ok', true, 'added', v_added, 'skipped', v_skipped);$a$,
     $b$return jsonb_build_object('ok', true, 'added', v_added, 'skipped', v_skipped,
    'reserve', (select count(*) from gt_web_applications w where w.division_id = p_division and w.academy_id = p_academy
                  and w.created_at = now() and gt_private.application_reserve_v1(w.id) > 0));$b$),
    (6, 'public.gt_staff_decide_application_v1(uuid,boolean)', $a$  select seats_limit into v_limit from gt_divisions where id = a.division_id;
$a$, $b$  perform pg_advisory_xact_lock(hashtextextended(a.division_id::text, 417031));
  if gt_private.application_reserve_v1(p_id) > 0 then raise exception 'STILL_RESERVE'; end if;
  select seats_limit into v_limit from gt_divisions where id = a.division_id;
$b$),
    -- the person who takes over an approved entry keeps its place in the queue
    (7, 'public.gt_staff_decide_request_v1(uuid,boolean,text)', $a$rank_label, club, athlete_id, submitted_by)$a$, $b$rank_label, club, athlete_id, submitted_by, created_at)$b$),
    (8, 'public.gt_staff_decide_request_v1(uuid,boolean,text)', $a$nullif(v_np->>'athlete_id', '')::uuid, a.submitted_by)$a$, $b$nullif(v_np->>'athlete_id', '')::uuid, a.submitted_by, a.created_at)$b$),
    (9, 'public.gt_application_request_v1(jsonb)', $a$v_pct := refund_percent_v1(a.tournament_id, v_today);$a$, $b$v_pct := refund_percent_for_v1(v_id, v_today);$b$),
    (10, 'public.gt_application_request_v1(jsonb)', $a$  if t.event_date is not null and v_today > t.event_date then$a$,
     $b$  if t.event_date is not null and v_today > t.event_date and not (v_kind = 'withdraw' and gt_private.application_reserve_v1(v_id) > 0) then$b$),
    (11, 'gt_private.application_json_v1(uuid)', $a$'refund_percent_today', refund_percent_v1(t.id, (now() at time zone 'Asia/Bangkok')::date),$a$,
     $b$'refund_percent_today', refund_percent_for_v1(a.id, (now() at time zone 'Asia/Bangkok')::date),
    'reserve', application_reserve_v1(a.id),$b$),
    (12, 'public.gt_staff_list_applications_v2(uuid,uuid)', $a$'id', a.id, 'division_id', a.division_id,$a$,
     $b$'id', a.id, 'reserve', gt_private.application_reserve_v1(a.id), 'division_id', a.division_id,$b$),
    (13, 'public.gt_academy_applications_v1(uuid)', $a$'status', w.status,$a$, $b$'status', w.status, 'reserve', gt_private.application_reserve_v1(w.id),$b$),
    (14, 'public.gt_public_web_entrants_v1(uuid)', $a$'payment_status', case
$a$, $b$'payment_status', case
             when gt_private.application_reserve_v1(a.id) > 0 then 'สำรอง ' || gt_private.application_reserve_v1(a.id)
$b$),
    -- saving the event page must still work once a division has reserves; only lowering the limit is checked
    (15, 'public.gt_staff_save_event_design_v1(uuid,jsonb,jsonb)', $a$if (x->>'seats_limit')::int<n then$a$,
     $b$if (x->>'seats_limit')::int<n and (x->>'seats_limit')::int<coalesce(d.seats_limit,2000) then$b$)
  ) v(n, fn, old, new) order by n
  loop
    v_def := pg_get_functiondef(x.fn::regprocedure);
    if (length(v_def) - length(replace(v_def, x.old, ''))) <> length(x.old) then
      raise exception 'reserve queue step %: anchor not found exactly once in %', x.n, x.fn;
    end if;
    execute replace(v_def, x.old, x.new);
  end loop;
end $mig$;
