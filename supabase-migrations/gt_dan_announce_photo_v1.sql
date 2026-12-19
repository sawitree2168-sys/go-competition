-- รูปในประกาศดั้งใหม่ (19 ธ.ค. 2569): the daily sync also keeps the photo published with each announcement; a photo we have is never replaced.
do $mig$
declare s text; t text;
begin
  s := pg_get_functiondef('public.gt_sync_dan_announcements_v1(text,jsonb)'::regprocedure);
  if position('photo_url' in s) = 0 then
    t := replace(s, E'  insert into gt_private.dan_announce_sync_log_v1 (ok, summary)\n  values (true,', E'  -- photo published with the announcement; never replaces one we already have\n  update gt_private.dan_announcements_v1 n set photo_url = x->>''photo_url''\n  from jsonb_array_elements(p_rows) x\n  where (x->>''dan_number'') ~ ''^[0-9]+$'' and n.dan_number = (x->>''dan_number'')::int and nullif(btrim(n.photo_url), '''') is null\n    and (x->>''photo_url'') like ''https://www.thaigo.org/wp-content/uploads/%''\n    and gt_private.dan_name_key_v1(n.full_name) = gt_private.dan_name_key_v1(x->>''full_name'');\n\n  insert into gt_private.dan_announce_sync_log_v1 (ok, summary)\n  values (true,');
    if t = s then raise exception 'PATCH'; end if;
    execute t;
  end if;
end $mig$;
