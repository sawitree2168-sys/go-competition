-- ถามเจ้าของบัญชีว่าผลแข่งชื่อเดียวกันเป็นของตัวเองไหม (แบบที่ครูอนุมัติ 19 ธ.ค. 2569)
-- All "yes" merges through gt_private.identity_merge_v1 (reversible); all "no" keeps them apart; anything else waits for the owner.

create table if not exists gt_private.identity_questions_v1 (
  id bigint generated always as identity primary key,
  keep_go_id text not null, other_go_id text not null, full_name text not null,
  events jsonb not null check (jsonb_typeof(events) = 'array' and jsonb_array_length(events) > 0),
  review_only boolean not null default false,   -- both IDs have accounts: never merged automatically
  status text not null default 'open' check (status in ('open','yes','no','review','same','different')),
  answers jsonb, answered_at timestamptz, answered_by uuid,
  merge_id bigint references gt_private.identity_merges_v1(id), merge_error text,
  decided_at timestamptz, decided_by uuid, created_at timestamptz not null default now(),
  unique (keep_go_id, other_go_id), check (keep_go_id <> other_go_id)
);
create table if not exists gt_private.identity_answer_log_v1 (
  id bigint generated always as identity primary key,
  question_id bigint not null references gt_private.identity_questions_v1(id),
  action text not null, answers jsonb, result text not null, by_user uuid, at timestamptz not null default now()
);
alter table gt_private.identity_questions_v1 enable row level security;
alter table gt_private.identity_answer_log_v1 enable row level security;
revoke all on gt_private.identity_questions_v1, gt_private.identity_answer_log_v1 from public, anon, authenticated;

-- What the athlete is asked about, copied into the question so it stays readable after a merge.
create or replace function gt_private.identity_event_cards_v1(p_go_id text) returns jsonb
language sql stable security definer set search_path to 'pg_catalog' as $$
  with me as (select id from public.gt_history_people where go_id = p_go_id),
  g as (select m.event_id, m.division, o.full_name opp
        from me join public.gt_history_matches m on me.id in (m.player_a, m.player_b)
        left join public.gt_history_people o on o.id = case when m.player_a = me.id then m.player_b else m.player_a end),
  pl as (select x->>'event_id' e, x->>'division' d, (x->>'place')::int place, (x->>'players')::int players
         from jsonb_array_elements(coalesce(gt_private.history_person_placings_v1(p_go_id), '[]'::jsonb)) x)
  select coalesce(jsonb_agg(c.v order by c.d nulls last, c.title), '[]'::jsonb) from (
    select e.title, e.event_date d, jsonb_build_object('event_id', e.id, 'title', e.title, 'date', e.event_date, 'year', e.event_year,
      'divisions', (select jsonb_agg(jsonb_build_object('name', z.division, 'place', pl.place, 'players', pl.players) order by z.division)
                    from (select distinct division from g where g.event_id = e.id) z left join pl on pl.e = e.id and pl.d = z.division),
      'opponents', (select coalesce(jsonb_agg(distinct g.opp), '[]'::jsonb) from g where g.event_id = e.id and g.opp is not null)) v
    from public.gt_history_events e where e.id in (select event_id from g)) c
$$;
revoke all on function gt_private.identity_event_cards_v1(text) from public, anon, authenticated;

create or replace function gt_private.identity_ask_v1(p_keep text, p_other text, p_review_only boolean default false) returns bigint
language plpgsql security definer set search_path to 'pg_catalog' as $$
declare n text; q bigint;
begin
  select full_name into n from public.gt_athletes where go_id = p_keep and claimed_by is not null;
  if n is null then raise exception 'KEEP_HAS_NO_ACCOUNT'; end if;
  insert into gt_private.identity_questions_v1(keep_go_id, other_go_id, full_name, events, review_only)
  values (p_keep, p_other, n, gt_private.identity_event_cards_v1(p_other), p_review_only)
  on conflict (keep_go_id, other_go_id) do nothing returning id into q;
  return q;
end $$;
revoke all on function gt_private.identity_ask_v1(text, text, boolean) from public, anon, authenticated;

create or replace function gt_private.identity_question_merged_v1(p_merge_id bigint) returns boolean
language sql stable security definer set search_path to 'pg_catalog' as $$
  select exists (select 1 from gt_private.identity_merges_v1 where id = p_merge_id and undone_at is null)
$$;
revoke all on function gt_private.identity_question_merged_v1(bigint) from public, anon, authenticated;

