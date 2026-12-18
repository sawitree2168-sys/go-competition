-- LIVE MATCH STATUS & NOTIFICATION V1 (18 Dec 2026). Guide: docs/LIVE_MATCH_STATUS_V1.md
-- Adds settings + "results checked" marks only. Results stay in gt_matches (single source of truth).

-- Per-event settings. No row = defaults (status on, no OpenChat).
create table if not exists public.gt_live_status_settings_v1 (
  tournament_id uuid primary key references public.gt_tournaments(id) on delete cascade,
  enabled boolean not null default true,
  show_message boolean not null default true,
  show_table boolean not null default true,
  notify_3 boolean not null default true,
  notify_2 boolean not null default true,
  notify_1 boolean not null default true,
  notify_complete boolean not null default true,
  notify_new_round boolean not null default true,
  reminder_text text check (reminder_text is null or char_length(reminder_text) <= 160),
  openchat_enabled boolean not null default false,
  openchat_name text check (openchat_name is null or char_length(openchat_name) <= 80),
  openchat_url text check (openchat_url is null or (char_length(openchat_url) <= 300 and openchat_url ~* '^https://(line\.me|lin\.ee|openchat\.line\.me)/[^\s<>"]+$')),
  updated_at timestamptz not null default now(),
  updated_by uuid
);
alter table public.gt_live_status_settings_v1 enable row level security;
revoke all on public.gt_live_status_settings_v1 from anon, authenticated;

-- "ผลถูกต้องแล้ว" pressed by the pairing admin. Stops counting by itself when a result of the round is corrected later.
create table if not exists public.gt_round_confirm_v1 (
  division_id uuid not null references public.gt_divisions(id) on delete cascade,
  pool text not null default '',
  round integer not null check (round > 0),
  confirmed_at timestamptz not null default now(),
  confirmed_by uuid,
  primary key (division_id, pool, round)
);
alter table public.gt_round_confirm_v1 enable row level security;
revoke all on public.gt_round_confirm_v1 from anon, authenticated;

