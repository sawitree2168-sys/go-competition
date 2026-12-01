-- แก้ไขหน้างาน (ครูเล็ก 1 Dec 2026): staff move a player who registered in the wrong division, on the spot,
-- without the athlete having to send a change request. Only while the player has no game / bye in the old division.
create or replace function public.gt_staff_move_registration_v1(p_division uuid, p_athlete uuid, p_new_division uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_t uuid; v_actor uuid; v_reg uuid; v_new_t uuid;
begin
  select tournament_id into v_t from gt_divisions where id = p_division;
  if v_t is null then raise exception 'DIVISION_NOT_FOUND'; end if;
  v_actor := gt_require_tournament_staff_v1(v_t);
  select tournament_id into v_new_t from gt_divisions where id = p_new_division;
  if v_new_t is distinct from v_t or p_new_division = p_division then raise exception 'BAD_TARGET_DIVISION'; end if;
  select id into v_reg from gt_registrations
   where division_id = p_division and athlete_id = p_athlete and registration_status in ('confirmed', 'withdrawn') for update;
  if v_reg is null then raise exception 'REGISTRATION_NOT_FOUND'; end if;
  if exists (select 1 from gt_matches m where m.division_id = p_division and m.state <> 'void'
               and p_athlete in (m.black_athlete_id, m.white_athlete_id))
     or exists (select 1 from gt_byes b where b.division_id = p_division and b.athlete_id = p_athlete) then
    raise exception 'HAS_MATCHES';
  end if;
  if exists (select 1 from gt_registrations x where x.tournament_id = v_t and x.division_id = p_new_division and x.athlete_id = p_athlete) then
    raise exception 'ALREADY_IN_DIVISION';
  end if;
  update gt_registrations set division_id = p_new_division, pool_label = null, registration_status = 'confirmed' where id = v_reg;
  update gt_web_applications set division_id = p_new_division
   where tournament_id = v_t and athlete_id = p_athlete and division_id = p_division;
  insert into gt_match_audit_v1 (division_id, action, before, after, actor)
  values (p_division, 'move_division', jsonb_build_object('athlete', p_athlete, 'division', p_division),
          jsonb_build_object('athlete', p_athlete, 'division', p_new_division), v_actor);
  return jsonb_build_object('ok', true,
    'target_started', exists (select 1 from gt_matches m where m.division_id = p_new_division and m.state <> 'void')
                      or exists (select 1 from gt_byes b where b.division_id = p_new_division),
    'target_has_pools', exists (select 1 from gt_registrations x where x.division_id = p_new_division and coalesce(btrim(x.pool_label), '') <> ''));
end $$;
revoke all on function public.gt_staff_move_registration_v1(uuid, uuid, uuid) from public, anon;
grant execute on function public.gt_staff_move_registration_v1(uuid, uuid, uuid) to authenticated;
