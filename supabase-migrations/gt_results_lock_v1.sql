-- ล็อกการลงผลก่อนเวลาแข่ง (ครูเล็ก 4 ธ.ค. 2569)
-- ประกาศผังคู่ให้ทุกคนเห็นได้ แต่กรรมการลงผล / เช็คอิน / เริ่มจับเวลา ไม่ได้จนถึง results_open_at
-- ผู้จัดและแอดมินจับคู่ประจำงาน (gt_can_manage_tournament_v1) แก้ได้ตามปกติ · null = เปิดลงผลได้

alter table public.gt_tournaments add column if not exists results_open_at timestamptz;

create or replace function gt_private.results_locked_v1(p_tournament uuid) returns boolean
language sql stable security definer set search_path = public, gt_private as $$
  select coalesce((select t.results_open_at > now() from gt_tournaments t where t.id = p_tournament), false)
$$;
revoke all on function gt_private.results_locked_v1(uuid) from public, anon, authenticated;

-- Calls through the website arrive as session_user 'authenticator'; direct database maintenance is not blocked.
create or replace function gt_private.results_lock_guard_v1() returns trigger
language plpgsql security definer set search_path = public, gt_private as $$
declare v_t uuid;
begin
  if session_user <> 'authenticator' then return new; end if;
  if tg_table_name = 'gt_round_clock_v1' then
    select d.tournament_id into v_t from gt_divisions d where d.id = new.division_id;
  else
    v_t := new.tournament_id;
  end if;
  if gt_private.results_locked_v1(v_t) and not public.gt_can_manage_tournament_v1(v_t) then
    raise exception 'RESULTS_NOT_OPEN' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists gt_matches_results_lock_v1 on public.gt_matches;
create trigger gt_matches_results_lock_v1
  before update of winner_athlete_id, state, result_code, result_margin, result_note, verified_at, black_checkin_at, white_checkin_at
  on public.gt_matches for each row execute function gt_private.results_lock_guard_v1();

drop trigger if exists gt_round_clock_results_lock_v1 on public.gt_round_clock_v1;
create trigger gt_round_clock_results_lock_v1
  before insert or update on public.gt_round_clock_v1
  for each row execute function gt_private.results_lock_guard_v1();

-- Organiser / pairing admin: set the opening time, or open now (null).
create or replace function public.gt_staff_set_results_open_v1(p_tournament uuid, p_open_at timestamptz)
returns jsonb language plpgsql security definer set search_path = public, gt_private as $$
declare v_actor uuid := gt_require_tournament_staff_v1(p_tournament);
begin
  update gt_tournaments set results_open_at = p_open_at where id = p_tournament;
  insert into gt_match_audit_v1 (action, after, actor)
  values ('set_results_open', jsonb_build_object('tournament', p_tournament, 'open_at', p_open_at), v_actor);
  return jsonb_build_object('ok', true, 'results_open_at', p_open_at);
end $$;
revoke all on function public.gt_staff_set_results_open_v1(uuid, timestamptz) from public, anon;
grant execute on function public.gt_staff_set_results_open_v1(uuid, timestamptz) to authenticated;

-- Referee board tells the page when results open (banner + clear message).
do $do$
declare d text;
begin
  d := pg_get_functiondef('public.gt_referee_board_v1(text, text, uuid)'::regprocedure);
  d := replace(d, $x$'ok', true, 'now', now(), 'tables'$x$,
    $x$'ok', true, 'now', now(), 'results_open_at', (select t.results_open_at from gt_tournaments t where t.id = (c.acc).tournament_id), 'tables'$x$);
  if position('results_open_at' in d) = 0 then raise exception 'referee board patch did not apply'; end if;
  execute d;
end $do$;

-- ZEER GO KYU WAR 2026: referees can enter results from 07:00 on 5 Dec 2026 (Bangkok).
update public.gt_tournaments set results_open_at = '2026-12-05 07:00:00+07' where id = 'ce1382d9-1e1f-4697-8fe4-6a1a347d91eb';
