-- จำนวนรับของแต่ละรุ่น (1 Jan 2027, ครูเล็ก): the organiser raises or lowers the places of one division at a time.
-- Raising it moves the reserves up by itself. It can't go below the people who already have or wait for a seat.
create or replace function public.gt_staff_division_seats_v1(p_tournament uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform gt_private.organizer_area_require_v1();
  perform gt_require_tournament_staff_v1(p_tournament);
  return coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name, 'seats', d.seats_limit,
      'confirmed', (select count(*) from gt_registrations r where r.division_id = d.id and r.registration_status = 'confirmed'),
      'taken', gt_private.division_taken_v1(d.id)) order by d.name) from gt_divisions d where d.tournament_id = p_tournament), '[]'::jsonb);
end $$;
create or replace function public.gt_staff_set_division_seats_v1(p_division uuid, p_seats integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_t uuid; v_old int; v_taken int; v_actor uuid;
begin
  perform gt_private.organizer_area_require_v1();
  select tournament_id into v_t from gt_divisions where id = p_division;
  if v_t is null then raise exception 'DIVISION_NOT_FOUND'; end if;
  v_actor := gt_require_tournament_staff_v1(v_t);
  if p_seats is null or p_seats not between 1 and 2000 then return jsonb_build_object('ok', false, 'error', 'RANGE'); end if;
  perform pg_advisory_xact_lock(hashtextextended(p_division::text, 417031));
  select seats_limit into v_old from gt_divisions where id = p_division for update;
  v_taken := gt_private.division_taken_v1(p_division);
  if p_seats < coalesce(v_old, 2001) and p_seats < v_taken then
    return jsonb_build_object('ok', false, 'error', 'BELOW_ENTRIES', 'taken', v_taken);
  end if;
  update gt_divisions set seats_limit = p_seats where id = p_division;
  insert into gt_match_audit_v1 (division_id, action, before, after, actor)
  values (p_division, 'set_division_seats', jsonb_build_object('seats', v_old), jsonb_build_object('seats', p_seats), v_actor);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.gt_staff_division_seats_v1(uuid), public.gt_staff_set_division_seats_v1(uuid, integer) from public, anon;
grant execute on function public.gt_staff_division_seats_v1(uuid), public.gt_staff_set_division_seats_v1(uuid, integer) to authenticated;
