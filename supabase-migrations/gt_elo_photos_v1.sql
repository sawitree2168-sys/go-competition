-- One photo rule for every ELO page: the athlete's own profile photo, else the photo in the association's new-dan announcement.
create or replace function gt_private.elo_photo_v1(p_go text) returns text
language sql stable security definer set search_path to 'pg_catalog' as $$
  select coalesce(
    (select nullif(btrim(g.avatar_url), '') from public.gt_athletes g where g.go_id = p_go and nullif(btrim(g.avatar_url), '') is not null limit 1),
    (select n.photo_url from gt_private.history_dan_crosswalk_v1 c join gt_private.dan_announcements_v1 n on n.dan_number = c.dan_number where c.go_id = p_go and n.photo_url is not null order by c.dan_number limit 1))
$$;
revoke all on function gt_private.elo_photo_v1(text) from public, anon, authenticated;
do $mig$
declare s text; t text;
begin
  s := pg_get_functiondef('public.gt_admin_elo_athletes_v1(uuid)'::regprocedure);
  if position('elo_photo_v1' in s) = 0 then
    t := replace(s, '(select coalesce(g.avatar_url, g.photo_path) from public.gt_athletes g where g.go_id = a.go_id limit 1)', 'gt_private.elo_photo_v1(a.go_id)');
    if t = s then raise exception 'A1'; end if; execute t;
  end if;
  s := pg_get_functiondef('public.gt_admin_elo_athlete_v1(text,uuid)'::regprocedure);
  if position('elo_photo_v1' in s) = 0 then
    t := replace(s, '''go_id'', p_go_id, ''name''', '''go_id'', p_go_id, ''photo'', gt_private.elo_photo_v1(p_go_id), ''name''');
    if t = s then raise exception 'A2'; end if; execute t;
  end if;
  s := pg_get_functiondef('public.gt_admin_elo_compare_v1(uuid,uuid)'::regprocedure);
  if position('elo_photo_v1' in s) = 0 then
    t := replace(s, 'jsonb_build_object(''go_id'', go_id, ''name''', 'jsonb_build_object(''go_id'', go_id, ''photo'', gt_private.elo_photo_v1(go_id), ''name''');
    if t = s then raise exception 'A3'; end if; execute t;
  end if;
end $mig$;
