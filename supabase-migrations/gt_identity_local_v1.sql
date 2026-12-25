-- ผลแข่งที่ยังไม่มี GO ID และชื่อใกล้เคียงกับคนที่มีไอดีแล้ว → ถามเจ้าของไอดี (ครูอนุมัติ 25 ธ.ค. 2569)
-- ใช่ → ผูกกับไอดีเดิม · พี่น้อง/ไม่ใช่ → ออกไอดีใหม่ให้เจ้าของผล · ไม่แน่ใจ → ครูตรวจ · ทุกอย่างย้อนกลับได้

create table if not exists gt_private.local_person_moves_v1 (
  id bigint generated always as identity primary key,
  local_id text not null, go_id text not null, kind text not null check (kind in ('link', 'new')),
  full_name text not null, evidence text not null, moved jsonb not null, made_person boolean not null default false,
  made_at timestamptz not null default now(), made_by uuid, undone_at timestamptz, undone_by uuid, undo_reason text
);
create unique index if not exists local_person_moves_v1_active on gt_private.local_person_moves_v1(local_id) where undone_at is null;
alter table gt_private.local_person_moves_v1 enable row level security;
revoke all on gt_private.local_person_moves_v1 from public, anon, authenticated;

alter table gt_private.identity_questions_v1 add column if not exists kind text not null default 'merge' check (kind in ('merge', 'link'));
alter table gt_private.identity_questions_v1 add column if not exists other_name text;

-- p_go null = ออกไอดีใหม่
create or replace function gt_private.local_person_move_v1(p_local text, p_go text, p_evidence text) returns jsonb
language plpgsql security definer set search_path to 'pg_catalog' as $$
declare l public.gt_history_people; k public.gt_history_people; g text := p_go; made boolean := false; mv jsonb; mid bigint; nm text;
begin
  if length(btrim(coalesce(p_evidence, ''))) < 15 then raise exception 'EVIDENCE_REQUIRED'; end if;
  perform pg_advisory_xact_lock(hashtextextended('identity-v3', 1));
  select * into l from public.gt_history_people where id = p_local for update;
  if l.id is null or l.go_id is not null then raise exception 'UNKNOWN_LOCAL'; end if;
  if exists (select 1 from gt_private.local_person_moves_v1 where local_id = p_local and undone_at is null)
     or not exists (select 1 from public.gt_history_matches where p_local in (player_a, player_b)) then raise exception 'ALREADY_LINKED'; end if;
  if g is null then
    g := gt_private.photo_new_person_v1(regexp_replace(gt_private.clean_name_v1(l.full_name), '\s*[0-9]+\s*(k|kyu|คิว)\s*-?$|\s+-$', '', 'i')); made := true;
  end if;
  select * into k from public.gt_history_people where go_id = g for update;
  if k.id is null then
    select coalesce((select full_name from gt_private.history_identity_registry_v1 where go_id = g), (select full_name from public.gt_athletes where go_id = g)) into nm;
    if nm is null then raise exception 'UNKNOWN_KEEP'; end if;
    insert into public.gt_history_people(id, go_id, full_name) values (g, g, nm) returning * into k; made := true;
  end if;
  if exists (select 1 from public.gt_history_matches x join public.gt_history_matches y on y.event_id = x.event_id and y.division = x.division
      where k.id in (x.player_a, x.player_b) and l.id in (y.player_a, y.player_b)) then raise exception 'SAME_DIVISION_CONFLICT'; end if;
  if exists (select 1 from gt_private.result_legacy_athlete_links_v3 where person_id = l.id) then raise exception 'LEGACY_LINK_CONFLICT'; end if;
  mv := jsonb_build_object('keep_person', k.id,
    'matches', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'a', player_a = l.id, 'b', coalesce(player_b = l.id, false)) order by id) from public.gt_history_matches where l.id in (player_a, player_b)), '[]'),
    'standings', coalesce((select jsonb_agg(jsonb_build_object('e', event_id, 'd', division)) from gt_private.history_standings_v1 where person_id = l.id), '[]'),
    'result_standings', coalesce((select jsonb_agg(jsonb_build_object('e', event_id, 'd', division)) from gt_private.result_standings_v3 where person_id = l.id), '[]'),
    'observations', coalesce((select jsonb_agg(source_key) from gt_private.history_player_observations_v1 where person_id = l.id), '[]'),
    'links', coalesce((select jsonb_agg(jsonb_build_object('n', namespace, 'i', identifier)) from gt_private.history_identity_links_v1 where person_id = l.id), '[]'),
    'remap', coalesce((select jsonb_agg(local_id) from gt_private.history_identity_remap_v1 where person_id = l.id), '[]'));
  update public.gt_history_matches set player_a = case when player_a = l.id then k.id else player_a end, player_b = case when player_b = l.id then k.id else player_b end,
    winner = case when winner = l.id then k.id else winner end where l.id in (player_a, player_b);
  update gt_private.history_standings_v1 set person_id = k.id, go_id = g where person_id = l.id;
  update gt_private.result_standings_v3 set person_id = k.id where person_id = l.id;
  update gt_private.history_player_observations_v1 set person_id = k.id where person_id = l.id;
  update gt_private.history_identity_links_v1 set person_id = k.id where person_id = l.id;
  update gt_private.history_identity_remap_v1 set person_id = k.id where person_id = l.id;
  insert into gt_private.local_person_moves_v1(local_id, go_id, kind, full_name, evidence, moved, made_person, made_by)
  values (l.id, g, case when p_go is null then 'new' else 'link' end, l.full_name, p_evidence, mv, made, auth.uid()) returning id into mid;
  return jsonb_build_object('ok', true, 'move_id', mid, 'go_id', g, 'matches', jsonb_array_length(mv->'matches'));
