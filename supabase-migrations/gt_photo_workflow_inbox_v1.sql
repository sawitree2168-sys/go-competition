-- Parent result photos → workflow (สถานะงาน), athlete inbox notifications, name review alerts, and a
-- wall-list import that writes the central history so every athlete in the division gets the stats.
-- Adds tables/columns/functions only. Existing rows keep their status.
create extension if not exists fuzzystrmatch with schema extensions;

-- 1. Workflow columns and statuses
alter table public.gt_photo_inbox_v1
  add column if not exists submitter_user uuid,
  add column if not exists submitter_go_id text,
  add column if not exists resend_reasons text[] not null default '{}',
  add column if not exists imported_divisions text[] not null default '{}',
  -- Workflow stage kept beside the original status (the original status rule is left untouched).
  add column if not exists workflow_status text check (workflow_status in ('processing','needs_resend','imported'));

create or replace function gt_private.photo_status_v1(p_status text, p_workflow text) returns text
language sql immutable set search_path to 'pg_catalog' as $$
  select case when p_status in ('approved','rejected','uploading') then p_status else coalesce(p_workflow, p_status) end
$$;

-- 2. Notifications (athlete inbox). Read only through RPCs.
create table if not exists gt_private.notifications_v1 (
  id bigint generated always as identity primary key,
  user_id uuid, go_id text,
  kind text not null, title text not null, body text not null default '', link text,
  submission_id uuid, created_at timestamptz not null default now(), read_at timestamptz,
  check (user_id is not null or go_id is not null)
);
create index if not exists notifications_v1_user_idx on gt_private.notifications_v1(user_id, created_at desc);
create index if not exists notifications_v1_go_idx on gt_private.notifications_v1(go_id, created_at desc);
alter table gt_private.notifications_v1 enable row level security;
revoke all on gt_private.notifications_v1 from public, anon, authenticated;

create or replace function gt_private.notify_v1(p_users uuid[], p_go_ids text[], p_kind text, p_title text, p_body text, p_link text, p_submission uuid default null)
returns int language plpgsql security definer set search_path to 'pg_catalog' as $$
declare n int := 0; u uuid; g text;
begin
  -- A user whose own athlete GO ID is also in p_go_ids gets one notification, not two.
  foreach g in array coalesce(array(select distinct x from unnest(p_go_ids) x where x is not null and x <> ''), '{}') loop
    insert into gt_private.notifications_v1(go_id, kind, title, body, link, submission_id) values (g, p_kind, p_title, p_body, p_link, p_submission);
    n := n + 1;
  end loop;
  foreach u in array coalesce(array(select distinct x from unnest(p_users) x where x is not null), '{}') loop
    if not exists (select 1 from public.gt_athletes a where a.claimed_by = u and a.go_id = any(coalesce(p_go_ids,'{}'))) then
      insert into gt_private.notifications_v1(user_id, kind, title, body, link, submission_id) values (u, p_kind, p_title, p_body, p_link, p_submission);
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;
revoke all on function gt_private.notify_v1(uuid[],text[],text,text,text,text,uuid) from public, anon, authenticated;

create or replace function public.gt_my_notifications_v1(p_limit int default 30) returns jsonb
language sql stable security definer set search_path to 'pg_catalog' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'kind', n.kind, 'title', n.title, 'body', n.body, 'link', n.link,
    'created_at', n.created_at, 'read', n.read_at is not null) order by n.created_at desc), '[]'::jsonb)
  from (select * from gt_private.notifications_v1 n
        where auth.uid() is not null and (n.user_id = auth.uid()
          or n.go_id in (select a.go_id from public.gt_athletes a where a.claimed_by = auth.uid()))
        order by n.created_at desc limit least(greatest(coalesce(p_limit,30),1),100)) n
$$;
revoke all on function public.gt_my_notifications_v1(int) from public, anon;
grant execute on function public.gt_my_notifications_v1(int) to authenticated;

create or replace function public.gt_my_notifications_read_v1(p_ids bigint[] default null) returns int
language plpgsql security definer set search_path to 'pg_catalog' as $$
declare n int;
begin
  if auth.uid() is null then return 0; end if;
  update gt_private.notifications_v1 x set read_at = now()
  where x.read_at is null and (p_ids is null or x.id = any(p_ids))
    and (x.user_id = auth.uid() or x.go_id in (select a.go_id from public.gt_athletes a where a.claimed_by = auth.uid()));
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.gt_my_notifications_read_v1(bigint[]) from public, anon;
grant execute on function public.gt_my_notifications_read_v1(bigint[]) to authenticated;