-- The signed-in athlete's own question. Closed by the owner, or split again after a merge = not shown.
create or replace function public.gt_my_identity_question_v1() returns jsonb
language sql stable security definer set search_path to 'pg_catalog' as $$
  select (select jsonb_build_object('id', q.id, 'name', q.full_name, 'events', q.events, 'status', q.status, 'answers', q.answers)
   from gt_private.identity_questions_v1 q join public.gt_athletes a on a.go_id = q.keep_go_id
   where auth.uid() is not null and a.claimed_by = auth.uid() and q.status in ('open','yes','no','review')
     and not (q.status = 'yes' and not gt_private.identity_question_merged_v1(q.merge_id))
   order by (q.status = 'open') desc, q.id limit 1)
$$;

create or replace function public.gt_answer_identity_question_v1(p_id bigint, p_answers text[]) returns jsonb
language plpgsql security definer set search_path to 'pg_catalog' as $$
declare q gt_private.identity_questions_v1; r text; err text; m jsonb; mid bigint; merged boolean;
begin
  if auth.uid() is null then raise exception 'NOT_ALLOWED' using errcode = '42501'; end if;
  select x.* into q from gt_private.identity_questions_v1 x join public.gt_athletes a on a.go_id = x.keep_go_id
   where x.id = p_id and a.claimed_by = auth.uid() for update of x;
  if q.id is null then raise exception 'NOT_FOUND'; end if;
  merged := gt_private.identity_question_merged_v1(q.merge_id);
  if q.status in ('same','different') or (q.status = 'yes' and not merged) then raise exception 'CLOSED'; end if;
  if p_answers is null or cardinality(p_answers) <> jsonb_array_length(q.events)
     or exists (select 1 from unnest(p_answers) v where v is null or v not in ('yes','no','unsure')) then raise exception 'BAD_ANSWERS'; end if;
  r := case when 'yes' = all(p_answers) then 'yes' when 'no' = all(p_answers) then 'no' else 'review' end;
  mid := q.merge_id;
  if r = 'yes' and not merged then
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

create or replace function public.gt_admin_identity_questions_v1() returns jsonb
language plpgsql stable security definer set search_path to 'pg_catalog' as $$
begin
  if not public.gt_is_platform_admin_v1() then raise exception 'NOT_ALLOWED' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'name', q.full_name, 'keep', q.keep_go_id, 'other', q.other_go_id,
      'events', q.events, 'answers', q.answers, 'answered_at', q.answered_at, 'review_only', q.review_only, 'merge_error', q.merge_error,
      'merged', gt_private.identity_question_merged_v1(q.merge_id),
      'status', case when q.status in ('yes','same') and not gt_private.identity_question_merged_v1(q.merge_id) then 'different' else q.status end,
      'signed_in', exists (select 1 from public.gt_athletes a join auth.users u on u.id = a.claimed_by where a.go_id = q.keep_go_id and u.last_sign_in_at is not null))
    order by array_position(array['review','open','yes','same','no','different'], q.status), q.answered_at desc nulls last, q.id)
    from gt_private.identity_questions_v1 q), '[]'::jsonb);
end $$;

create or replace function public.gt_admin_identity_decide_v1(p_id bigint, p_same boolean) returns jsonb
language plpgsql security definer set search_path to 'pg_catalog' as $$
declare q gt_private.identity_questions_v1; merged boolean; m jsonb; mid bigint; r text;
begin
  if not public.gt_is_platform_admin_v1() then raise exception 'NOT_ALLOWED' using errcode = '42501'; end if;
  if p_same is null then raise exception 'BAD_DECISION'; end if;
  select * into q from gt_private.identity_questions_v1 where id = p_id for update;
  if q.id is null then raise exception 'NOT_FOUND'; end if;
  merged := gt_private.identity_question_merged_v1(q.merge_id);
  mid := q.merge_id; r := case when p_same then 'same' else 'different' end;
  if p_same and not merged then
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

revoke all on function public.gt_my_identity_question_v1(), public.gt_answer_identity_question_v1(bigint, text[]),
  public.gt_admin_identity_questions_v1(), public.gt_admin_identity_decide_v1(bigint, boolean) from public, anon;
grant execute on function public.gt_my_identity_question_v1(), public.gt_answer_identity_question_v1(bigint, text[]),
  public.gt_admin_identity_questions_v1(), public.gt_admin_identity_decide_v1(bigint, boolean) to authenticated;
