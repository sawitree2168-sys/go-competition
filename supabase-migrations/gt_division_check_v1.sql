-- ตรวจรุ่นที่ควรแข่งจากทำเนียบคิวสมาคม (ระบบแค่เตือน ผู้จัดตัดสิน)
-- • ทำเนียบคิว: Vercel cron /api/sync/kyu อ่านชีท "ทำเนียบคิวไทย" ทุกวัน → gt_sync_kyu_directory_v1
-- • กติกาต่องาน (gt_tournaments.division_check_rule):
--     one_step    = ได้ที่ 1–3 ในรุ่นไหน รายการต่อไปต้องขึ้นรุ่นถัดไป 1 ขั้น (นับเฉพาะผลก่อนวันแข่งงานนี้)
--     association = ใช้คอลัมน์ "ระดับที่ควรแข่ง" ของทำเนียบสมาคม
--     off         = ไม่ตรวจ
-- • ระดับ (strength): 0 = 9×9 · 1 = 13×13 · 2 = 9–12 คิว · 3 = 7–8 · 4 = 5–6 · 5 = 3–4 · 6 = 1–2 คิว · 7 = ดั้ง

create table if not exists gt_private.kyu_directory_v1 (
  kyu_no text primary key,
  full_name text not null,
  name_key text not null,
  kyu_level text,
  rec_level text,
  rec_strength smallint,
  updated_text text,
  results jsonb not null default '[]'::jsonb,
  synced_at timestamptz not null default now()
);
create index if not exists kyu_directory_v1_name_key on gt_private.kyu_directory_v1 (name_key);
revoke all on gt_private.kyu_directory_v1 from public, anon, authenticated;

create table if not exists gt_private.kyu_sync_log_v1 (
  id bigserial primary key, ran_at timestamptz not null default now(), ok boolean not null, people int, error text
);
revoke all on gt_private.kyu_sync_log_v1 from public, anon, authenticated;

alter table public.gt_tournaments add column if not exists division_check_rule text not null default 'association';
do $c$ begin
  if not exists (select 1 from pg_constraint where conname = 'gt_tournaments_division_check_rule_chk') then
    alter table public.gt_tournaments add constraint gt_tournaments_division_check_rule_chk check (division_check_rule in ('one_step', 'association', 'off'));
  end if;
end $c$;

create table if not exists gt_private.division_check_exempt_v1 (
  registration_id uuid primary key references public.gt_registrations(id) on delete cascade,
  reason text not null check (char_length(reason) between 3 and 300),
  decided_by uuid, decided_at timestamptz not null default now()
);
revoke all on gt_private.division_check_exempt_v1 from public, anon, authenticated;

create or replace function gt_private.kyu_name_key_v1(p text) returns text
language sql immutable set search_path = pg_catalog as $$
  select lower(regexp_replace(regexp_replace(btrim(coalesce(p, '')), '^(ด\.ช\.|ด\.ญ\.|ด\.ญ|เด็กชาย|เด็กหญิง|นาย|นางสาว|นาง)\s*', ''), '[\s​-‍﻿]', '', 'g'))
$$;

-- ระดับของรุ่นในงาน จากชื่อรุ่น (1–2 คิว, เฟรนชิพ 9×9, 9-12 Kyu, รุ่นดั้ง …)
create or replace function gt_private.division_strength_v1(p_name text) returns smallint
language plpgsql immutable set search_path = pg_catalog as $$
declare s text := lower(replace(coalesce(p_name, ''), '×', 'x')); m text[]; k int;
begin
  if s ~ '9\s*x\s*9' or s ~ 'กระดาน\s*9($|[^0-9])' then return 0; end if;
  if s ~ '13\s*x\s*13' or s ~ 'กระดาน\s*13' then return 1; end if;
  if (s ~ 'dan' or s ~ 'ดั้ง') and s !~ 'kyu|คิว' then return 7; end if;
  m := regexp_match(s, '(\d{1,2})\s*[-–]\s*(\d{1,2})');
  if m is not null then k := least(m[1]::int, m[2]::int);
  else
    m := regexp_match(s, '(\d{1,2})\s*(k|kyu|คิว)');
    if m is null then return null; end if;
    k := m[1]::int;
  end if;
  return case when k <= 2 then 6 when k <= 4 then 5 when k <= 6 then 4 when k <= 8 then 3 else 2 end;
end $$;

create or replace function gt_private.strength_label_v1(p smallint) returns text
language sql immutable as $$
  select case p when 0 then 'กระดาน 9×9' when 1 then 'กระดาน 13×13' when 2 then '9–12 คิว' when 3 then '7–8 คิว'
                when 4 then '5–6 คิว' when 5 then '3–4 คิว' when 6 then '1–2 คิว' when 7 then 'ดั้ง' end
