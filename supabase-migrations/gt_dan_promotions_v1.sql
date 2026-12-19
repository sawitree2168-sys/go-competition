-- 19 ธ.ค. 2569 (ครูเล็กยืนยัน): วันที่สอบเลื่อนดั้ง + รวมรหัสที่สะกดนามสกุลต่างกันเมื่อครูยืนยัน
-- 1) Dan exams passed after the first dan, with their dates. The directory only holds today's grade.
create table if not exists gt_private.dan_promotions_v1 (
  dan_number int not null, level int not null check (level between 1 and 9), passed_on date not null,
  diamond boolean not null default false, source text not null, created_at timestamptz not null default now(),
  primary key (dan_number, level));
alter table gt_private.dan_promotions_v1 enable row level security;
revoke all on gt_private.dan_promotions_v1 from public, anon, authenticated;
insert into gt_private.dan_promotions_v1(dan_number, level, passed_on, diamond, source) values
  (1195,1,'2026-11-15',true,'ครูเล็กยืนยัน 19 ธ.ค. 2569 · คะแนนสมาคม 1,100'),
  (1195,2,'2026-11-24',true,'ครูเล็กยืนยัน 19 ธ.ค. 2569 · คะแนนสมาคม 1,200'),
  (1195,3,'2026-11-29',true,'ครูเล็กยืนยัน 19 ธ.ค. 2569 · คะแนนสมาคม 1,300')
on conflict (dan_number, level) do update set passed_on = excluded.passed_on, diamond = excluded.diamond, source = excluded.source;