end $$;

create or replace function gt_private.local_person_undo_v1(p_move bigint, p_reason text) returns void
language plpgsql security definer set search_path to 'pg_catalog' as $$
declare g gt_private.local_person_moves_v1; kp text; dp text;
begin
  perform pg_advisory_xact_lock(hashtextextended('identity-v3', 1));
  select * into g from gt_private.local_person_moves_v1 where id = p_move and undone_at is null for update;
  if g.id is null then raise exception 'NOT_FOUND'; end if;
  if g.kind = 'new' and exists (select 1 from public.gt_athletes where go_id = g.go_id) then raise exception 'DROP_HAS_ACCOUNT'; end if;
  kp := g.moved->>'keep_person'; dp := g.local_id;
  update public.gt_history_matches m set player_a = case when (x->>'a')::boolean and m.player_a = kp then dp else m.player_a end,
    player_b = case when (x->>'b')::boolean and m.player_b = kp then dp else m.player_b end, winner = case when m.winner = kp then dp else m.winner end
    from jsonb_array_elements(g.moved->'matches') x where m.id = x->>'id';
  update gt_private.history_standings_v1 s set person_id = dp, go_id = null from jsonb_array_elements(g.moved->'standings') x where s.person_id = kp and s.event_id = x->>'e' and s.division = x->>'d';
  update gt_private.result_standings_v3 s set person_id = dp from jsonb_array_elements(g.moved->'result_standings') x where s.person_id = kp and s.event_id = x->>'e' and s.division = x->>'d';
  update gt_private.history_player_observations_v1 s set person_id = dp from jsonb_array_elements_text(g.moved->'observations') x where s.person_id = kp and s.source_key = x;
  update gt_private.history_identity_links_v1 s set person_id = dp from jsonb_array_elements(g.moved->'links') x where s.person_id = kp and s.namespace = x->>'n' and s.identifier = x->>'i';
  update gt_private.history_identity_remap_v1 s set person_id = dp from jsonb_array_elements_text(g.moved->'remap') x where s.person_id = kp and s.local_id = x;
  if g.kind = 'new' and not exists (select 1 from public.gt_history_matches where kp in (player_a, player_b)) then
    delete from public.gt_history_people where id = kp;
    delete from gt_private.history_identity_registry_v1 where go_id = g.go_id;
  end if;
  update gt_private.local_person_moves_v1 set undone_at = now(), undone_by = auth.uid(), undo_reason = p_reason where id = g.id;
end $$;

create or replace function gt_private.identity_person_cards_v1(p_person text) returns jsonb
language sql stable security definer set search_path to 'pg_catalog' as $$
  with g as (select m.event_id, m.division, o.full_name opp from public.gt_history_matches m
        left join public.gt_history_people o on o.id = case when m.player_a = p_person then m.player_b else m.player_a end where p_person in (m.player_a, m.player_b))
  select coalesce(jsonb_agg(c.v order by c.d nulls last, c.title), '[]'::jsonb) from (
    select e.title, e.event_date d, jsonb_build_object('event_id', e.id, 'title', e.title, 'date', e.event_date, 'year', e.event_year,
      'divisions', (select jsonb_agg(jsonb_build_object('name', z.division, 'place', s.place, 'players', s.players) order by z.division)
                    from (select distinct division from g where g.event_id = e.id) z
                    left join gt_private.history_standings_v1 s on s.event_id = e.id and s.division = z.division and s.person_id = p_person),
      'opponents', (select coalesce(jsonb_agg(distinct g.opp), '[]'::jsonb) from g where g.event_id = e.id and g.opp is not null)) v
    from public.gt_history_events e where e.id in (select event_id from g)) c