-- 3. Submission start: remember the signed-in sender (and their athlete) so updates reach their inbox.
create or replace function public.gt_photo_intake_start_v2(
  p_token uuid, p_event text, p_history_event_id text, p_divisions text[], p_more text,
  p_more_note text default '', p_athlete text default '', p_note text default ''
) returns uuid language plpgsql security definer set search_path to 'pg_catalog' as $$
declare
  v uuid; v_event text; v_hist text; v_divs text[]; v_date text := '';
begin
  v_event := left(btrim(regexp_replace(coalesce(p_event,''), '\s+', ' ', 'g')), 200);
  if length(v_event) < 3 then raise exception 'EVENT_REQUIRED'; end if;
  if p_more is null or p_more not in ('yes','no','unknown') then raise exception 'MORE_REQUIRED'; end if;
  select array_agg(d order by ord) into v_divs from (
    select distinct on (gt_private.photo_text_key_v1(x)) left(btrim(x),80) d, ord
    from unnest(coalesce(p_divisions,'{}')) with ordinality u(x, ord)
    where gt_private.photo_text_key_v1(x) is not null
    order by gt_private.photo_text_key_v1(x), ord
  ) s;
  if v_divs is null or cardinality(v_divs) = 0 then raise exception 'DIVISION_REQUIRED'; end if;
  if cardinality(v_divs) > 20 then v_divs := v_divs[1:20]; end if;
  if p_history_event_id is not null then
    select e.id, coalesce(e.event_date::text,'') into v_hist, v_date from public.gt_history_events e where e.id = p_history_event_id;
  end if;
  v := public.gt_photo_intake_start_v1(
    p_token, p_athlete, v_event,
    concat_ws(E'\n',
      'รุ่นในภาพ: ' || array_to_string(v_divs, ', '),
      'ยังมีรุ่นอื่นอีกไหม: ' || case p_more when 'yes' then 'มีอีก' when 'no' then 'ครบแล้ว' else 'ไม่ทราบ' end,
      nullif('รุ่นที่ยังขาด: ' || btrim(coalesce(p_more_note,'')), 'รุ่นที่ยังขาด: '),
      nullif(btrim(coalesce(p_note,'')), ''))
  );
  update public.gt_photo_inbox_v1 set
    event_key = gt_private.photo_text_key_v1(v_event), history_event_id = v_hist, divisions = v_divs,
    more_divisions = p_more, more_note = left(btrim(coalesce(p_more_note,'')), 300),
    submitter_user = auth.uid(),
    submitter_go_id = (select a.go_id from public.gt_athletes a where auth.uid() is not null and a.claimed_by = auth.uid() order by a.created_at limit 1),
    draft = jsonb_build_object('event', v_event, 'date', v_date,
      'division', case when cardinality(v_divs) = 1 then v_divs[1] else '' end, 'games', '[]'::jsonb)
  where id = v;
  return v;
end $$;

-- 4. Receipt for the parent (capability link): status, reasons, what was sent.
create or replace function public.gt_photo_receipt_v2(p_id uuid, p_token uuid) returns jsonb
language sql stable security definer set search_path to 'pg_catalog' as $$
  select jsonb_build_object('id', i.id, 'status', gt_private.photo_status_v1(i.status, i.workflow_status), 'files', jsonb_array_length(i.files), 'created_at', i.created_at,
    'updated_at', i.updated_at, 'admin_note', i.admin_note, 'reasons', to_jsonb(i.resend_reasons), 'event', i.event_name,
    'divisions', to_jsonb(i.divisions), 'imported_divisions', to_jsonb(i.imported_divisions), 'history_event_id', i.history_event_id)
  from public.gt_photo_inbox_v1 i where i.id = p_id and i.token_hash = md5(p_token::text)
$$;
revoke all on function public.gt_photo_receipt_v2(uuid,uuid) from public;
grant execute on function public.gt_photo_receipt_v2(uuid,uuid) to anon, authenticated;

