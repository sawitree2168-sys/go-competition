-- สถิติการเข้าชมสาธารณะ (19 Dec 2026, owner approved the page list). Counts openings, not people.
-- Public: totals per page group, certificate downloads, and event/news pages with 100+ views.
-- Never public: account, login, register, applications, result submission, prize money/payout, menu, staff pages,
-- per-athlete figures, per-day figures. Those stay in gt_staff_usage_v1.
create table if not exists gt_private.public_visits_cache_v1 (
  one boolean primary key default true check (one),
  data jsonb not null,
  refreshed_at timestamptz not null default now()
);
alter table gt_private.public_visits_cache_v1 enable row level security;

-- Page group of one usage row; null = not shown to the public and not in the public total.
create or replace function gt_private.public_visit_group_v1(p_feature text, p_path text)
returns text language sql immutable set search_path to 'pg_catalog' as $$
  select case
    when p_path ~ '^/(results/submit|stats/visits)(/|$)' or p_path ~ '^/tournaments/[^/]+/register(/|$)' then null
    when p_feature = 'view_home' then 'home'
    when p_feature = 'view_athlete_profile' then 'profiles'
    when p_feature = 'view_directory' then 'directory'
    when p_feature = 'view_tournaments' then 'tournaments'
    when p_feature = 'view_live_results' then 'live'
    when p_feature in ('view_results', 'view_wall_history') then 'results'
    when p_feature in ('view_stats', 'view_head_to_head') or (p_feature = 'view_other' and p_path ~ '^/elo-rating(/|$)') then 'stats'
    when p_feature = 'view_go_fan' then 'go_fan'
    when p_feature = 'view_news' then 'news'
    when p_feature = 'view_other' and p_path ~ '^/gallery(/|$)' then 'gallery'
    when (p_feature = 'view_institution' and p_path ~ '^/institutions(/|$)')
      or (p_feature = 'view_other' and p_path ~ '^/(kyu-check|about|faq|sponsors)(/|$)') then 'info'
  end
$$;

-- One small answer for every visitor; recounted at most once every 5 minutes however many people are on the site.
create or replace function public.gt_public_visits_v1()
returns jsonb language plpgsql security definer set search_path to 'pg_catalog' as $$
declare v jsonb; v_at timestamptz;
begin
  select c.data, c.refreshed_at into v, v_at from gt_private.public_visits_cache_v1 c;
  if v is not null and (v_at > now() - interval '5 minutes' or not pg_try_advisory_xact_lock(hashtextextended('gt_public_visits_v1', 0))) then
    return v;
  end if;
  with u as materialized (
    select gt_private.public_visit_group_v1(feature, path) g, path from gt_private.usage_events_v1 where feature like 'view\_%'
  ), grp as (select g, count(*) n from u where g is not null group by g),
  pages as (
    select substring(path from '^(/tournaments/[0-9a-f-]{36}|/news/[^/]+)') p, count(*) n
    from u where g in ('tournaments', 'live', 'news') group by 1
  )
  select jsonb_build_object(
    'since', (select min((at at time zone 'Asia/Bangkok')::date) from gt_private.usage_events_v1),
    'total', coalesce((select sum(n) from grp), 0),
    'certificates', (select count(*) from gt_private.usage_events_v1 where feature = 'cert_download'),
    'groups', coalesce((select jsonb_agg(jsonb_build_object('key', g, 'n', n) order by n desc) from grp), '[]'::jsonb),
    'pages', coalesce((select jsonb_object_agg(p, n) from pages where p is not null and n >= 100), '{}'::jsonb)
  ) into v;
  insert into gt_private.public_visits_cache_v1(one, data, refreshed_at) values (true, v, now())
  on conflict (one) do update set data = excluded.data, refreshed_at = excluded.refreshed_at;
  return v;
end $$;
revoke all on function gt_private.public_visit_group_v1(text, text) from public;
revoke all on function public.gt_public_visits_v1() from public;
grant execute on function public.gt_public_visits_v1() to anon, authenticated;
