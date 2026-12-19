-- สอบผ่านดั้ง 3 รอบ (Qualifier 1, Qualifier 2, Verifier) จากประกาศรายชื่อดั้งของสมาคม (19 ธ.ค. 2569)
create or replace function public.gt_dan_exam_by_go_v1(p_go_id text) returns jsonb
language sql stable security definer set search_path to 'pg_catalog' as $$
  select jsonb_build_object('dan_number', c.dan_number,
    'level', case when btrim(coalesce(d.source_rank,'')) ~ '^[1-9]$' then btrim(d.source_rank)::int end,
    'awarded_year', d.awarded_year, 'announced_on', n.announced_on,
    'rounds', case when n.dan_number is null then '[]'::jsonb else (
      select coalesce(jsonb_agg(jsonb_build_object('role', r.role, 'name', coalesce(x.full_name, r.name), 'dan', r.dan) order by r.o), '[]'::jsonb)
      from (values (1,'Qualifier 1',n.qualifier1_name,n.qualifier1_dan),(2,'Qualifier 2',n.qualifier2_name,n.qualifier2_dan),(3,'Verifier',n.verifier_name,n.verifier_dan)) r(o,role,name,dan)
      left join gt_private.legacy_dan_directory_v5 x on x.dan_number = r.dan::text -- directory spelling
      where btrim(coalesce(r.name,'')) <> '') end)
  from gt_private.history_dan_crosswalk_v1 c
  join gt_private.legacy_dan_directory_v5 d on d.dan_number = c.dan_number::text
  left join gt_private.dan_announcements_v1 n on n.dan_number = c.dan_number
  where c.go_id = upper(btrim(coalesce(p_go_id,'')))
    and (n.dan_number is not null or not exists (select 1 from gt_private.dan_reserved_v1 r where r.dan_number = c.dan_number))
  order by c.dan_number limit 1
$$;
revoke all on function public.gt_dan_exam_by_go_v1(text) from public;
grant execute on function public.gt_dan_exam_by_go_v1(text) to anon, authenticated, service_role;

-- A dan number bought at auction sits on its own "(ชื่อ)" GO ID until the buyer passes.
-- identity_merge_v1 now ignores the brackets and carries the dan number; identity_merge_undo_v1 puts it back.
do $mig$
declare s text; t text; u text;
begin
  t := pg_get_functiondef('gt_private.identity_merge_v1(text,text,text)'::regprocedure);
  if position('DAN_CONFLICT' in t) = 0 then
    u := replace(t, '[\s\u200b-', '[\s()\u200b-'); if u = t then raise exception 'P1'; end if; t := u;
    u := replace(t, E'  has_elo := exists', E'  -- a bracketed name is a dan number bought at auction; the number follows the person once they pass\n  if exists (select 1 from gt_private.history_dan_crosswalk_v1 where go_id = p_keep) and exists (select 1 from gt_private.history_dan_crosswalk_v1 where go_id = p_drop) then raise exception ''DAN_CONFLICT''; end if;\n  has_elo := exists'); if u = t then raise exception 'P2'; end if; t := u;
    u := replace(t, '''drop_person'', d.id,', '''drop_person'', d.id, ''dan'', (select dan_number from gt_private.history_dan_crosswalk_v1 where go_id = p_drop),'); if u = t then raise exception 'P3'; end if; t := u;
    u := replace(t, '  delete from gt_private.history_identity_registry_v1 where go_id = p_drop;', E'  update gt_private.history_dan_crosswalk_v1 set go_id = p_keep where go_id = p_drop;\n  delete from gt_private.history_identity_registry_v1 where go_id = p_drop;'); if u = t then raise exception 'P4'; end if;
    execute u;
  end if;
  s := pg_get_functiondef('gt_private.identity_merge_undo_v1(bigint,text)'::regprocedure);
  if position('moved->>''dan''' in s) = 0 then
    t := replace(s, '  -- only the rows that were moved;', E'  update gt_private.history_dan_crosswalk_v1 set go_id = g.drop_go_id where dan_number = (g.moved->>''dan'')::int and go_id = g.keep_go_id;\n  -- only the rows that were moved;');
    if t = s then raise exception 'P5'; end if;
    execute t;
  end if;
end $mig$;