-- Several receipts at once (receipts remembered on this phone).
create or replace function public.gt_photo_receipts_v1(p_items jsonb) returns jsonb
language sql stable security definer set search_path to 'pg_catalog' as $$
  select coalesce(jsonb_agg(public.gt_photo_receipt_v2((x->>'id')::uuid, (x->>'key')::uuid) order by ord), '[]'::jsonb)
  from jsonb_array_elements(case when jsonb_typeof(p_items) = 'array' then p_items else '[]'::jsonb end) with ordinality t(x, ord)
  where ord <= 30 and x->>'id' ~ '^[a-f0-9-]{36}$' and x->>'key' ~ '^[a-f0-9-]{36}$'
    and public.gt_photo_receipt_v2((x->>'id')::uuid, (x->>'key')::uuid) is not null
$$;
revoke all on function public.gt_photo_receipts_v1(jsonb) from public;
grant execute on function public.gt_photo_receipts_v1(jsonb) to anon, authenticated;

-- Signed-in sender's own submissions (no capability link needed).
create or replace function public.gt_my_photo_submissions_v1() returns jsonb
language sql stable security definer set search_path to 'pg_catalog' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'status', gt_private.photo_status_v1(i.status, i.workflow_status), 'event', i.event_name, 'divisions', to_jsonb(i.divisions),
    'reasons', to_jsonb(i.resend_reasons), 'admin_note', i.admin_note, 'created_at', i.created_at, 'updated_at', i.updated_at,
    'history_event_id', i.history_event_id, 'imported_divisions', to_jsonb(i.imported_divisions)) order by i.created_at desc), '[]'::jsonb)
  from public.gt_photo_inbox_v1 i
  where auth.uid() is not null and i.status <> 'uploading' and i.submitter_user = auth.uid()
$$;
revoke all on function public.gt_my_photo_submissions_v1() from public, anon;
grant execute on function public.gt_my_photo_submissions_v1() to authenticated;

-- 5. Admin: move a submission along the workflow, with ready-made reasons for "ส่งใหม่".
create or replace function public.gt_photo_workflow_set_v1(p_id uuid, p_status text, p_reasons text[] default '{}', p_note text default '')
returns jsonb language plpgsql security definer set search_path to 'pg_catalog' as $$
declare old public.gt_photo_inbox_v1; v_title text; v_body text; v_link text; v_reasons text[];
begin
  if not public.gt_is_platform_admin_v1() then raise exception 'NOT_ALLOWED' using errcode = '42501'; end if;
  if p_status not in ('pending','processing','needs_resend','rejected') then raise exception 'BAD_STATUS'; end if;
  select * into old from public.gt_photo_inbox_v1 where id = p_id and status <> 'uploading' for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  v_reasons := array(select left(btrim(r),200) from unnest(coalesce(p_reasons,'{}')) r where btrim(r) <> '' limit 10);
  if p_status = 'needs_resend' and cardinality(v_reasons) = 0 and btrim(coalesce(p_note,'')) = '' then raise exception 'REASON_REQUIRED'; end if;
  update public.gt_photo_inbox_v1 set
    status = case when p_status = 'rejected' then 'rejected' when status in ('approved','rejected') then 'pending' else status end,
    workflow_status = case when p_status in ('pending','rejected') then null else p_status end,
    resend_reasons = case when p_status = 'needs_resend' then v_reasons else '{}' end,
    admin_note = nullif(left(btrim(coalesce(p_note,'')),1000), ''), reviewed_by = auth.uid(), updated_at = now()
  where id = p_id;
  insert into gt_private.photo_review_log_v1(submission_id, actor, action, before_data, after_data)
  values (p_id, auth.uid(), 'workflow:' || p_status, to_jsonb(old), jsonb_build_object('reasons', v_reasons, 'note', p_note));
  v_link := '/account#notifications';
  if p_status = 'processing' then
    v_title := 'ได้รับภาพแล้ว กำลังทำวอลล์ลิสต์';
    v_body := old.event_name || ' • ผู้ดูแลกำลังนำผลเข้าระบบ จะแจ้งอีกครั้งเมื่อเข้าสถิติแล้ว';
  elsif p_status = 'needs_resend' then
    v_title := 'ภาพผลการแข่งขันยังไม่ครบ กรุณาส่งใหม่';
    v_body := old.event_name || ' • ' || coalesce(nullif(array_to_string(v_reasons, ' • '), ''), '') ||
      case when btrim(coalesce(p_note,'')) <> '' then ' • ' || btrim(p_note) else '' end;
    v_link := '/results/submit?resend=' || p_id::text;
  elsif p_status = 'rejected' then
    v_title := 'ผู้ดูแลไม่สามารถใช้ภาพนี้ได้';
    v_body := old.event_name || coalesce(' • ' || nullif(btrim(p_note),''), '');
  else
    return jsonb_build_object('ok', true);
  end if;
  perform gt_private.notify_v1(array[old.submitter_user], array[old.submitter_go_id], 'photo_' || p_status, v_title, v_body, v_link, p_id);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.gt_photo_workflow_set_v1(uuid,text,text[],text) from public, anon;
