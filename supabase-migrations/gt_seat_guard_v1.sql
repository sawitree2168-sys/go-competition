-- ที่นั่งรับสมัคร (1 Jan 2027, ครูเล็ก): an application waiting for its slip check holds a seat, so a
-- division never takes money from more people than it has places for. Rejecting an application frees its seat.
-- Each function is patched from its live definition; an anchor that is missing or repeated stops the migration.
create or replace function gt_private.division_taken_v1(p_division uuid) returns integer
language sql stable security definer set search_path = public as $$
  select ((select count(*) from gt_registrations r where r.division_id = p_division and r.registration_status = 'confirmed')
        + (select count(*) from gt_web_applications a where a.division_id = p_division and a.status = 'pending'))::int
$$;
revoke all on function gt_private.division_taken_v1(uuid) from public, anon, authenticated;

-- Seats left per division of a published event: {division_id: left}; divisions without a limit are left out.
create or replace function public.gt_event_seats_left_v1(p_tournament uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(d.id, greatest(0, d.seats_limit - gt_private.division_taken_v1(d.id))), '{}'::jsonb)
  from gt_divisions d join gt_tournaments t on t.id = d.tournament_id and t.published
  where d.tournament_id = p_tournament and d.seats_limit is not null
$$;
revoke all on function public.gt_event_seats_left_v1(uuid) from public;
grant execute on function public.gt_event_seats_left_v1(uuid) to anon, authenticated;

do $mig$
declare
  x record; v_def text;
begin
  for x in select * from (values
    -- public sign-up: count waiting applications; the lock makes two people racing for the last seat take turns
    (1, 'public.gt_register_v1(jsonb)',
     $a$(select count(*) from gt_registrations r where r.division_id = v_div and r.registration_status = 'confirmed') >= d.seats_limit$a$,
     $b$gt_private.division_taken_v1(v_div) >= d.seats_limit$b$),
    (2, 'public.gt_register_v1(jsonb)',
     $a$  perform pg_advisory_xact_lock(hashtextextended(v_div::text || lower(v_name), 31));$a$,
     $b$  perform pg_advisory_xact_lock(hashtextextended(v_div::text, 417031));
  if d.seats_limit is not null and gt_private.division_taken_v1(v_div) >= d.seats_limit then
    return jsonb_build_object('ok', false, 'errors', jsonb_build_array('FULL'));
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_div::text || lower(v_name), 31));$b$),
    -- group sign-up by an institution
    (3, 'public.gt_academy_group_apply_v1(uuid,uuid,uuid[])',
     $a$select dv.id, dv.tournament_id, t.published,$a$, $b$select dv.id, dv.tournament_id, dv.seats_limit, t.published,$b$),
    (4, 'public.gt_academy_group_apply_v1(uuid,uuid,uuid[])',
     $a$  for a in
$a$, $b$  perform pg_advisory_xact_lock(hashtextextended(p_division::text, 417031));
  for a in
$b$),
    (5, 'public.gt_academy_group_apply_v1(uuid,uuid,uuid[])',
     $a$'why', 'DUPLICATE');
    else
$a$, $b$'why', 'DUPLICATE');
    elsif d.seats_limit is not null and gt_private.division_taken_v1(p_division) >= d.seats_limit then
      v_skipped := v_skipped || jsonb_build_object('name', a.full_name, 'why', 'FULL');
    else
$b$),
    -- asking to change division, and the organiser approving it
    (6, 'public.gt_application_request_v1(jsonb)',
     $a$(select count(*) from gt_registrations r where r.division_id = v_new_div.id and r.registration_status = 'confirmed') >= v_new_div.seats_limit$a$,
     $b$gt_private.division_taken_v1(v_new_div.id) >= v_new_div.seats_limit$b$),
    (7, 'public.gt_staff_decide_request_v1(uuid,boolean,text)',
     $a$  elsif q.kind = 'division' then
$a$, $b$  elsif q.kind = 'division' then
    perform pg_advisory_xact_lock(hashtextextended(q.new_division::text, 417031));
    if gt_private.division_taken_v1(q.new_division) >= (select seats_limit from gt_divisions where id = q.new_division) then
      raise exception 'SEATS_FULL';
    end if;
$b$),
    -- the old form (no longer on the site) had no slip and no seat check: it may not hold seats of a paid division
    (8, 'public.gt_apply_v2(uuid,text,text,text,text)',
     $a$  if length(v_name) < 3 or$a$,
     $b$  if exists (select 1 from gt_divisions dv where dv.id = p_division and (coalesce(dv.entry_fee_thb, 0) > 0
             or gt_private.division_taken_v1(dv.id) >= dv.seats_limit)) then
    return jsonb_build_object('ok', false, 'error', 'CLOSED');
  end if;
  if length(v_name) < 3 or$b$)
  ) v(n, fn, old, new) order by n
  loop
    v_def := pg_get_functiondef(x.fn::regprocedure);
    if (length(v_def) - length(replace(v_def, x.old, ''))) <> length(x.old) then
      raise exception 'seat guard step %: anchor not found exactly once in %', x.n, x.fn;
    end if;
    execute replace(v_def, x.old, x.new);
  end loop;
end $mig$;
