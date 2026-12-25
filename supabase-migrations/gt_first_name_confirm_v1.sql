-- ผลแข่งที่มีแต่ชื่อต้น ไม่มีนามสกุล → ถามเจ้าตัวให้ช่วยยืนยัน (ครูเล็กขอ 26 ธ.ค. 2569)
-- Results that carry a first name only. Nothing is joined by a first name alone without being asked and staying reversible.
-- Run after gt_identity_local_v1.sql and gt_name_check_v1.sql.

create or replace function gt_private.one_word_name_v1(p text) returns text
language sql immutable set search_path to 'pg_catalog' as $$
  select case when gt_private.clean_name_v1(p) !~ '\s' and char_length(gt_private.name_letters_v1(p)) >= 4 then gt_private.name_letters_v1(p) end
$$;
create or replace function gt_private.first_name_letters_v1(p text) returns text
language sql immutable set search_path to 'pg_catalog' as $$
  select gt_private.name_letters_v1(split_part(regexp_replace(gt_private.clean_name_v1(p), '\s+', ' ', 'g'), ' ', 1))
$$;

-- 1) สมัครใหม่: ชื่อที่มีแต่ชื่อต้นในทะเบียน ถูกถาม "ใช่คุณไหม" ด้วย
do $mig$
declare d text; a text := 'and left(k.snd, 2) = left(q.snd, 2) and extensions.levenshtein(k.snd, q.snd) <= 1)';
begin
  d := pg_get_functiondef('gt_private.name_similar_v1(text,int)'::regprocedure);
  if position('''first''' in d) = 0 then
    if position(a in d) = 0 then raise exception 'name_similar_v1 changed'; end if;
    execute replace(d, a, 'and left(k.snd, 2) = left(q.snd, 2) and extensions.levenshtein(k.snd, q.snd) <= 1
    union all
    select k.go_id, k.full_name, ''first'', 2 from k
    where gt_private.clean_name_v1(p_name) ~ ''\s'' and k.full_name !~ ''\S\s+\S'' and char_length(k.l) >= 4 and k.l = gt_private.first_name_letters_v1(p_name))');
  end if;
  -- 2) ลงวอลล์ลิสต์ใหม่: ชื่อเต็มที่ชื่อต้นตรงกับคนที่มีแต่ชื่อต้น ให้ครูตรวจก่อน ไม่ออกไอดีซ้ำ
  d := pg_get_functiondef('gt_private.photo_walllist_import_v1(text,text,date,text,jsonb,jsonb,uuid[])'::regprocedure);
  a := 'or (position('' '' in v_k) > 0 and k.k = split_part(v_k,'' '',2) || '' '' || split_part(v_k,'' '',1))';
  if position('one word' in d) = 0 then
    if position(a in d) = 0 then raise exception 'photo_walllist_import_v1 changed'; end if;
    execute replace(d, a, a || '
           or (/* one word */ position('' '' in v_k) > 0 and position('' '' in k.k) = 0 and length(k.k) >= 4 and k.k = split_part(v_k,'' '',1))');
  end if;
end $mig$;

create or replace function gt_private.name_similar_json_v1(p_name text) returns jsonb
language sql stable security definer set search_path to 'pg_catalog' as $$
  select coalesce(jsonb_agg(jsonb_build_object('go_id', s.go_id, 'name', gt_private.clean_name_v1(s.full_name), 'how', s.how,
    'events', (select count(distinct m.event_id) from public.gt_history_people p join public.gt_history_matches m on p.id in (m.player_a, m.player_b) where p.go_id = s.go_id),
    'event', case when s.how = 'first' then (select jsonb_build_object('title', e.title, 'date', e.event_date, 'division', m.division)
        from public.gt_history_people p join public.gt_history_matches m on p.id in (m.player_a, m.player_b) join public.gt_history_events e on e.id = m.event_id
        where p.go_id = s.go_id order by e.event_date desc nulls last, m.division limit 1) end) order by s.dist, s.full_name), '[]'::jsonb)
  from gt_private.name_similar_v1(p_name, 3) s
$$;

-- 3) คนที่มีบัญชี: ชื่อต้นตรงกับผลที่มีแต่ชื่อต้นและยังไม่มีเจ้าของ → เตรียมคำถามให้ (p_go null = ทุกบัญชี)
create or replace function gt_private.identity_ask_first_name_v1(p_go text default null) returns int
language plpgsql security definer set search_path to 'pg_catalog' as $$
declare n int;
begin
  insert into gt_private.identity_questions_v1(keep_go_id, other_go_id, full_name, other_name, events, kind)
  select a.go_id, m.local_id, gt_private.clean_name_v1(a.full_name), gt_private.clean_name_v1(m.full_name), c.cards, 'link'
  from gt_private.local_person_moves_v1 m
  join public.gt_athletes a on a.claimed_by is not null and a.go_id is not null and (p_go is null or a.go_id = p_go) and a.go_id <> m.go_id
    and gt_private.first_name_letters_v1(a.full_name) = gt_private.one_word_name_v1(m.full_name)
  cross join lateral (select gt_private.identity_person_cards_v1(m.moved->>'keep_person') cards) c
  where m.undone_at is null and m.kind = 'new' and jsonb_array_length(c.cards) > 0
    and not exists (select 1 from public.gt_athletes o where o.go_id = m.go_id and o.claimed_by is not null)
    and not exists (select 1 from public.gt_history_people k join public.gt_history_matches x on k.id in (x.player_a, x.player_b)
      join public.gt_history_matches y on y.event_id = x.event_id and y.division = x.division
      where k.go_id = a.go_id and (m.moved->>'keep_person') in (y.player_a, y.player_b))
  on conflict (keep_go_id, other_go_id) do nothing;
  get diagnostics n = row_count; return n;