grant execute on function public.gt_photo_workflow_set_v1(uuid,text,text[],text) to authenticated;

-- 6. Names that look close to an existing athlete wait for the owner's decision.
create table if not exists gt_private.photo_name_review_v1 (
  id uuid primary key default gen_random_uuid(),
  event_id text not null, division text not null, source_name text not null, source_dan text,
  placeholder_id text not null unique, candidates jsonb not null default '[]',
  status text not null default 'open' check (status in ('open','linked','created')),
  decided_go_id text, decided_by uuid, decided_at timestamptz, created_at timestamptz not null default now()
);
alter table gt_private.photo_name_review_v1 enable row level security;
revoke all on gt_private.photo_name_review_v1 from public, anon, authenticated;

create or replace function gt_private.photo_name_key_v1(p text) returns text
language sql immutable set search_path to 'pg_catalog' as $$
  select nullif(lower(btrim(regexp_replace(regexp_replace(btrim(coalesce(p,'')),
    '^(เด็กชาย|เด็กหญิง|ด\.ช\.|ด\.ญ\.|นางสาว|น\.ส\.|นาย|นาง|mr\.?|ms\.?|mrs\.?|miss)\s*', '', 'i'), '\s+', ' ', 'g'))), '')
$$;

-- Known people: identity registry + central history people with a GO ID.
create or replace function gt_private.photo_known_people_v1() returns table(go_id text, full_name text, k text)
language sql stable security definer set search_path to 'pg_catalog' as $$
  select distinct on (s.go_id) s.go_id, s.full_name, gt_private.photo_name_key_v1(s.full_name)
  from (select r.go_id, r.full_name, 1 pri from gt_private.history_identity_registry_v1 r where r.go_id is not null
        union all select p.go_id, p.full_name, 2 from public.gt_history_people p where p.go_id is not null) s
  where gt_private.photo_name_key_v1(s.full_name) is not null
  order by s.go_id, s.pri
$$;

create or replace function gt_private.photo_new_person_v1(p_name text) returns text
language plpgsql security definer set search_path to 'pg_catalog' as $$
declare v_go text := gt_private.next_go_id_v1(); v_name text := left(btrim(regexp_replace(p_name, '\s+', ' ', 'g')), 200);
begin
  insert into gt_private.history_identity_registry_v1(go_id, full_name, source_tab, ownership_status, updated_at)
  values (v_go, v_name, 'ผู้เล่นจากการแข่งขัน', 'unverified', now());
  insert into public.gt_history_people(id, go_id, full_name) values (v_go, v_go, v_name) on conflict (id) do nothing;
  return v_go;
end $$;
revoke all on function gt_private.photo_new_person_v1(text) from public, anon, authenticated;

-- 7. Import one division's wall list read from parent photos (run by the owner's Claude sessions).
-- p_players: [{"key":"1","name":"ชื่อ นามสกุล","dan":"1050"}]  (dan optional)
-- p_games:   [{"round":"1","a":"1","b":"4","winner":"1"}, {"round":"3","a":"2","kind":"bye"}, {"round":"2","a":"3","b":"5","winner":"5","kind":"walkover"}]
create or replace function gt_private.photo_walllist_import_v1(
  p_event_id text, p_title text, p_date date, p_division text, p_players jsonb, p_games jsonb, p_submission_ids uuid[] default '{}'
) returns jsonb language plpgsql security definer set search_path to 'pg_catalog' as $$
declare
  pl jsonb; g jsonb; v_key text; v_name text; v_k text; v_dan text; v_dir text; v_go text; v_cands jsonb; v_cnt int;
  v_map jsonb := '{}'; v_linked jsonb := '[]'; v_created jsonb := '[]'; v_review jsonb := '[]';
  v_a text; v_b text; v_w text; v_kind text; v_round text; v_games int := 0; v_batch text := 'parent-photo-' || to_char(now(), 'YYYYMMDD') || '-' || left(md5(p_event_id || '|' || p_division), 8);
  v_rid uuid; v_go_ids text[]; v_title text; v_link text; s record;
