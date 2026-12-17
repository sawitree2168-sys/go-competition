-- Public release snapshot only; deliberately empty until separately approved.
create table public.gt_elo_published_profiles_v1 (
 go_id text primary key,
 published_at timestamptz not null,
 score_q integer not null check(score_q>=0),
 seed_q integer not null check(seed_q>=0),
 events jsonb not null check(jsonb_typeof(events)='array'),
 check(length(trim(go_id))>0)
);
alter table public.gt_elo_published_profiles_v1 enable row level security;
revoke all on public.gt_elo_published_profiles_v1 from public,anon,authenticated,service_role;
grant select on public.gt_elo_published_profiles_v1 to anon,authenticated;
create policy elo_published_read on public.gt_elo_published_profiles_v1 for select to anon,authenticated using(true);
comment on table public.gt_elo_published_profiles_v1 is 'Explicitly approved public profile snapshots only. No draft view, trigger, copy or publish action in step 9. events contains event_id,title,event_date,before_q,delta_q,floor_adjustment_q,after_q,wins,losses.';