end $$;

create or replace function gt_private.athlete_first_name_ask_v1() returns trigger
language plpgsql security definer set search_path to 'pg_catalog' as $$
begin
  if new.claimed_by is not null and new.go_id is not null then
    -- การถามเป็นเรื่องเสริม ห้ามทำให้สมัครหรือเข้าระบบไม่ได้
    begin perform gt_private.identity_ask_first_name_v1(new.go_id); exception when others then null; end;
  end if;
  return null;
end $$;
drop trigger if exists gt_athlete_first_name_ask_v1 on public.gt_athletes;
create trigger gt_athlete_first_name_ask_v1 after insert or update of claimed_by, full_name on public.gt_athletes
  for each row execute function gt_private.athlete_first_name_ask_v1();

-- 4) หลังลงผล: จดว่าชื่อในใบมีแต่ชื่อต้น
--    p_guess = false → ยังไม่รู้ว่าใคร (ไอดีชั่วคราว) · true → จับคู่ไว้ก่อนแล้วถามเจ้าของไอดีว่าเคยไปงานนี้ไหม ("ไม่เคยไป" = แยกออกเอง)
create or replace function gt_private.first_name_result_v1(p_event text, p_division text, p_sheet_name text, p_go text, p_guess boolean, p_evidence text) returns text
language plpgsql security definer set search_path to 'pg_catalog' as $$
declare k public.gt_history_people; lid text := 'local:first-' || replace(gen_random_uuid()::text, '-', ''); mt jsonb; cards jsonb;
begin
  if length(btrim(coalesce(p_evidence, ''))) < 15 then raise exception 'EVIDENCE_REQUIRED'; end if;
  if gt_private.one_word_name_v1(p_sheet_name) is null then raise exception 'NOT_A_FIRST_NAME'; end if;
  perform pg_advisory_xact_lock(hashtextextended('identity-v3', 1));
  select * into strict k from public.gt_history_people where go_id = p_go;
  select jsonb_agg(jsonb_build_object('id', id, 'a', player_a = k.id, 'b', coalesce(player_b = k.id, false)) order by id) into mt
    from public.gt_history_matches where event_id = p_event and division = p_division and k.id in (player_a, player_b);
  if mt is null then raise exception 'NO_RESULTS'; end if;
  if exists (select 1 from gt_private.local_person_moves_v1 m, jsonb_array_elements(m.moved->'matches') x where m.undone_at is null and m.go_id = p_go and x->>'id' = mt->0->>'id') then raise exception 'ALREADY_NOTED'; end if;
  if not p_guess and exists (select 1 from public.gt_history_matches where k.id in (player_a, player_b) and (event_id, division) <> (p_event, p_division)) then raise exception 'HAS_OTHER_RESULTS'; end if;
  insert into public.gt_history_people(id, go_id, full_name) values (lid, null, p_sheet_name);
  insert into gt_private.local_person_moves_v1(local_id, go_id, kind, full_name, evidence, moved, made_person)
  values (lid, p_go, case when p_guess then 'link' else 'new' end, p_sheet_name, p_evidence, jsonb_build_object('keep_person', k.id, 'matches', mt,
    'standings', jsonb_build_array(jsonb_build_object('e', p_event, 'd', p_division)),
    'result_standings', '[]'::jsonb, 'observations', '[]'::jsonb, 'links', '[]'::jsonb, 'remap', '[]'::jsonb), not p_guess);
  if p_guess then
    select jsonb_agg(c || jsonb_build_object('divisions', (select jsonb_agg(d) from jsonb_array_elements(c->'divisions') d where d->>'name' = p_division))) into cards
      from jsonb_array_elements(gt_private.identity_person_cards_v1(k.id)) c where c->>'event_id' = p_event;
    insert into gt_private.identity_questions_v1(keep_go_id, other_go_id, full_name, other_name, events, kind)
    values (p_go, lid, gt_private.clean_name_v1(k.full_name), p_sheet_name, cards, 'link');
  else
    perform gt_private.identity_ask_first_name_v1(null);
  end if;
  return lid;
end $$;

revoke all on function gt_private.one_word_name_v1(text), gt_private.first_name_letters_v1(text), gt_private.identity_ask_first_name_v1(text),
  gt_private.athlete_first_name_ask_v1(), gt_private.first_name_result_v1(text, text, text, text, boolean, text), gt_private.name_similar_json_v1(text) from public, anon, authenticated;
