-- GO106260826 belongs to ภัควลัญชญ์ ทองวณิชนิยม (K0558). ชนัดดา ภูวนธรรม (K0008) uses GO001071226.
-- Organizer decided 7 Dec 2026: lift the review hold and attach her Chonburi GO League 2026 games.

-- 1) drop the hard-coded hold from every function that carried it
do $$
declare f record; d text;
begin
  for f in select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname in ('public','gt_private') and p.prosrc like '%GO106260826%' loop
    d := pg_get_functiondef(f.oid);
    d := regexp_replace(d, '\s*-- confirmed conflicting identities, held for review', '', 'g');
    d := regexp_replace(d, 'if p_go_id\s*=\s*''GO106260826'' then raise exception ''ID_REVIEW_REQUIRED'';\s*end if;', '', 'g');
    d := regexp_replace(d, 'p_go_id\s*=\s*''GO106260826''\s+or\s+', '', 'g');
    d := regexp_replace(d, '\m([a-z]+\.)?[a-z_]*go_id\s*<>\s*''GO106260826''', 'true', 'g');
    if position('GO106260826' in d) > 0 then raise exception 'hold left in %', f.oid::regprocedure; end if;
    execute d;
  end loop;
end $$;

-- 2) Chonburi GO League 2026 games recorded under an unlinked local person
insert into gt_private.history_identity_remap_v1 (local_id, person_id, basis, observed_name)
values ('local:48c0b396330f232611e908e4', 'GO106260826', 'organizer_confirmed', 'ภัควลัญชญ์ ทองวณิชนิยม')
on conflict do nothing;
update public.gt_history_matches set
  player_a = case when player_a = 'local:48c0b396330f232611e908e4' then 'GO106260826' else player_a end,
  player_b = case when player_b = 'local:48c0b396330f232611e908e4' then 'GO106260826' else player_b end,
  winner   = case when winner   = 'local:48c0b396330f232611e908e4' then 'GO106260826' else winner end
where 'local:48c0b396330f232611e908e4' in (player_a, player_b, winner);
update gt_private.history_standings_v1 set person_id = 'GO106260826', go_id = 'GO106260826'
 where person_id = 'local:48c0b396330f232611e908e4';
delete from public.gt_history_people where id = 'local:48c0b396330f232611e908e4';
