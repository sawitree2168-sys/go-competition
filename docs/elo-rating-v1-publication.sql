create table gt_elo_internal.publication_history(
 id bigint generated always as identity primary key,
 run_id uuid references gt_elo_internal.replay_runs(run_id),
 action text not null check(action in ('publish','unpublish')),
 reason text not null check(length(trim(reason))>=5),
 actor_user uuid not null,
 changed_at timestamptz not null default now(),
 athlete_count integer not null check(athlete_count>=0)
);
alter table gt_elo_internal.publication_history enable row level security;
revoke all on gt_elo_internal.publication_history from public,anon,authenticated,service_role;
create function public.gt_admin_elo_publication_status_v1() returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
declare last_action jsonb;
begin
 perform gt_private.elo_admin_guard_v1();
 select to_jsonb(h) - 'actor_user' into last_action from gt_elo_internal.publication_history h order by id desc limit 1;
 return jsonb_build_object('last_action',last_action,'count',(select count(*) from public.gt_elo_published_profiles_v1));
end $$;
create function public.gt_admin_elo_publish_v1(p_run uuid,p_expected_publication bigint,p_reason text,p_confirm text) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
declare sel uuid; r gt_elo_internal.replay_runs%rowtype; n integer; previous_id bigint;
begin
 perform gt_private.elo_admin_guard_v1();
 if p_confirm is distinct from 'PUBLISH' or length(trim(coalesce(p_reason,'')))<5 then raise exception 'CONFIRMATION_REQUIRED';end if;
 perform pg_advisory_xact_lock(723641,7);
 select max(id) into previous_id from gt_elo_internal.publication_history;
 if previous_id is distinct from p_expected_publication then raise exception 'PUBLICATION_CHANGED';end if;
 select run_id into sel from gt_elo_internal.draft_selection where singleton;
 if sel is distinct from p_run or p_run is null then raise exception 'Draft selection changed';end if;
 select * into strict r from gt_elo_internal.replay_runs where run_id=p_run;
 if r.status<>'draft' or r.match_count<>(select count(*) from gt_elo_internal.replay_matches where run_id=p_run)
 or r.event_count<>(select count(distinct event_id) from gt_elo_internal.replay_matches where run_id=p_run)
 or r.athlete_count<>(select count(*) from gt_elo_internal.athlete_scores where run_id=p_run)
 or r.match_count<>(select coalesce(sum(wins),0) from gt_elo_internal.event_scores where run_id=p_run)
 or r.match_count<>(select coalesce(sum(losses),0) from gt_elo_internal.event_scores where run_id=p_run)
 or 0<>(select coalesce(sum(delta_q),0) from gt_elo_internal.event_scores where run_id=p_run)
 then raise exception 'Incomplete or inconsistent draft';end if;
 if exists(with chain as(select *,lag(after_q) over(partition by go_id order by event_date,event_id) prior_after,row_number() over(partition by go_id order by event_date desc,event_id desc) latest from gt_elo_internal.event_scores where run_id=p_run)
 select 1 from chain c left join gt_elo_internal.athlete_scores a on a.run_id=c.run_id and a.go_id=c.go_id
 where a.go_id is null or (c.prior_after is not null and c.prior_after<>c.before_q) or (c.prior_after is null and a.seed_q<>c.before_q) or (c.latest=1 and a.score_q<>c.after_q))
 then raise exception 'Broken score chain';end if;
 delete from public.gt_elo_published_profiles_v1 where true;
 insert into public.gt_elo_published_profiles_v1(go_id,published_at,score_q,seed_q,events)
 select a.go_id,now(),a.score_q,a.seed_q,
 (select jsonb_agg(jsonb_build_object('event_id',s.event_id,'title',coalesce(e.title,s.event_id),'event_date',s.event_date,'before_q',s.before_q,'delta_q',s.delta_q,'floor_adjustment_q',s.floor_adjustment_q,'after_q',s.after_q,'wins',s.wins,'losses',s.losses) order by s.event_date desc,s.event_id desc) from gt_elo_internal.event_scores s left join public.gt_history_events e on e.id=s.event_id where s.run_id=a.run_id and s.go_id=a.go_id)
 from gt_elo_internal.athlete_scores a where a.run_id=p_run;
 get diagnostics n=row_count;
 if n<>r.athlete_count then raise exception 'Publication count mismatch';end if;
 insert into gt_elo_internal.publication_history(run_id,action,reason,actor_user,athlete_count) values(p_run,'publish',left(trim(p_reason),500),auth.uid(),n);
 return jsonb_build_object('count',n);
end $$;
create function public.gt_admin_elo_unpublish_v1(p_expected_publication bigint,p_reason text,p_confirm text) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
declare previous_id bigint; previous_run uuid; n integer;
begin
 perform gt_private.elo_admin_guard_v1();
 if p_confirm is distinct from 'UNPUBLISH' or length(trim(coalesce(p_reason,'')))<5 then raise exception 'CONFIRMATION_REQUIRED';end if;
 perform pg_advisory_xact_lock(723641,7);
 select id,run_id into previous_id,previous_run from gt_elo_internal.publication_history order by id desc limit 1;
 if previous_id is distinct from p_expected_publication then raise exception 'PUBLICATION_CHANGED';end if;
 delete from public.gt_elo_published_profiles_v1 where true;
 get diagnostics n=row_count;
 insert into gt_elo_internal.publication_history(run_id,action,reason,actor_user,athlete_count) values(previous_run,'unpublish',left(trim(p_reason),500),auth.uid(),n);
 return jsonb_build_object('count',0);
end $$;
revoke all on function public.gt_admin_elo_publication_status_v1(),public.gt_admin_elo_publish_v1(uuid,bigint,text,text),public.gt_admin_elo_unpublish_v1(bigint,text,text) from public,anon,authenticated,service_role;
grant execute on function public.gt_admin_elo_publication_status_v1(),public.gt_admin_elo_publish_v1(uuid,bigint,text,text),public.gt_admin_elo_unpublish_v1(bigint,text,text) to authenticated;
