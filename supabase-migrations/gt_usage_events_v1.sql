-- สถิติการใช้งาน (6 Dec 2026) — applied to production as migrations gt_usage_events_v1 + gt_usage_events_v1_organizers.
-- Every public page view / download = one row (counted per use). Written by the browser via public.gt_track_v1.
create table if not exists gt_private.usage_events_v1 (
  id bigserial primary key,
  at timestamptz not null default now(),
  feature text not null,
  path text,
  tournament_id uuid,
  athlete_id uuid,
  detail jsonb not null default '{}'::jsonb
);
create index if not exists usage_events_v1_at on gt_private.usage_events_v1 (at);
create index if not exists usage_events_v1_feature_at on gt_private.usage_events_v1 (feature, at);
create index if not exists usage_events_v1_cert on gt_private.usage_events_v1 (tournament_id, athlete_id) where feature = 'cert_download';
alter table gt_private.usage_events_v1 enable row level security;

create or replace function public.gt_track_v1(p_feature text, p_path text default null, p_tournament uuid default null, p_athlete uuid default null, p_detail jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path to 'public', 'gt_private' as $$
begin
  if p_feature is null or p_feature !~ '^[a-z_]{2,40}$' then return; end if;
  insert into gt_private.usage_events_v1 (feature, path, tournament_id, athlete_id, detail)
  values (p_feature, left(p_path, 300), p_tournament, p_athlete,
          case when p_detail is null or jsonb_typeof(p_detail) <> 'object' or length(p_detail::text) > 500 then '{}'::jsonb else p_detail end);
end $$;
revoke all on function public.gt_track_v1(text, text, uuid, uuid, jsonb) from public;
grant execute on function public.gt_track_v1(text, text, uuid, uuid, jsonb) to anon, authenticated;

-- System owner or any active organizer member: uses per feature / per day, and certificate downloads for one event.
create or replace function public.gt_staff_usage_v1(p_days int default 7, p_event uuid default null)
returns jsonb language plpgsql stable security definer set search_path to 'public', 'gt_private' as $$
declare v_from timestamptz; v_event uuid := p_event; v_cert jsonb;
begin
  if not (public.gt_is_platform_admin_v1() or exists (select 1 from gt_organizer_members m where m.user_id = auth.uid() and m.active)) then raise exception 'NOT_ALLOWED'; end if;
  v_from := (date_trunc('day', now() at time zone 'Asia/Bangkok') - make_interval(days => greatest(coalesce(p_days, 7), 1) - 1)) at time zone 'Asia/Bangkok';
  if v_event is null then select t.id into v_event from gt_tournaments t where t.published and t.certificates_open order by t.event_date desc nulls last limit 1; end if;
  if v_event is not null then
    with s as (
      select (e->>'a')::uuid athlete, coalesce(nullif(e->>'name', ''), a.full_name) pname, d.name division, nullif(c.pool, '') pool,
             case when e->>'kind' = 'medal' or (e->>'kind' = 'placement' and (e->>'pos')::int <= 6) then 'award' else 'participation' end grp
      from gt_private.cert_confirm_v2 c join gt_divisions d on d.id = c.division_id
      cross join lateral jsonb_array_elements(c.snapshot) e
      left join gt_athletes a on a.id = (e->>'a')::uuid
      where c.tournament_id = v_event
    ), dl as (
      select u.athlete_id, count(*) n from gt_private.usage_events_v1 u
      where u.feature = 'cert_download' and u.tournament_id = v_event group by u.athlete_id
    )
    select jsonb_build_object('event', v_event, 'title', (select t.title from gt_tournaments t where t.id = v_event),
      'groups', coalesce((select jsonb_agg(jsonb_build_object('grp', g.grp, 'total', g.total, 'downloaded', g.downloaded, 'times', g.times)) from (
        select s.grp, count(*) total, count(dl.athlete_id) downloaded, coalesce(sum(dl.n), 0) times from s left join dl on dl.athlete_id = s.athlete group by s.grp) g), '[]'),
      'missing', coalesce((select jsonb_agg(jsonb_build_object('name', s.pname, 'division', s.division, 'pool', s.pool, 'grp', s.grp) order by s.grp, s.division, s.pname)
        from s left join dl on dl.athlete_id = s.athlete where dl.athlete_id is null), '[]'))
    into v_cert;
  end if;
  return jsonb_build_object(
    'from', v_from,
    'features', coalesce((select jsonb_agg(jsonb_build_object('feature', f.feature, 'n', f.n) order by f.n desc) from (
      select u.feature, count(*) n from gt_private.usage_events_v1 u where u.at >= v_from group by u.feature) f), '[]'),
    'days', coalesce((select jsonb_agg(jsonb_build_object('day', x.d, 'n', x.n) order by x.d) from (
      select (u.at at time zone 'Asia/Bangkok')::date d, count(*) n from gt_private.usage_events_v1 u where u.at >= v_from group by 1) x), '[]'),
    'events', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'title', t.title) order by t.event_date desc nulls last) from gt_tournaments t where t.published and t.certificates_open), '[]'),
    'cert', v_cert);
end $$;
revoke all on function public.gt_staff_usage_v1(int, uuid) from public;
grant execute on function public.gt_staff_usage_v1(int, uuid) to authenticated;