$$;

-- ระดับที่ต้องแข่งของคนในทำเนียบ ตามกติกา ณ วันแข่ง → {required, reason:{e,d,t}}
create or replace function gt_private.kyu_required_v1(p_kyu gt_private.kyu_directory_v1, p_rule text, p_event_date date)
returns jsonb language sql stable set search_path = public, gt_private as $$
  select case
    when p_rule = 'association' then case when p_kyu.rec_strength is null then null else jsonb_build_object(
      'required', p_kyu.rec_strength,
      'reason', jsonb_build_object('t', 'ระดับที่ควรแข่งในทำเนียบสมาคม: ' || coalesce(p_kyu.rec_level, ''), 'e', null, 'd', null)) end
    when p_rule = 'one_step' then (
      select jsonb_build_object('required', least(7, (x->>'s')::int + 1), 'reason', jsonb_build_object('e', x->>'e', 'd', x->>'d', 't', x->>'t'))
      from jsonb_array_elements(p_kyu.results) x
      where (x->>'p') ~ '^[123]$' and (x->>'s') ~ '^[0-9]$'
        and (p_event_date is null or x->>'d' is null or (x->>'d')::date < p_event_date)
      order by (x->>'s')::int desc, x->>'d' desc nulls last limit 1)
  end
$$;

-- รุ่นในงานที่ควรลง: รุ่นที่อ่อนที่สุดที่ยัง ≥ ระดับที่ต้องแข่ง · ไม่มีรุ่นสูงพอ = รุ่นสูงสุดของงาน
create or replace function gt_private.target_division_v1(p_tournament uuid, p_required int) returns jsonb
language sql stable set search_path = public, gt_private as $$
  select coalesce(
    (select jsonb_build_object('id', d.id, 'name', d.name, 'strength', gt_private.division_strength_v1(d.name), 'top', false)
       from gt_divisions d where d.tournament_id = p_tournament and gt_private.division_strength_v1(d.name) >= p_required
       order by gt_private.division_strength_v1(d.name), d.name limit 1),
    (select jsonb_build_object('id', d.id, 'name', d.name, 'strength', gt_private.division_strength_v1(d.name), 'top', true)
       from gt_divisions d where d.tournament_id = p_tournament and gt_private.division_strength_v1(d.name) is not null
       order by gt_private.division_strength_v1(d.name) desc, d.name limit 1))
$$;

revoke all on function gt_private.kyu_name_key_v1(text), gt_private.division_strength_v1(text), gt_private.strength_label_v1(smallint),
  gt_private.kyu_required_v1(gt_private.kyu_directory_v1, text, date), gt_private.target_division_v1(uuid, int) from public, anon, authenticated;

-- ---------------------------------------------------------------- sync (Vercel cron)
create table if not exists gt_private.kyu_directory_stage_v1 (
  batch text not null, kyu_no text not null, payload jsonb not null, primary key (batch, kyu_no)
);
revoke all on gt_private.kyu_directory_stage_v1 from public, anon, authenticated;

