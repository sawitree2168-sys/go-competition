-- Internal draft selection only. No public publication.
create table gt_elo_internal.draft_selection(
 singleton boolean primary key default true check(singleton),
 run_id uuid not null references gt_elo_internal.replay_runs(run_id),
 changed_at timestamptz not null default now()
);
create table gt_elo_internal.selection_history(
 id bigint generated always as identity primary key,
 previous_run_id uuid references gt_elo_internal.replay_runs(run_id),
 next_run_id uuid not null references gt_elo_internal.replay_runs(run_id),
 reason text not null check(length(trim(reason))>0),
 changed_at timestamptz not null default now(),
 actor text not null default current_user
);
alter table gt_elo_internal.draft_selection enable row level security;
alter table gt_elo_internal.selection_history enable row level security;
revoke all on gt_elo_internal.draft_selection,gt_elo_internal.selection_history from public,anon,authenticated,service_role;
create function gt_elo_internal.select_draft(p_run uuid,p_expected uuid,p_reason text)
returns boolean language plpgsql security invoker set search_path=pg_catalog,gt_elo_internal as $$
declare prev uuid; r replay_runs%rowtype;
begin
 if p_reason is null or length(trim(p_reason))=0 then raise exception 'Reason required'; end if;
 perform pg_advisory_xact_lock(723641,7);
 select run_id into prev from draft_selection where singleton;
 if prev is distinct from p_expected then raise exception 'Draft selection changed'; end if;
 if prev=p_run then return false; end if;
 select * into strict r from replay_runs where run_id=p_run;
 if r.status<>'draft' or r.match_count<>(select count(*) from replay_matches where run_id=p_run)
 or r.event_count<>(select count(distinct event_id) from replay_matches where run_id=p_run)
 or r.athlete_count<>(select count(*) from athlete_scores where run_id=p_run)
 or r.match_count<>(select coalesce(sum(wins),0) from event_scores where run_id=p_run)
 or r.match_count<>(select coalesce(sum(losses),0) from event_scores where run_id=p_run)
 or 0<>(select coalesce(sum(delta_q),0) from event_scores where run_id=p_run)
 then raise exception 'Incomplete or inconsistent draft'; end if;
 if exists(with chain as(select *,lag(after_q) over(partition by go_id order by event_date,event_id) prior_after,row_number() over(partition by go_id order by event_date desc,event_id desc) latest from event_scores where run_id=p_run)
 select 1 from chain c left join athlete_scores a on a.run_id=c.run_id and a.go_id=c.go_id
 where a.go_id is null or (c.prior_after is not null and c.prior_after<>c.before_q) or (c.prior_after is null and a.seed_q<>c.before_q) or (c.latest=1 and a.score_q<>c.after_q))
 then raise exception 'Broken score chain';end if;
 insert into draft_selection(singleton,run_id) values(true,p_run) on conflict(singleton) do update set run_id=excluded.run_id,changed_at=now();
 insert into selection_history(previous_run_id,next_run_id,reason) values(prev,p_run,p_reason);
 return true;
end $$;
revoke all on function gt_elo_internal.select_draft(uuid,uuid,text) from public,anon,authenticated,service_role;