$$;

-- เตรียมคำถาม: ผู้มี GO ID ที่ชื่อใกล้เคียง และไม่เคยลงรุ่นเดียวกันในงานเดียวกัน · ยังไม่มีบัญชีก็เตรียมไว้ ถามเมื่อเข้าระบบครั้งแรก
create or replace function gt_private.identity_ask_local_v1(p_local text, p_limit int default 3) returns int
language plpgsql security definer set search_path to 'pg_catalog' as $$
declare l public.gt_history_people; n int;
begin
  select * into l from public.gt_history_people where id = p_local and go_id is null;
  if l.id is null or gt_private.clean_name_v1(l.full_name) !~ '\S\s+\S' then return 0; end if;
  insert into gt_private.identity_questions_v1(keep_go_id, other_go_id, full_name, other_name, events, kind)
  select s.go_id, l.id, gt_private.clean_name_v1(s.full_name), gt_private.clean_name_v1(l.full_name), gt_private.identity_person_cards_v1(l.id), 'link'
  from gt_private.name_similar_v1(l.full_name, p_limit) s
  where jsonb_array_length(gt_private.identity_person_cards_v1(l.id)) > 0
    and not exists (select 1 from public.gt_history_people k join public.gt_history_matches x on k.id in (x.player_a, x.player_b)
      join public.gt_history_matches y on y.event_id = x.event_id and y.division = x.division where k.go_id = s.go_id and l.id in (y.player_a, y.player_b))
  on conflict (keep_go_id, other_go_id) do nothing;
  get diagnostics n = row_count; return n;
end $$;

create or replace function gt_private.identity_question_joined_v1(q gt_private.identity_questions_v1) returns boolean
language sql stable security definer set search_path to 'pg_catalog' as $$
  select case when q.kind = 'merge' then gt_private.identity_question_merged_v1(q.merge_id)
    else exists (select 1 from gt_private.local_person_moves_v1 where local_id = q.other_go_id and go_id = q.keep_go_id and kind = 'link' and undone_at is null) end
$$;

-- same = true ผูก · false แยก (และออกไอดีใหม่เมื่อไม่มีใครเหลือให้ถาม) · null ยังไม่รู้
create or replace function gt_private.identity_link_apply_v1(p_id bigint, p_same boolean, p_who text) returns void
language plpgsql security definer set search_path to 'pg_catalog' as $$
declare q gt_private.identity_questions_v1; m gt_private.local_person_moves_v1;
begin
  perform pg_advisory_xact_lock(hashtextextended('identity-v3', 1));
  select * into q from gt_private.identity_questions_v1 where id = p_id;
  select * into m from gt_private.local_person_moves_v1 where local_id = q.other_go_id and undone_at is null;
  if p_same then
    if m.id is not null and m.kind = 'link' then
      if m.go_id = q.keep_go_id then return; end if;
      raise exception 'ALREADY_LINKED';
    end if;
    if m.id is not null then perform gt_private.local_person_undo_v1(m.id, p_who); end if;
    perform gt_private.local_person_move_v1(q.other_go_id, q.keep_go_id, p_who || ' ยืนยันว่าเป็นคนเดียวกัน (คำถามเลขที่ ' || q.id || ')');
    return;
  end if;
  if m.id is not null and m.kind = 'link' and m.go_id = q.keep_go_id then perform gt_private.local_person_undo_v1(m.id, p_who); m := null; end if;
  if p_same is null and m.kind = 'new' then perform gt_private.local_person_undo_v1(m.id, p_who); end if;
  if p_same = false and m.id is null and not exists (select 1 from gt_private.identity_questions_v1 o
      where o.other_go_id = q.other_go_id and o.kind = 'link' and o.id <> q.id and o.status not in ('no', 'different')) then
    perform gt_private.local_person_move_v1(q.other_go_id, null, p_who || ' ตอบว่าไม่ใช่คนเดียวกัน จึงออกไอดีใหม่ (คำถามเลขที่ ' || q.id || ')');
  end if;