-- ส่งเป็นชุดละไม่กี่ร้อยคน (p.batch เดียวกัน) · ชุดสุดท้าย p.final = true → ตรวจว่ามีอย่างน้อย 500 คนแล้วค่อยแทนที่ทั้งหมด
create or replace function public.gt_sync_kyu_directory_v1(p_token text, p jsonb) returns jsonb
language plpgsql security definer set search_path = public, gt_private as $$
declare v_batch text := p->>'batch'; v_n int;
begin
  if not gt_private.sync_token_ok_v1(p_token) then raise exception 'not allowed'; end if;
  if coalesce(v_batch, '') = '' then raise exception 'batch required'; end if;
  delete from gt_private.kyu_directory_stage_v1 where batch <> v_batch and batch < to_char(now() - interval '1 day', 'YYYYMMDDHH24MISS');
  insert into gt_private.kyu_directory_stage_v1 (batch, kyu_no, payload)
  select v_batch, x->>'kyu_no', x from jsonb_array_elements(coalesce(p->'rows', '[]'::jsonb)) x
  where coalesce(x->>'kyu_no', '') <> '' and coalesce(x->>'full_name', '') <> ''
  on conflict (batch, kyu_no) do update set payload = excluded.payload;
  if not coalesce((p->>'final')::boolean, false) then
    return jsonb_build_object('ok', true, 'staged', (select count(*) from gt_private.kyu_directory_stage_v1 where batch = v_batch));
  end if;
  select count(*) into v_n from gt_private.kyu_directory_stage_v1 where batch = v_batch;
  if v_n < 500 then
    insert into gt_private.kyu_sync_log_v1 (ok, people, error) values (false, v_n, 'น้อยกว่า 500 คน ไม่อัปเดต');
    delete from gt_private.kyu_directory_stage_v1 where batch = v_batch;
    raise exception 'ทำเนียบคิวมีแค่ % คน — ไม่อัปเดต กันข้อมูลหาย', v_n;
  end if;
  delete from gt_private.kyu_directory_v1 where true; -- Supabase ห้าม DELETE ไม่มี WHERE
  insert into gt_private.kyu_directory_v1 (kyu_no, full_name, name_key, kyu_level, rec_level, rec_strength, updated_text, results)
  select s.kyu_no, x->>'full_name', gt_private.kyu_name_key_v1(x->>'full_name'), x->>'kyu_level', x->>'rec_level',
         nullif(x->>'rec_strength', '')::smallint, x->>'updated', coalesce(x->'results', '[]'::jsonb)
  from gt_private.kyu_directory_stage_v1 s cross join lateral (select s.payload x) z where s.batch = v_batch;
  delete from gt_private.kyu_directory_stage_v1 where batch = v_batch;
  insert into gt_private.kyu_sync_log_v1 (ok, people) values (true, v_n);
  return jsonb_build_object('ok', true, 'people', v_n);
end $$;

create or replace function public.gt_sync_kyu_fail_v1(p_token text, p_error text) returns void
language plpgsql security definer set search_path = public, gt_private as $$
begin
  if not gt_private.sync_token_ok_v1(p_token) then return; end if;
  insert into gt_private.kyu_sync_log_v1 (ok, error) values (false, left(p_error, 500));
end $$;

create or replace function public.gt_kyu_sync_status_v1() returns jsonb
language sql stable security definer set search_path = public, gt_private as $$
  select jsonb_build_object('last_ok', (select max(ran_at) from gt_private.kyu_sync_log_v1 where ok),
    'people', (select count(*) from gt_private.kyu_directory_v1))
$$;

-- ---------------------------------------------------------------- สาธารณะ: ผู้ปกครองค้นชื่อ
create or replace function public.gt_public_kyu_lookup_v1(p_query text) returns jsonb
language plpgsql stable security definer set search_path = public, gt_private as $$
declare k text := gt_private.kyu_name_key_v1(p_query); q text := upper(btrim(coalesce(p_query, '')));
begin
  if char_length(k) < 3 and q !~ '^K\d+$' then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(x) from (
    select jsonb_build_object('kyu_no', d.kyu_no, 'name', d.full_name, 'kyu_level', d.kyu_level, 'rec_level', d.rec_level,
      'rec_label', gt_private.strength_label_v1(d.rec_strength), 'updated', d.updated_text,
      'one_step', gt_private.kyu_required_v1(d, 'one_step', current_date + 1),
      'results', coalesce((select jsonb_agg(r order by r->>'d' desc nulls last) from (
          select r from jsonb_array_elements(d.results) r order by r->>'d' desc nulls last limit 8) z), '[]'::jsonb)) x
    from gt_private.kyu_directory_v1 d
    where d.kyu_no = q or (char_length(k) >= 3 and d.name_key like '%' || k || '%')
    order by (d.name_key = k) desc, d.full_name limit 20) q), '[]'::jsonb);
end $$;

-- คำแนะนำตอนสมัคร: ชื่อ (ตรงทั้งชื่อ) → ระดับที่ต้องแข่งตามกติกางาน + สถานะของแต่ละรุ่นในงาน
create or replace function public.gt_public_division_advice_v1(p_tournament uuid, p_name text) returns jsonb
language plpgsql stable security definer set search_path = public, gt_private as $$
declare t gt_tournaments; d gt_private.kyu_directory_v1; v_n int; v_req jsonb; v_target jsonb; v_r int;
begin
  select * into t from gt_tournaments where id = p_tournament and published;
  if t.id is null or t.division_check_rule = 'off' then return jsonb_build_object('rule', coalesce(t.division_check_rule, 'off')); end if;
  select count(*) into v_n from gt_private.kyu_directory_v1 where name_key = gt_private.kyu_name_key_v1(p_name);
  if v_n <> 1 then return jsonb_build_object('rule', t.division_check_rule, 'found', false, 'matches', v_n); end if;
  select * into d from gt_private.kyu_directory_v1 where name_key = gt_private.kyu_name_key_v1(p_name);
  v_req := gt_private.kyu_required_v1(d, t.division_check_rule, t.event_date);
  v_r := (v_req->>'required')::int;
  if v_r is not null then v_target := gt_private.target_division_v1(t.id, v_r); end if;
  return jsonb_build_object('rule', t.division_check_rule, 'found', true, 'kyu_no', d.kyu_no, 'name', d.full_name,
    'rec_level', d.rec_level, 'required', v_r, 'required_label', gt_private.strength_label_v1(v_r::smallint),
    'reason', v_req->'reason', 'target', v_target,
    'divisions', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'strength', gt_private.division_strength_v1(x.name),
        'below', v_r is not null and gt_private.division_strength_v1(x.name) is not null
                 and gt_private.division_strength_v1(x.name) < least(v_r, (v_target->>'strength')::int)))
      from gt_divisions x where x.tournament_id = t.id), '[]'::jsonb));