create or replace function public.gt_staff_confirm_round_v1(p_division uuid, p_pool text, p_round integer, p_confirmed boolean)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_actor uuid := gt_require_tournament_staff_v1((select d.tournament_id from gt_divisions d where d.id = p_division));
begin
  if p_confirmed then
    if not exists (select 1 from gt_matches m where m.division_id = p_division and coalesce(m.pool_label, '') = coalesce(p_pool, '') and m.round_number = p_round and m.state = 'verified')
       or exists (select 1 from gt_matches m where m.division_id = p_division and coalesce(m.pool_label, '') = coalesce(p_pool, '') and m.round_number = p_round and m.state not in ('verified', 'void')) then
      return jsonb_build_object('ok', false, 'error', 'ROUND_NOT_COMPLETE');
    end if;
    insert into gt_round_confirm_v1 (division_id, pool, round, confirmed_by) values (p_division, coalesce(p_pool, ''), p_round, v_actor)
    on conflict (division_id, pool, round) do update set confirmed_at = clock_timestamp(), confirmed_by = excluded.confirmed_by;
  else
    delete from gt_round_confirm_v1 where division_id = p_division and pool = coalesce(p_pool, '') and round = p_round;
  end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.gt_staff_live_settings_v1(p_tournament uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform gt_private.organizer_area_require_v1();
  perform gt_require_tournament_staff_v1(p_tournament);
  return (select to_jsonb(s) - 'updated_by' from gt_live_status_settings_v1 s where s.tournament_id = p_tournament);
end $$;

create or replace function public.gt_staff_set_live_settings_v1(p_tournament uuid, p jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_actor uuid; v_url text := nullif(btrim(p->>'openchat_url'), ''); v_name text := nullif(btrim(p->>'openchat_name'), ''); v_rem text := nullif(btrim(p->>'reminder_text'), '');
begin
  perform gt_private.organizer_area_require_v1();
  v_actor := gt_require_tournament_staff_v1(p_tournament);
  if v_url is not null and (char_length(v_url) > 300 or v_url !~* '^https://(line\.me|lin\.ee|openchat\.line\.me)/[^\s<>"]+$') then
    return jsonb_build_object('ok', false, 'error', 'OPENCHAT_URL');
  end if;
  if char_length(v_name) > 80 or char_length(v_rem) > 160 then return jsonb_build_object('ok', false, 'error', 'TOO_LONG'); end if;
  insert into gt_live_status_settings_v1 as s (tournament_id, enabled, show_message, show_table, notify_3, notify_2, notify_1,
      notify_complete, notify_new_round, reminder_text, openchat_enabled, openchat_name, openchat_url, updated_at, updated_by)
  values (p_tournament, coalesce((p->>'enabled')::boolean, true), coalesce((p->>'show_message')::boolean, true), coalesce((p->>'show_table')::boolean, true),
      coalesce((p->>'notify_3')::boolean, true), coalesce((p->>'notify_2')::boolean, true), coalesce((p->>'notify_1')::boolean, true),
      coalesce((p->>'notify_complete')::boolean, true), coalesce((p->>'notify_new_round')::boolean, true), v_rem,
      v_url is not null and coalesce((p->>'openchat_enabled')::boolean, false), v_name, v_url, clock_timestamp(), v_actor)
  on conflict (tournament_id) do update set enabled = excluded.enabled, show_message = excluded.show_message, show_table = excluded.show_table,
      notify_3 = excluded.notify_3, notify_2 = excluded.notify_2, notify_1 = excluded.notify_1, notify_complete = excluded.notify_complete,
      notify_new_round = excluded.notify_new_round, reminder_text = excluded.reminder_text, openchat_enabled = excluded.openchat_enabled,
      openchat_name = excluded.openchat_name, openchat_url = excluded.openchat_url, updated_at = excluded.updated_at, updated_by = excluded.updated_by;
  return jsonb_build_object('ok', true);
end $$;

-- Public, read-only: counts per division and pool for its latest round. No names, no results, no internal notes.
create or replace function public.gt_public_live_status_v1(p_tournament uuid)
returns jsonb language sql stable security definer set search_path to 'public' as $$
with ev as (
  select t.id from gt_tournaments t where t.id = p_tournament
    and ((t.published and not t.pairing_preview) or gt_can_manage_tournament_v1(t.id))
), s as (
  select coalesce(x.enabled, true) enabled, coalesce(x.show_message, true) show_message, coalesce(x.show_table, true) show_table,
    coalesce(x.notify_3, true) notify_3, coalesce(x.notify_2, true) notify_2, coalesce(x.notify_1, true) notify_1,
    coalesce(x.notify_complete, true) notify_complete, coalesce(x.notify_new_round, true) notify_new_round, x.reminder_text,
    case when x.openchat_enabled and x.openchat_url is not null then x.openchat_url end openchat_url,
    case when x.openchat_enabled and x.openchat_url is not null then x.openchat_name end openchat_name
  from ev left join gt_live_status_settings_v1 x on x.tournament_id = ev.id
), g as (
  select m.division_id, coalesce(m.pool_label, '') pool, m.round_number r, m.state, m.board_number, m.created_at, m.verified_at
  from gt_matches m join ev on ev.id = m.tournament_id where m.state <> 'void'
), b as (
  select y.division_id, coalesce(y.pool_label, '') pool, y.round_number r, y.created_at from gt_byes y join ev on ev.id = y.tournament_id
), latest as (
  select division_id, pool, max(r) r from (select division_id, pool, r from g union all select division_id, pool, r from b) z group by 1, 2
), agg as (
  select l.division_id, l.pool, l.r,
    count(g.state) total,
    count(*) filter (where g.state = 'submitted') review,
    count(*) filter (where g.state = 'verified') verified,
    count(*) filter (where g.state = 'pending') pending,
    min(g.board_number) filter (where g.state = 'pending') pending_board,
    min(g.created_at) published_at, max(g.verified_at) last_result
  from latest l left join g on g.division_id = l.division_id and g.pool = l.pool and g.r = l.r
  group by 1, 2, 3
)
select jsonb_build_object(
  'now', now(),
  'settings', to_jsonb(s),
  'rows', case when s.enabled then coalesce((select jsonb_agg(jsonb_build_object(
      'division_id', a.division_id, 'pool', a.pool, 'round', a.r,
      'planned', coalesce(nullif(d.pool_total_rounds->>a.pool, '')::int, d.total_rounds::int, 5),
      'total', a.total, 'reported', a.review + a.verified, 'review', a.review, 'pending', a.pending,
      'byes', (select count(*) from b where b.division_id = a.division_id and b.pool = a.pool and b.r = a.r),
      'pending_board', case when s.show_table and a.pending = 1 then a.pending_board end,
      'started', exists (select 1 from gt_round_clock_v1 k where k.division_id = a.division_id and k.pool = a.pool and k.round = a.r),
      'confirmed', a.total > 0 and a.pending = 0 and a.review = 0 and exists (select 1 from gt_round_confirm_v1 c
          where c.division_id = a.division_id and c.pool = a.pool and c.round = a.r and c.confirmed_at >= a.last_result),
      'published_at', a.published_at, 'updated_at', greatest(a.published_at, a.last_result)
    ) order by a.division_id, a.pool) from agg a join gt_divisions d on d.id = a.division_id), '[]'::jsonb) else '[]'::jsonb end)
from s
$$;

revoke all on function public.gt_staff_confirm_round_v1(uuid, text, integer, boolean) from public, anon;
revoke all on function public.gt_staff_live_settings_v1(uuid) from public, anon;
revoke all on function public.gt_staff_set_live_settings_v1(uuid, jsonb) from public, anon;
revoke all on function public.gt_public_live_status_v1(uuid) from public;
grant execute on function public.gt_staff_confirm_round_v1(uuid, text, integer, boolean), public.gt_staff_live_settings_v1(uuid), public.gt_staff_set_live_settings_v1(uuid, jsonb) to authenticated;
grant execute on function public.gt_public_live_status_v1(uuid) to anon, authenticated;

-- Same fingerprint as before plus: results checked, referee clock started, live settings changed.
create or replace function public.gt_division_live_v1(p_division uuid)
returns text language sql stable security definer set search_path to 'public' as $$
  select case when exists (
    select 1 from gt_divisions d join gt_tournaments t on t.id = d.tournament_id
    where d.id = p_division and ((t.published and (not t.pairing_preview or public.gt_can_manage_tournament_v1(t.id))) or gt_can_manage_tournament_v1(t.id))
  ) then md5(
    coalesce((select string_agg(concat_ws(':', m.id, m.state, m.round_number, m.board_number, m.black_athlete_id, m.white_athlete_id,
                                          m.winner_athlete_id, m.result_code, m.result_margin,
                                          (m.black_checkin_at is not null), (m.white_checkin_at is not null)), ',' order by m.id)
              from gt_matches m where m.division_id = p_division), '')
    || '|' || coalesce((select string_agg(concat_ws(':', b.round_number, b.athlete_id, b.pool_label), ',' order by b.round_number, b.athlete_id)
              from gt_byes b where b.division_id = p_division), '')
    || '|' || coalesce((select string_agg(concat_ws(':', r.athlete_id, r.registration_status, r.pool_label), ',' order by r.athlete_id)
              from gt_registrations r where r.division_id = p_division), '')
    || '|' || coalesce((select count(*)::text || ':' || coalesce(max(a.created_at)::text, '')
              from gt_announcements a join gt_divisions d on d.tournament_id = a.tournament_id where d.id = p_division), '')
    || '|' || coalesce((select string_agg(concat_ws(':', c.pool, c.round, c.confirmed_at), ',' order by c.pool, c.round)
              from gt_round_confirm_v1 c where c.division_id = p_division), '')
    || '|' || coalesce((select string_agg(concat_ws(':', k.pool, k.round), ',' order by k.pool, k.round)
              from gt_round_clock_v1 k where k.division_id = p_division), '')
    || '|' || coalesce((select s.updated_at::text from gt_live_status_settings_v1 s join gt_divisions d on d.tournament_id = s.tournament_id where d.id = p_division), '')
  ) end
$$;