end $$;

create or replace function public.gt_my_identity_question_v1() returns jsonb
language sql stable security definer set search_path to 'pg_catalog' as $$
  select (select jsonb_build_object('id', q.id, 'name', q.full_name, 'events', q.events, 'status', q.status, 'answers', q.answers)
   from gt_private.identity_questions_v1 q join public.gt_athletes a on a.go_id = q.keep_go_id
   where auth.uid() is not null and a.claimed_by = auth.uid() and q.kind = 'merge' and q.status in ('open','yes','no','review')
     and not (q.status = 'yes' and not gt_private.identity_question_merged_v1(q.merge_id))
   order by (q.status = 'open') desc, q.id limit 1)
$$;
create or replace function public.gt_my_identity_question_v2() returns jsonb
language sql stable security definer set search_path to 'pg_catalog' as $$
  select (select jsonb_build_object('id', q.id, 'name', q.full_name, 'other_name', q.other_name, 'events', q.events, 'status', q.status, 'answers', q.answers)
   from gt_private.identity_questions_v1 q join public.gt_athletes a on a.go_id = q.keep_go_id
   where auth.uid() is not null and a.claimed_by = auth.uid() and q.status in ('open','yes','no','review')
     and not (q.status = 'yes' and not gt_private.identity_question_joined_v1(q))
     and not (q.kind = 'link' and exists (select 1 from gt_private.local_person_moves_v1 m where m.local_id = q.other_go_id and m.kind = 'link' and m.go_id <> q.keep_go_id and m.undone_at is null))
   order by (q.status = 'open') desc, q.answered_at desc nulls last, q.id limit 1)
$$;

create or replace function public.gt_answer_identity_question_v1(p_id bigint, p_answers text[]) returns jsonb
language plpgsql security definer set search_path to 'pg_catalog' as $$
declare q gt_private.identity_questions_v1; r text; err text; m jsonb; mid bigint; merged boolean;
begin
  if auth.uid() is null then raise exception 'NOT_ALLOWED' using errcode = '42501'; end if;
  select x.* into q from gt_private.identity_questions_v1 x join public.gt_athletes a on a.go_id = x.keep_go_id
   where x.id = p_id and a.claimed_by = auth.uid() for update of x;
  if q.id is null then raise exception 'NOT_FOUND'; end if;
  merged := gt_private.identity_question_joined_v1(q);
  if q.status in ('same','different') or (q.status = 'yes' and not merged) then raise exception 'CLOSED'; end if;
  if p_answers is null or cardinality(p_answers) <> jsonb_array_length(q.events)
     or exists (select 1 from unnest(p_answers) v where v is null or v not in ('yes','no','unsure','sibling')) then raise exception 'BAD_ANSWERS'; end if;
  r := case when 'yes' = all(p_answers) then 'yes' when not ('yes' = any(p_answers) or 'unsure' = any(p_answers)) then 'no' else 'review' end;
  mid := q.merge_id;
  if q.kind = 'link' then
    begin
      perform gt_private.identity_link_apply_v1(q.id, case r when 'yes' then true when 'no' then false end, 'เจ้าของบัญชี');
    exception when others then r := 'review'; err := left(sqlerrm, 200);
    end;
  elsif r = 'yes' and not merged then
    if q.review_only then r := 'review';
    else
      begin
        m := gt_private.identity_merge_v1(q.keep_go_id, q.other_go_id, 'เจ้าของบัญชียืนยันเองว่าไปแข่งทุกงานของรหัสนี้ (คำถามเลขที่ ' || q.id || ')');
        mid := (m->>'merge_id')::bigint;
      exception when others then r := 'review'; err := left(sqlerrm, 200);
      end;
    end if;
  elsif r <> 'yes' and merged then
    perform gt_private.identity_merge_undo_v1(q.merge_id, 'เจ้าของบัญชีเปลี่ยนคำตอบ');
    mid := null;
  end if;
  update gt_private.identity_questions_v1 set status = r, answers = to_jsonb(p_answers), answered_at = now(), answered_by = auth.uid(),
    merge_id = mid, merge_error = err where id = q.id;
  insert into gt_private.identity_answer_log_v1(question_id, action, answers, result, by_user) values (q.id, 'answer', to_jsonb(p_answers), r, auth.uid());
  return jsonb_build_object('ok', true, 'status', r);
end $$;

