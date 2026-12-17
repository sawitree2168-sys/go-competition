-- Prevent duplicate semantic games in the same replay, regardless of source ID or color.
-- Seed is the current normalized division bucket; same pair/round in other divisions is allowed.
create unique index replay_matches_semantic_unique_v1
on gt_elo_internal.replay_matches
(run_id,event_id,seed,lower(regexp_replace(trim(round_label),'[[:space:]]+',' ','g')),least(upper(trim(a_go)),upper(trim(b_go))),greatest(upper(trim(a_go)),upper(trim(b_go))));
-- Index to support cross-source review, not automatic merging.
create index replay_matches_pair_date_v1 on gt_elo_internal.replay_matches
(event_date,least(upper(trim(a_go)),upper(trim(b_go))),greatest(upper(trim(a_go)),upper(trim(b_go))));
