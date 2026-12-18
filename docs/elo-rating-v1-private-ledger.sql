create schema gt_elo_internal;
revoke all on schema gt_elo_internal from public,anon,authenticated,service_role;
create table gt_elo_internal.replay_runs(
 run_id uuid primary key default gen_random_uuid(),
 fingerprint text not null unique check(length(fingerprint)=64),
 rules_version text not null,
 status text not null default 'draft' check(status='draft'),
 created_at timestamptz not null default now(),
 match_count integer not null check(match_count>0),
 event_count integer not null check(event_count>0),
 athlete_count integer not null check(athlete_count>0),
 notes text not null
);
create table gt_elo_internal.replay_matches(
 run_id uuid not null references gt_elo_internal.replay_runs(run_id),
 match_id text not null,event_id text not null,event_date date not null,
 division text not null,round_label text not null,
 seed integer not null check(seed in(10,20,70,280,450,650,850)),
 a_go text not null,b_go text not null,w_go text not null,
 primary key(run_id,match_id),
 check(a_go<>b_go and w_go in(a_go,b_go))
);
create table gt_elo_internal.event_scores(
 run_id uuid not null references gt_elo_internal.replay_runs(run_id),
 event_id text not null,event_date date not null,go_id text not null,
 before_q integer not null check(before_q>=0),delta_q integer not null,
 floor_adjustment_q integer not null check(floor_adjustment_q>=0),
 after_q integer not null check(after_q>=0),
 wins integer not null check(wins>=0),losses integer not null check(losses>=0),
 primary key(run_id,event_id,go_id),
 check(wins+losses>0),
 check(after_q=before_q+delta_q+floor_adjustment_q),
 check(after_q=greatest(case when before_q>=40 then 40 else 0 end,before_q+delta_q))
);
create table gt_elo_internal.athlete_scores(
 run_id uuid not null references gt_elo_internal.replay_runs(run_id),
 go_id text not null,seed_q integer not null check(seed_q>=0),
 first_event_id text not null,first_event_date date not null,
 score_q integer not null check(score_q>=0),
 primary key(run_id,go_id),
 foreign key(run_id,first_event_id,go_id) references gt_elo_internal.event_scores(run_id,event_id,go_id)
);
alter table gt_elo_internal.replay_runs enable row level security;
alter table gt_elo_internal.replay_matches enable row level security;
alter table gt_elo_internal.event_scores enable row level security;
alter table gt_elo_internal.athlete_scores enable row level security;
revoke all on all tables in schema gt_elo_internal from public,anon,authenticated,service_role;
comment on schema gt_elo_internal is 'Private draft ELO replay storage; no public API, no athlete rank or registration updates. All _q amounts are quarter-point integers.';
comment on table gt_elo_internal.replay_runs is 'One draft per fingerprint of rules and canonical source snapshot; approval/publication is intentionally not implemented.';
