DO $migration$
DECLARE original text; revised text;
BEGIN
 SELECT pg_get_functiondef('gt_private.academy_history_v1(uuid)'::regprocedure) INTO original;
 revised := replace(original, '''source'', ''history'')', '''source'', ''history'', ''history_go_id'', (select hp.go_id from public.gt_history_people hp where hp.id = g.person_id))');
 IF revised = original THEN RAISE EXCEPTION 'Expected history record projection not found'; END IF;
 EXECUTE revised;
END $migration$;