end $$;

-- ---------------------------------------------------------------- ผู้จัด: ตรวจรุ่นก่อนแข่ง (ใช้ได้ทั้งหน้าจับคู่)
create or replace function public.gt_staff_division_check_v1(p_tournament uuid) returns jsonb
language plpgsql stable security definer set search_path = public, gt_private as $$
declare t gt_tournaments;
begin
  perform gt_require_tournament_staff_v1(p_tournament);
  select * into t from gt_tournaments where id = p_tournament;
  return jsonb_build_object('rule', t.division_check_rule, 'event_date', t.event_date,
    'sync', public.gt_kyu_sync_status_v1(),
    'rows', coalesce((select jsonb_agg(row order by (row->>'status') = 'below' desc, row->>'division', row->>'name') from (
      select jsonb_build_object('registration_id', g.id, 'athlete_id', a.id, 'go_id', a.go_id, 'name', a.full_name,
        'division_id', g.division_id, 'division', dv.name, 'strength', gt_private.division_strength_v1(dv.name),
        'kyu_no', k.kyu_no, 'matches', m.n, 'required', (req->>'required')::int,
        'required_label', gt_private.strength_label_v1((req->>'required')::smallint), 'reason', req->'reason',
        'target', tgt,
        'status', case when t.division_check_rule = 'off' then 'off'
                       when m.n = 0 then 'not_found' when m.n > 1 then 'ambiguous'
                       when req is null or gt_private.division_strength_v1(dv.name) is null then 'ok'
                       when gt_private.division_strength_v1(dv.name) < least((req->>'required')::int, (tgt->>'strength')::int) then 'below'
                       else 'ok' end,
        'exempt', (select jsonb_build_object('reason', e.reason, 'at', e.decided_at) from gt_private.division_check_exempt_v1 e where e.registration_id = g.id)) row
      from gt_registrations g join gt_athletes a on a.id = g.athlete_id join gt_divisions dv on dv.id = g.division_id
      cross join lateral (select count(*)::int n from gt_private.kyu_directory_v1 z where z.name_key = gt_private.kyu_name_key_v1(a.full_name)) m
      left join lateral (select z.* from gt_private.kyu_directory_v1 z where m.n = 1 and z.name_key = gt_private.kyu_name_key_v1(a.full_name)) k on true
      left join lateral (select case when k.kyu_no is null then null else gt_private.kyu_required_v1(k, t.division_check_rule, t.event_date) end req) r on true
      left join lateral (select case when (r.req->>'required') is null then null else gt_private.target_division_v1(t.id, (r.req->>'required')::int) end tgt) tg on true
      where g.tournament_id = t.id and g.registration_status = 'confirmed') q), '[]'::jsonb));
end $$;

create or replace function public.gt_staff_division_exempt_v1(p_registration uuid, p_reason text, p_on boolean) returns jsonb
language plpgsql security definer set search_path = public, gt_private as $$
declare v_t uuid; v_actor uuid;
begin
  select tournament_id into v_t from gt_registrations where id = p_registration;
  if v_t is null then raise exception 'ไม่พบใบสมัคร'; end if;
  v_actor := gt_require_tournament_staff_v1(v_t);
  if coalesce(p_on, false) then
    if char_length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'กรุณาใส่เหตุผลอย่างน้อย 3 ตัวอักษร'; end if;
    insert into gt_private.division_check_exempt_v1 (registration_id, reason, decided_by) values (p_registration, btrim(p_reason), v_actor)
    on conflict (registration_id) do update set reason = excluded.reason, decided_by = excluded.decided_by, decided_at = now();
  else
    delete from gt_private.division_check_exempt_v1 where registration_id = p_registration;
  end if;
  insert into gt_match_audit_v1 (action, after, actor) values ('division_check_exempt', jsonb_build_object('registration', p_registration, 'on', p_on, 'reason', p_reason), v_actor);
  return jsonb_build_object('ok', true);