begin
  if p_event_id !~ '^[a-z0-9]+:[A-Za-z0-9_-]{1,40}$' or btrim(coalesce(p_division,'')) = '' then raise exception 'BAD_EVENT_OR_DIVISION'; end if;
  if exists (select 1 from public.gt_history_matches m where m.event_id = p_event_id and m.division = p_division and m.import_batch not like 'parent-photo-%') then
    raise exception 'DIVISION_ALREADY_FROM_OTHER_SOURCE';
  end if;
  -- A division already imported is never overwritten here.
  if exists (select 1 from public.gt_history_matches m where m.event_id = p_event_id and m.division = p_division) then
    raise exception 'DIVISION_ALREADY_IMPORTED';
  end if;
  insert into gt_private.history_central_batches_v1(id, payload_hash, summary)
  values (v_batch, md5(p_players::text || p_games::text), jsonb_build_object('source', 'parent photos read by Claude, checked by admin',
    'event_id', p_event_id, 'division', p_division, 'players', jsonb_array_length(p_players), 'games', jsonb_array_length(p_games)))
  on conflict (id) do nothing;
  insert into public.gt_history_events(id, title, event_year, event_date, date_status, source_url)
  values (p_event_id, p_title, extract(year from p_date)::int, p_date, 'verified', 'parent-photo')
  on conflict (id) do nothing;

  for pl in select value from jsonb_array_elements(p_players) loop
    v_key := pl->>'key'; v_name := btrim(regexp_replace(pl->>'name', '\s+', ' ', 'g')); v_k := gt_private.photo_name_key_v1(v_name);
    v_dan := nullif(btrim(coalesce(pl->>'dan','')), ''); v_go := null; v_dir := null;
    if v_key is null or v_k is null then raise exception 'BAD_PLAYER %', pl; end if;
    -- (a) dan number → association dan directory name → GO ID
    if v_dan is not null then
      select d.full_name into v_dir from gt_private.legacy_dan_directory_v5 d where d.dan_number::text = v_dan limit 1;
      if v_dir is not null then
        select min(k.go_id), count(*) into v_go, v_cnt from gt_private.photo_known_people_v1() k where k.k = gt_private.photo_name_key_v1(v_dir);
        if v_cnt <> 1 then v_go := null; end if;
      end if;
    end if;
    -- (b) exact name, exactly one person
    if v_go is null then
      select min(k.go_id), count(*) into v_go, v_cnt from gt_private.photo_known_people_v1() k where k.k = v_k;
      if v_cnt <> 1 then v_go := null; end if;
    else v_cnt := 1; end if;
    if v_go is not null then
      v_linked := v_linked || jsonb_build_object('name', v_name, 'go_id', v_go);
    else
      -- (c) close names (1–2 letters apart, swapped first/last, same surname) or duplicate exact names → owner decides
      select coalesce(jsonb_agg(jsonb_build_object('go_id', c.go_id, 'name', c.full_name) order by c.dist), '[]') into v_cands from (
        select k.go_id, k.full_name, extensions.levenshtein(left(k.k,250), left(v_k,250)) dist from gt_private.photo_known_people_v1() k
        where k.k = v_k
           or (length(v_k) >= 6 and extensions.levenshtein(left(k.k,250), left(v_k,250)) <= 2)
           or (position(' ' in v_k) > 0 and k.k = split_part(v_k,' ',2) || ' ' || split_part(v_k,' ',1))
           or (position(' ' in v_k) > 0 and split_part(k.k,' ',2) <> '' and split_part(k.k,' ',2) = split_part(v_k,' ',2)
               and extensions.levenshtein(left(split_part(k.k,' ',1),250), left(split_part(v_k,' ',1),250)) <= 2)
        order by dist limit 5) c;
      if jsonb_array_length(v_cands) > 0 then
        select r.placeholder_id into v_go from gt_private.photo_name_review_v1 r
          where r.event_id = p_event_id and r.division = p_division and r.source_name = v_name;
        if v_go is null then
          v_rid := gen_random_uuid(); v_go := 'local:photo-' || replace(v_rid::text, '-', '');
          insert into gt_private.photo_name_review_v1(id, event_id, division, source_name, source_dan, placeholder_id, candidates)
          values (v_rid, p_event_id, p_division, v_name, v_dan, v_go, v_cands);
          insert into public.gt_history_people(id, go_id, full_name) values (v_go, null, v_name) on conflict (id) do nothing;
        end if;
        v_review := v_review || jsonb_build_object('name', v_name, 'candidates', v_cands);
      else
        -- (d) nobody like this yet → new athlete with a new GO ID
        v_go := gt_private.photo_new_person_v1(v_name);
        v_created := v_created || jsonb_build_object('name', v_name, 'go_id', v_go);
      end if;
    end if;
    v_map := v_map || jsonb_build_object(v_key, v_go);
  end loop;

  for g in select value from jsonb_array_elements(p_games) loop
    v_round := g->>'round'; v_kind := coalesce(g->>'kind', 'played');
    v_a := v_map->>(g->>'a'); v_b := case when g->>'b' is null then null else v_map->>(g->>'b') end;
    v_w := case when g->>'winner' is null then null else v_map->>(g->>'winner') end;
    if v_a is null or v_round is null or v_kind not in ('played','bye','walkover') then raise exception 'BAD_GAME %', g; end if;
    if v_kind = 'bye' then v_b := null; v_w := v_a;
    elsif v_b is null or v_w is null or v_w not in (v_a, v_b) then raise exception 'BAD_GAME %', g; end if;
    insert into public.gt_history_matches(id, event_id, player_a, player_b, winner, result, kind, division, round_label, board_label, source_url, import_batch, counts_for_stats)
    values (p_event_id || ':photo:' || md5(p_division) || ':r' || v_round || ':' || (g->>'a') || '-' || coalesce(g->>'b','bye'),
      p_event_id, v_a, v_b, v_w, 'decisive', v_kind, p_division, v_round, null, 'parent-photo', v_batch, true);
    v_games := v_games + 1;
  end loop;
  perform gt_private.refresh_history_standings_v1();

  v_link := '/results/history/' || p_event_id || '?division=' || replace(p_division, ' ', '%20');
  v_title := 'ผลการแข่งขันเข้าสถิติแล้ว';
  -- Senders of these photos
  for s in select * from public.gt_photo_inbox_v1 where id = any(coalesce(p_submission_ids,'{}')) loop
    update public.gt_photo_inbox_v1 set
      imported_divisions = array(select distinct x from unnest(imported_divisions || p_division) x),
      history_event_id = p_event_id,
      status = case when status in ('rejected','draft') then 'pending' else status end,
      workflow_status = case when (select count(*) from unnest(s.divisions) d where gt_private.photo_text_key_v1(d) not in
                 (select gt_private.photo_text_key_v1(x) from unnest(s.imported_divisions || p_division) x)) = 0
                 or s.divisions = array['ไม่ทราบชื่อรุ่น'] then 'imported' else 'processing' end,
      updated_at = now()
    where id = s.id;
    perform gt_private.notify_v1(array[s.submitter_user], array[s.submitter_go_id], 'photo_imported', v_title,
      p_title || ' • รุ่น ' || p_division || ' • ขอบคุณที่ส่งภาพค่ะ', v_link, s.id);
  end loop;
  -- Every athlete with a GO ID in this division
  v_go_ids := array(select distinct x from public.gt_history_matches m, lateral (values (m.player_a), (m.player_b)) v(x)
                    where m.event_id = p_event_id and m.division = p_division and x like 'GO%');
  perform gt_private.notify_v1('{}', v_go_ids, 'division_imported', v_title, p_title || ' • รุ่น ' || p_division || ' • ดูวอลล์ลิสต์และสถิติได้แล้ว', v_link, null);

  return jsonb_build_object('event_id', p_event_id, 'division', p_division, 'games', v_games,
    'linked', v_linked, 'created', v_created, 'review', v_review);