create or replace function public.gt_admin_identity_questions_v2() returns jsonb
language plpgsql stable security definer set search_path to 'pg_catalog' as $$
begin
  if not public.gt_is_platform_admin_v1() then raise exception 'NOT_ALLOWED' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'kind', q.kind, 'name', q.full_name, 'other_name', q.other_name, 'keep', q.keep_go_id, 'other', q.other_go_id,
      'events', q.events, 'answers', q.answers, 'answered_at', q.answered_at, 'review_only', q.review_only, 'merge_error', q.merge_error,
      'merged', q.joined, 'moved_to', mv.go_id, 'moved_kind', mv.kind,
      'status', case when q.status in ('yes','same') and not q.joined then 'different'
                     when q.kind = 'link' and mv.kind = 'link' and mv.go_id <> q.keep_go_id then 'different' else q.status end,
      'signed_in', exists (select 1 from public.gt_athletes a join auth.users u on u.id = a.claimed_by where a.go_id = q.keep_go_id and u.last_sign_in_at is not null))
    order by array_position(array['review','open','yes','same','no','different'], q.status), q.answered_at desc nulls last, q.full_name, q.id)
    from (select z.*, gt_private.identity_question_joined_v1(z) joined from gt_private.identity_questions_v1 z) q
    left join gt_private.local_person_moves_v1 mv on mv.local_id = q.other_go_id and mv.undone_at is null), '[]'::jsonb);
end $$;
-- หน้าเดิม (ก่อนอัปเดตเว็บ) เห็นเฉพาะคำถามแบบเดิม
create or replace function public.gt_admin_identity_questions_v1() returns jsonb
language sql stable security definer set search_path to 'pg_catalog' as $$
  select coalesce(jsonb_agg(x order by n), '[]'::jsonb) from jsonb_array_elements(public.gt_admin_identity_questions_v2()) with ordinality t(x, n) where x->>'kind' = 'merge'
$$;

create or replace function public.gt_admin_identity_decide_v1(p_id bigint, p_same boolean) returns jsonb
language plpgsql security definer set search_path to 'pg_catalog' as $$
declare q gt_private.identity_questions_v1; merged boolean; m jsonb; mid bigint; r text;
begin
  if not public.gt_is_platform_admin_v1() then raise exception 'NOT_ALLOWED' using errcode = '42501'; end if;
  if p_same is null then raise exception 'BAD_DECISION'; end if;
  select * into q from gt_private.identity_questions_v1 where id = p_id for update;
  if q.id is null then raise exception 'NOT_FOUND'; end if;
  merged := gt_private.identity_question_joined_v1(q);
  mid := q.merge_id; r := case when p_same then 'same' else 'different' end;
  if q.kind = 'link' then
    perform gt_private.identity_link_apply_v1(q.id, p_same, 'เจ้าของระบบ');
  elsif p_same and not merged then
    m := gt_private.identity_merge_v1(q.keep_go_id, q.other_go_id, 'เจ้าของระบบตรวจคำตอบแล้วยืนยันว่าเป็นคนเดียวกัน (คำถามเลขที่ ' || q.id || ')');
    mid := (m->>'merge_id')::bigint;
  elsif not p_same and merged then
    perform gt_private.identity_merge_undo_v1(q.merge_id, 'เจ้าของระบบตรวจแล้วว่าเป็นคนละคน');
    mid := null;
  end if;
  -- the same pair can be asked from both accounts: one decision closes both
  update gt_private.identity_questions_v1 set status = r, merge_id = mid, merge_error = null, decided_at = now(), decided_by = auth.uid()
   where id = q.id or (keep_go_id = q.other_go_id and other_go_id = q.keep_go_id);
  insert into gt_private.identity_answer_log_v1(question_id, action, answers, result, by_user) values (q.id, 'decide', q.answers, r, auth.uid());
  return jsonb_build_object('ok', true, 'status', r);
end $$;

revoke all on function gt_private.local_person_move_v1(text, text, text), gt_private.local_person_undo_v1(bigint, text), gt_private.identity_person_cards_v1(text),
  gt_private.identity_ask_local_v1(text, int), gt_private.identity_question_joined_v1(gt_private.identity_questions_v1), gt_private.identity_link_apply_v1(bigint, boolean, text) from public, anon, authenticated;
revoke all on function public.gt_my_identity_question_v2(), public.gt_admin_identity_questions_v2() from public, anon;
grant execute on function public.gt_my_identity_question_v2(), public.gt_admin_identity_questions_v2() to authenticated;