do $mig$
declare s text; t text;
begin
  s := pg_get_functiondef('public.gt_dan_exam_by_go_v1(text)'::regprocedure);
  if position('promotions' in s) = 0 then
    t := replace(s, '    ''rounds'', case', E'    ''promotions'', (select coalesce(jsonb_agg(jsonb_build_object(''level'', p.level, ''passed_on'', p.passed_on, ''diamond'', p.diamond) order by p.level), ''[]''::jsonb) from gt_private.dan_promotions_v1 p where p.dan_number = c.dan_number),\n    ''rounds'', case');
    if t = s then raise exception 'P1'; end if; execute t;
  end if;

  -- Level timeline: an event before the first dan keeps the kyu level of that day; later events use the grade held on that day.
  s := pg_get_functiondef('gt_private.history_level_timeline_v1(text)'::regprocedure);
  if position('dan_promotions_v1' in s) = 0 then
    t := replace(s, 'when exists (select 1 from cur) and ev.event_year >= 2026 then (select label from cur) end level,',
      E'when exists (select 1 from cur) and ev.event_year >= 2026\n                 and ev.sort_date >= coalesce((select min(p.passed_on) from gt_private.dan_promotions_v1 p join dan d on d.dan_number = p.dan_number),\n                                              (select a.announced_on from gt_private.dan_announcements_v1 a join dan d on d.dan_number = a.dan_number), ev.sort_date)\n               then coalesce((select gt_private.dan_label_v1(p.level::text, p.diamond) from gt_private.dan_promotions_v1 p join dan d on d.dan_number = p.dan_number where p.passed_on <= ev.sort_date order by p.level desc limit 1), (select label from cur)) end level,');
    if t = s then raise exception 'P2'; end if; s := t;
    t := replace(s, E'from dan d join gt_private.dan_announcements_v1 a on a.dan_number = d.dan_number\n',
      E'from dan d join gt_private.dan_announcements_v1 a on a.dan_number = d.dan_number\n   where not exists (select 1 from gt_private.dan_promotions_v1 p where p.dan_number = d.dan_number and p.level = 1)\n   union all\n   select ''dan'', p.passed_on, null, ''สอบผ่าน '' || p.level || '' ดั้ง'' || case when p.diamond then ''เพชร'' else '''' end || '' · เลขดั้ง '' || p.dan_number, extract(year from p.passed_on)::int, p.passed_on, ''verified'', null,\n          gt_private.dan_label_v1(p.level::text, p.diamond), p.dan_number, null\n   from dan d join gt_private.dan_promotions_v1 p on p.dan_number = d.dan_number\n');
    if t = s then raise exception 'P3'; end if; execute t;
  end if;
end $mig$;

-- 2) Both IDs already have an ELO score: replay the same games as one person. Past runs stay as they were.
create or replace function gt_private.identity_merge_elo_both_v1(p_drop text, p_keep text) returns uuid
language plpgsql security definer set search_path to 'pg_catalog' as $$
declare src uuid; n uuid; ids text[];
begin
  select run_id into src from gt_elo_internal.publication_history where action = 'publish' order by id desc limit 1;
  if src is null then raise exception 'NO_PUBLISHED_RUN'; end if;
  select array_agg(match_id) into ids from gt_elo_internal.replay_matches where run_id = src and p_drop in (a_go,b_go);
  update gt_elo_internal.replay_matches set w_go = case when w_go = p_drop then p_keep else w_go end,
    a_go = case when a_go = p_drop then p_keep else a_go end, b_go = case when b_go = p_drop then p_keep else b_go end
    where run_id = src and match_id = any(ids);
  select r.run_id into n from gt_elo_internal.replay_build(src, null, null, 'รวมรหัส ' || p_drop || ' เข้า ' || p_keep || ' · รอครูตรวจและกดเผยแพร่', auth.uid(), 'ระบบรวมรหัส') r;
  update gt_elo_internal.replay_matches set w_go = case when w_go = p_keep then p_drop else w_go end,
    a_go = case when a_go = p_keep then p_drop else a_go end, b_go = case when b_go = p_keep then p_drop else b_go end
    where run_id = src and match_id = any(ids);
  delete from public.gt_elo_published_profiles_v1 where go_id in (p_drop, p_keep);
  insert into public.gt_elo_published_profiles_v1(go_id,published_at,score_q,seed_q,events)
  select a.go_id, now(), a.score_q, a.seed_q,
    (select jsonb_agg(jsonb_build_object('event_id',s.event_id,'title',coalesce(e.title,s.event_id),'event_date',s.event_date,'before_q',s.before_q,'delta_q',s.delta_q,'floor_adjustment_q',s.floor_adjustment_q,'after_q',s.after_q,'wins',s.wins,'losses',s.losses) order by s.event_date desc,s.event_id desc)
       from gt_elo_internal.event_scores s left join public.gt_history_events e on e.id = s.event_id where s.run_id = a.run_id and s.go_id = a.go_id)
  from gt_elo_internal.athlete_scores a where a.run_id = n and a.go_id = p_keep;
  return n;
end $$;
revoke all on function gt_private.identity_merge_elo_both_v1(text,text) from public, anon, authenticated;

-- 3) identity_merge_v1: when the owner has confirmed (set local gt.merge_owner_confirmed = 'yes'), a different spelling and two ELO scores are allowed.
--    The kyu registry number of the dropped ID is linked to the kept ID. Undo puts all of it back.
do $mig$
declare s text; t text;
begin
  s := pg_get_functiondef('gt_private.identity_merge_v1(text,text,text)'::regprocedure);
  if position('merge_owner_confirmed' in s) = 0 then
    t := replace(s, 'has_elo boolean;', 'has_elo boolean; both_elo boolean := false; confirmed boolean := coalesce(current_setting(''gt.merge_owner_confirmed'', true),'''') = ''yes''; elo_run uuid;'); if t = s then raise exception 'M1'; end if; s := t;
    t := replace(s, 'then raise exception ''NAME_MISMATCH''; end if;', 'and not confirmed then raise exception ''NAME_MISMATCH''; end if;'); if t = s then raise exception 'M2'; end if; s := t;
    t := replace(s, 'then raise exception ''ELO_CONFLICT''; end if;', E'then\n    if not confirmed then raise exception ''ELO_CONFLICT''; end if;\n    both_elo := true; has_elo := false;\n  end if;'); if t = s then raise exception 'M3'; end if; s := t;
    t := replace(s, '''elo'', has_elo);', E'''elo'', has_elo, ''both_elo'', both_elo, ''name_confirmed'', confirmed,\n    ''kyu_links'', coalesce((select jsonb_agg(to_jsonb(l)) from gt_private.kyu_go_link_v1 l where l.go_id = p_drop),''[]''),\n    ''kyu_no'', case when dr.legacy_id like ''K%'' and not exists (select 1 from gt_private.kyu_go_link_v1 l where l.kyu_no = dr.legacy_id) then dr.legacy_id end);'); if t = s then raise exception 'M4'; end if; s := t;
    t := replace(s, '  if has_elo then perform gt_private.identity_merge_elo_v1(p_drop,p_keep); end if;', E'  if has_elo then perform gt_private.identity_merge_elo_v1(p_drop,p_keep); end if;\n  if both_elo then elo_run := gt_private.identity_merge_elo_both_v1(p_drop,p_keep); mv := mv || jsonb_build_object(''elo_run'', elo_run); end if;\n  update gt_private.kyu_go_link_v1 set go_id = p_keep where go_id = p_drop;\n  if mv->>''kyu_no'' is not null then insert into gt_private.kyu_go_link_v1(kyu_no,go_id,reason) values (mv->>''kyu_no'',p_keep,''identity_merge''); end if;'); if t = s then raise exception 'M5'; end if;
    execute t;
  end if;
  s := pg_get_functiondef('gt_private.identity_merge_undo_v1(bigint,text)'::regprocedure);
  if position('both_elo' in s) = 0 then
    t := replace(s, '  if (g.moved->>''made_person'')::boolean and', E'  if (g.moved->>''both_elo'')::boolean then\n    delete from public.gt_elo_published_profiles_v1 where go_id in (g.keep_go_id,g.drop_go_id);\n    insert into public.gt_elo_published_profiles_v1 select r.* from jsonb_array_elements(g.snapshot->''elo_published'') x, jsonb_populate_record(null::public.gt_elo_published_profiles_v1,x) r;\n  end if;\n  if g.moved->>''kyu_no'' is not null then delete from gt_private.kyu_go_link_v1 where kyu_no = g.moved->>''kyu_no'' and go_id = g.keep_go_id and reason = ''identity_merge''; end if;\n  update gt_private.kyu_go_link_v1 l set go_id = g.drop_go_id from jsonb_array_elements(coalesce(g.moved->''kyu_links'',''[]''::jsonb)) x where l.kyu_no = x->>''kyu_no'' and l.go_id = g.keep_go_id;\n  if (g.moved->>''made_person'')::boolean and'); if t = s then raise exception 'U1'; end if;
    execute t;
  end if;
end $mig$;