end $$;
revoke all on function gt_private.photo_walllist_import_v1(text,text,date,text,jsonb,jsonb,uuid[]) from public, anon, authenticated;

-- 8. Owner: list and decide close-name reviews
create or replace function public.gt_admin_name_reviews_v1() returns jsonb
language sql stable security definer set search_path to 'pg_catalog' as $$
  select case when not public.gt_is_platform_admin_v1() then '[]'::jsonb else coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id, 'event_id', r.event_id, 'event', e.title, 'division', r.division, 'name', r.source_name, 'dan', r.source_dan,
    'candidates', r.candidates, 'created_at', r.created_at) order by r.created_at), '[]'::jsonb) end
  from gt_private.photo_name_review_v1 r left join public.gt_history_events e on e.id = r.event_id
  where r.status = 'open'
$$;
revoke all on function public.gt_admin_name_reviews_v1() from public, anon;
grant execute on function public.gt_admin_name_reviews_v1() to authenticated;

create or replace function public.gt_admin_name_review_decide_v1(p_id uuid, p_go_id text default null) returns jsonb
language plpgsql security definer set search_path to 'pg_catalog' as $$
declare r gt_private.photo_name_review_v1; v_go text; v_title text;
begin
  if not public.gt_is_platform_admin_v1() then raise exception 'NOT_ALLOWED' using errcode = '42501'; end if;
  select * into r from gt_private.photo_name_review_v1 where id = p_id and status = 'open' for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if p_go_id is not null then
    if not exists (select 1 from gt_private.photo_known_people_v1() k where k.go_id = p_go_id) then raise exception 'UNKNOWN_GO_ID'; end if;
    v_go := p_go_id;
  else
    v_go := gt_private.photo_new_person_v1(r.source_name);
  end if;
  update public.gt_history_matches set
    player_a = case when player_a = r.placeholder_id then v_go else player_a end,
    player_b = case when player_b = r.placeholder_id then v_go else player_b end,
    winner = case when winner = r.placeholder_id then v_go else winner end
  where event_id = r.event_id and r.placeholder_id in (player_a, player_b, winner);
  update gt_private.photo_name_review_v1 set status = case when p_go_id is null then 'created' else 'linked' end,
    decided_go_id = v_go, decided_by = auth.uid(), decided_at = now() where id = p_id;
  perform gt_private.refresh_history_standings_v1();
  select title into v_title from public.gt_history_events where id = r.event_id;
  perform gt_private.notify_v1('{}', array[v_go], 'division_imported', 'ผลการแข่งขันเข้าสถิติแล้ว',
    coalesce(v_title,'') || ' • รุ่น ' || r.division || ' • ดูวอลล์ลิสต์และสถิติได้แล้ว',
    '/results/history/' || r.event_id || '?division=' || replace(r.division, ' ', '%20'), null);
  return jsonb_build_object('ok', true, 'go_id', v_go);
end $$;
revoke all on function public.gt_admin_name_review_decide_v1(uuid,text) from public, anon;
grant execute on function public.gt_admin_name_review_decide_v1(uuid,text) to authenticated;

-- 9. Owner's alert counts (bell on the admin page)
create or replace function public.gt_admin_photo_alerts_v1() returns jsonb
language sql stable security definer set search_path to 'pg_catalog' as $$
  select case when not public.gt_is_platform_admin_v1() then null else jsonb_build_object(
    'pending', (select count(*) from public.gt_photo_inbox_v1 where gt_private.photo_status_v1(status, workflow_status) = 'pending'),
    'processing', (select count(*) from public.gt_photo_inbox_v1 where gt_private.photo_status_v1(status, workflow_status) = 'processing'),
    'more_divisions', (select count(*) from public.gt_photo_inbox_v1 where gt_private.photo_status_v1(status, workflow_status) in ('pending','processing') and more_divisions = 'yes'),
    'name_reviews', (select count(*) from gt_private.photo_name_review_v1 where status = 'open')) end
$$;
revoke all on function public.gt_admin_photo_alerts_v1() from public, anon;
grant execute on function public.gt_admin_photo_alerts_v1() to authenticated;
