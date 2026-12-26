-- 26 Dec 2026: in the dan lists, the real dan level comes first (7 → 6 → 5), then athletes with results, then the score.
-- NOT RUN YET: run together with the web change of feat/honor-section, after the owner approves the sample.
do $do$
declare s text; a text := 'm.grp, m.score desc nulls last,';
begin
  s := pg_get_functiondef('gt_private.public_athlete_directory_v2(text,integer,integer,text)'::regprocedure);
  if s ~ 'hs\.go_id = m\.go_id' then return; end if;
  if position(a in s) = 0 then raise exception 'order not found'; end if;
  execute replace(s, a, 'case when p_level like ''dan%'' then substring(m.dan_label from ''([1-9][0-9]?)[[:space:]]*ดั้ง'')::int end desc nulls last,
             case when p_level like ''dan%'' and exists (select 1 from gt_private.history_standings_v1 hs where hs.go_id = m.go_id) then 0 else 1 end,
             ' || a);
end $do$;
