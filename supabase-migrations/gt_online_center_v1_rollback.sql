-- Undo gt_online_center_v1.sql. Deletes ONLY what it added (event types, approvals, playing-site IDs, links, players' reports).
-- Results waiting for a referee go back to "pending"; confirmed results are not touched.
drop trigger if exists gt_elo_match_gate_v1 on gt_elo_internal.replay_matches;
drop trigger if exists gt_elo_publish_gate_v1 on gt_elo_internal.publication_history;
drop trigger if exists gt_web_application_online_guard_v1 on public.gt_web_applications;
update public.gt_matches m set state = 'pending' where m.state = 'submitted' and exists (select 1 from public.gt_match_reports_v1 r where r.match_id = m.id);
do $$
declare x record; v text; f regprocedure;
begin
  for x in select * from (values
    ('gt_private.history_level_timeline_v1(text)', ' and not gt_private.history_event_online_v1(m.event_id)', ''),
    ('public.gt_division_live_v1(uuid)', 'coalesce((select max(l.updated_at)::text from public.gt_match_links_v1 l join public.gt_matches lm on lm.id = l.match_id where lm.division_id = p_division), '''') || ''|'' || ', ''),
    ('public.gt_public_live_status_v1(uuid)', '''pending_boards'', case when s.show_table and a.pending between 1 and 3 then (select jsonb_agg(q.board_number order by q.board_number) from g q where q.division_id = a.division_id and q.pool = a.pool and q.r = a.r and q.state = ''pending'') end, ', '')
  ) z(fn, old, new) loop v := pg_get_functiondef(x.fn::regprocedure); execute replace(v, x.old, x.new); end loop;
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace where (n.nspname = 'gt_private' and p.proname in ('can_approve_elo_v1','elo_status_v1','elo_status_map_v1','history_event_online_v1','history_elo_status_v1','elo_match_gate_v1','elo_publish_gate_v1','event_people_v1','event_policy_changed_v1','my_athlete_id_v1','online_application_guard_v1','ogs_url_v1','my_online_match_v1','match_reports_v1'))
    or (n.nspname = 'public' and p.proname in ('gt_staff_event_policy_v1','gt_staff_set_event_policy_v1','gt_admin_elo_approvers_v1','gt_admin_set_elo_approver_v1','gt_admin_elo_requests_v1','gt_admin_decide_elo_request_v1','gt_admin_set_history_event_policy_v1','gt_my_event_handle_v1','gt_my_set_event_handle_v1','gt_staff_set_event_handle_v1','gt_my_report_result_v1','gt_my_set_room_v1','gt_my_online_matches_v1','gt_staff_match_reports_v1','gt_staff_return_report_v1','gt_staff_set_match_links_v1','gt_public_event_policy_v1','gt_public_online_events_v1','gt_public_online_matches_v1','gt_referee_match_reports_v1')) loop
    execute format('drop function %s', f);
  end loop;
end $$;
drop table if exists public.gt_match_reports_v1, public.gt_match_links_v1, public.gt_event_handles_v1, public.gt_division_elo_v1, public.gt_event_policy_v1, gt_private.history_event_policy_v1, gt_private.event_policy_log_v1, gt_private.elo_approvers_v1;
