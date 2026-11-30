-- กำหนดการแต่ละรุ่น (ครูเล็ก 1 Dec 2026): end time of every round and one break (พักกลางวัน / พักการแข่งขัน)
-- on top of gt_division_day_v1's start times and ceremony time. Additive only.
alter table public.gt_division_day_v1 add column if not exists round_ends text[] not null default '{}';
alter table public.gt_division_day_v1 add column if not exists break_from text;
alter table public.gt_division_day_v1 add column if not exists break_to text;
alter table public.gt_division_day_v1 add column if not exists break_label text;

create or replace function public.gt_staff_set_division_schedule_v1(
  p_division uuid, p_round_times text[], p_round_ends text[], p_ceremony text,
  p_break_from text, p_break_to text, p_break_label text)
returns void language plpgsql security definer set search_path = public as $$
declare v_t uuid; v_actor uuid; v_s text[]; v_e text[];
begin
  select tournament_id into v_t from gt_divisions where id = p_division;
  if v_t is null then raise exception 'DIVISION_NOT_FOUND'; end if;
  v_actor := gt_require_tournament_staff_v1(v_t);
  select coalesce(array_agg(coalesce(gt_private.hhmm(btrim(x)), '') order by i), '{}') into v_s
    from unnest(coalesce(p_round_times, '{}')) with ordinality u(x, i) where i <= 12;
  select coalesce(array_agg(coalesce(gt_private.hhmm(btrim(x)), '') order by i), '{}') into v_e
    from unnest(coalesce(p_round_ends, '{}')) with ordinality u(x, i) where i <= 12;
  insert into gt_division_day_v1 (division_id, round_times, round_ends, ceremony_at, break_from, break_to, break_label, updated_at, updated_by)
  values (p_division, v_s, v_e, gt_private.hhmm(btrim(coalesce(p_ceremony, ''))),
    gt_private.hhmm(btrim(coalesce(p_break_from, ''))), gt_private.hhmm(btrim(coalesce(p_break_to, ''))),
    nullif(left(btrim(coalesce(p_break_label, '')), 40), ''), now(), v_actor)
  on conflict (division_id) do update set round_times = excluded.round_times, round_ends = excluded.round_ends,
    ceremony_at = excluded.ceremony_at, break_from = excluded.break_from, break_to = excluded.break_to,
    break_label = excluded.break_label, updated_at = now(), updated_by = v_actor;
end $$;
revoke all on function public.gt_staff_set_division_schedule_v1(uuid, text[], text[], text, text, text, text) from public, anon;
grant execute on function public.gt_staff_set_division_schedule_v1(uuid, text[], text[], text, text, text, text) to authenticated;

create or replace function public.gt_staff_event_day_v1(p_tournament uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $function$
begin
  if not gt_can_manage_tournament_v1(p_tournament) then raise exception 'NOT_STAFF'; end if;
  return jsonb_build_object(
    'days', coalesce((select jsonb_agg(jsonb_build_object('division_id', y.division_id, 'round_times', y.round_times,
              'round_ends', y.round_ends, 'break_from', y.break_from, 'break_to', y.break_to, 'break_label', y.break_label,
              'ceremony_at', y.ceremony_at, 'medals_done_at', y.medals_done_at, 'photo_done_at', y.photo_done_at))
            from gt_division_day_v1 y join gt_divisions d on d.id = y.division_id where d.tournament_id = p_tournament), '[]'::jsonb),
    'calls', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'division_id', c.division_id, 'pool', c.pool_label,
              'round', c.round_number, 'kind', c.kind, 'note', c.note, 'referee', c.referee_name, 'created_at', c.created_at) order by c.created_at)
            from gt_referee_calls_v1 c where c.tournament_id = p_tournament and c.resolved_at is null
              and c.created_at > now() - interval '12 hours'), '[]'::jsonb));
end $function$;