end $$;

-- ย้ายรุ่น: ใบเดิม = withdrawn · ใบใหม่ในรุ่นปลายทาง (สถานะจ่ายเงินตามเดิม) · ทำไม่ได้ถ้าลงผลจริงแล้ว
create or replace function public.gt_staff_division_move_v1(p_registration uuid, p_division uuid) returns jsonb
language plpgsql security definer set search_path = public, gt_private as $$
declare g gt_registrations; t gt_tournaments; v_actor uuid; v_new uuid;
begin
  select * into g from gt_registrations where id = p_registration for update;
  if g.id is null or g.registration_status <> 'confirmed' then raise exception 'ใบสมัครนี้ไม่ได้อยู่ในรายชื่อแข่งแล้ว'; end if;
  select * into t from gt_tournaments where id = g.tournament_id;
  v_actor := gt_require_tournament_staff_v1(t.id);
  if not exists (select 1 from gt_divisions where id = p_division and tournament_id = t.id) then raise exception 'รุ่นปลายทางไม่อยู่ในงานนี้'; end if;
  if p_division = g.division_id then return jsonb_build_object('ok', true, 'unchanged', true); end if;
  if not coalesce(t.pairing_preview, false) and exists (select 1 from gt_matches m where m.division_id = g.division_id
       and (m.black_athlete_id = g.athlete_id or m.white_athlete_id = g.athlete_id)) then
    raise exception 'นักกีฬาคนนี้ถูกจับคู่ในรุ่นเดิมแล้ว ย้ายรุ่นไม่ได้';
  end if;
  update gt_registrations set registration_status = 'withdrawn' where id = g.id;
  insert into gt_registrations (tournament_id, division_id, athlete_id, registration_status, payment_status, display_institution)
  values (t.id, p_division, g.athlete_id, 'confirmed', g.payment_status, g.display_institution)
  on conflict (tournament_id, division_id, athlete_id) do update set registration_status = 'confirmed'
  returning id into v_new;
  insert into gt_match_audit_v1 (action, after, actor) values ('division_check_move',
    jsonb_build_object('tournament', t.id, 'athlete', g.athlete_id, 'from', g.division_id, 'to', p_division, 'old_registration', g.id, 'new_registration', v_new), v_actor);
  return jsonb_build_object('ok', true, 'registration_id', v_new);
end $$;

create or replace function public.gt_staff_set_division_check_rule_v1(p_tournament uuid, p_rule text) returns jsonb
language plpgsql security definer set search_path = public, gt_private as $$
declare v_actor uuid;
begin
  perform gt_private.organizer_area_require_v1();
  v_actor := gt_require_tournament_staff_v1(p_tournament);
  if p_rule not in ('one_step', 'association', 'off') then raise exception 'INVALID_RULE'; end if;
  update gt_tournaments set division_check_rule = p_rule where id = p_tournament;
  insert into gt_match_audit_v1 (action, after, actor) values ('set_division_check_rule', jsonb_build_object('tournament', p_tournament, 'rule', p_rule), v_actor);
  return jsonb_build_object('ok', true, 'rule', p_rule);
end $$;

revoke all on function public.gt_sync_kyu_directory_v1(text, jsonb), public.gt_sync_kyu_fail_v1(text, text) from public;
grant execute on function public.gt_sync_kyu_directory_v1(text, jsonb), public.gt_sync_kyu_fail_v1(text, text) to anon, authenticated;
grant execute on function public.gt_kyu_sync_status_v1(), public.gt_public_kyu_lookup_v1(text), public.gt_public_division_advice_v1(uuid, text) to anon, authenticated;
revoke all on function public.gt_staff_division_check_v1(uuid), public.gt_staff_division_exempt_v1(uuid, text, boolean),
  public.gt_staff_division_move_v1(uuid, uuid), public.gt_staff_set_division_check_rule_v1(uuid, text) from public, anon;
grant execute on function public.gt_staff_division_check_v1(uuid), public.gt_staff_division_exempt_v1(uuid, text, boolean),
  public.gt_staff_division_move_v1(uuid, uuid), public.gt_staff_set_division_check_rule_v1(uuid, text) to authenticated;

-- งานของครูเล็ก: ZEER GO KYU WAR 2026 ใช้กติกาเลื่อนขึ้น 1 ขั้น
update gt_tournaments set division_check_rule = 'one_step' where id = 'ce1382d9-1e1f-4697-8fe4-6a1a347d91eb';
