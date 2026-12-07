-- =====================================================================================================
-- GO ATHLETE PORTFOLIO V1 + Athlete Profile V1 support            (draft for owner review — NOT applied)
-- Owner request 7 Dec 2026. Additive only: new tables, new functions, one new private storage bucket.
-- No existing table, column, row or function is changed or dropped.
--
-- Who can do what
--   * Athlete owner  = the signed-in user in gt_athletes.claimed_by. Only they create / edit / export / link.
--   * Public         = anyone with a verify link can see a LIMITED verified summary until the link is revoked.
--   * Platform admin = may set award rules for imported events (gt_is_platform_admin_v1).
-- Tables have RLS ON and NO direct grants: every read/write goes through the SECURITY DEFINER functions below,
-- which check auth.uid() on the server. Bank accounts, ID cards, receipts, addresses and full birth dates are
-- never read by any portfolio function.
-- =====================================================================================================

-- ---------- 1. Portfolios (many per athlete, autosaved drafts) ----------
create table if not exists public.gt_portfolios (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.gt_athletes(id) on delete cascade,
  owner_uid uuid not null,                         -- auth user who created it (claimed_by at that time)
  title text not null default 'Athlete Portfolio' check (char_length(title) between 1 and 120),
  purpose text not null default 'sports_quota' check (purpose in
    ('sports_quota','admission','scholarship','tuition_discount','school_representative','personal')),
  edu_level text check (edu_level in ('kindergarten','primary','lower_secondary','upper_secondary',
    'vocational_cert','vocational_diploma','bachelor','master','doctorate','other')),
  target_grade text check (char_length(target_grade) <= 60),     -- e.g. ม.1, ปวช.1, ปี 1
  academic_year text check (char_length(academic_year) <= 20),   -- e.g. 2570
  school_name text check (char_length(school_name) <= 200),
  faculty text check (char_length(faculty) <= 200),              -- คณะ / สาขา / หลักสูตร
  program text check (char_length(program) <= 200),
  template text not null default 'official' check (template in ('official')),
  -- chosen items + owner-written text (marked self-declared in the PDF):
  -- {sections:{...on/off}, cover_photo:'profile'|'upload:<path>', events:[ids in order], certificates:[keys],
  --  photos:[{path,caption,consent}], about:{education,training,coach,goals,extra}, guardian_consent:bool}
  settings jsonb not null default '{}'::jsonb check (pg_column_size(settings) <= 200000),
  version int not null default 1,                  -- optimistic lock for autosave from phone + computer
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz                           -- soft delete (exports stay verifiable)
);
create index if not exists gt_portfolios_athlete_idx on public.gt_portfolios(athlete_id) where deleted_at is null;
alter table public.gt_portfolios enable row level security;
revoke all on public.gt_portfolios from anon, authenticated;

-- ---------- 2. Exports = frozen snapshots (new results never change an old PDF) ----------
create table if not exists public.gt_portfolio_exports (
  id uuid primary key default gen_random_uuid(),
  portfolio_id uuid not null references public.gt_portfolios(id) on delete cascade,
  athlete_id uuid not null references public.gt_athletes(id) on delete cascade,
  owner_uid uuid not null,
  snapshot jsonb not null check (pg_column_size(snapshot) <= 1500000),  -- {verified:{...server built}, self:{...settings}}
  fingerprint text not null,                       -- md5 of the verified part, printed in the PDF footer
  pdf_path text,                                   -- optional stored PDF in bucket gt-portfolios
  created_at timestamptz not null default now()
);
create index if not exists gt_portfolio_exports_pf_idx on public.gt_portfolio_exports(portfolio_id, created_at desc);
alter table public.gt_portfolio_exports enable row level security;
revoke all on public.gt_portfolio_exports from anon, authenticated;

-- ---------- 3. Revocable verify links (QR on the last page) ----------
create table if not exists public.gt_portfolio_links (
  token text primary key check (token ~ '^[A-Za-z0-9_-]{22,40}$'),
  export_id uuid not null references public.gt_portfolio_exports(id) on delete cascade,
  owner_uid uuid not null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  views int not null default 0
);
create index if not exists gt_portfolio_links_export_idx on public.gt_portfolio_links(export_id);
alter table public.gt_portfolio_links enable row level security;
revoke all on public.gt_portfolio_links from anon, authenticated;

-- ---------- 4. Award rules for imported events (award count follows each event's rule) ----------
create table if not exists public.gt_event_award_rules (
  event_id text primary key,                       -- gt_history_events.id (site events use their certificates)
  award_places int not null check (award_places between 1 and 64),
  note text check (char_length(note) <= 300),
  set_by uuid, set_at timestamptz not null default now()
);
alter table public.gt_event_award_rules enable row level security;
revoke all on public.gt_event_award_rules from anon, authenticated;

-- ---------- 5. Private storage for portfolio photos / stored PDFs: portfolios/<uid>/... ----------
insert into storage.buckets (id, name, public) values ('gt-portfolios', 'gt-portfolios', false) on conflict (id) do nothing;
drop policy if exists "gt portfolios owner read" on storage.objects;
create policy "gt portfolios owner read" on storage.objects for select to authenticated
  using (bucket_id = 'gt-portfolios' and (storage.foldername(name))[1] = 'portfolios' and (storage.foldername(name))[2] = auth.uid()::text);
drop policy if exists "gt portfolios owner write" on storage.objects;
create policy "gt portfolios owner write" on storage.objects for insert to authenticated
  with check (bucket_id = 'gt-portfolios' and (storage.foldername(name))[1] = 'portfolios' and (storage.foldername(name))[2] = auth.uid()::text);
drop policy if exists "gt portfolios owner delete" on storage.objects;
create policy "gt portfolios owner delete" on storage.objects for delete to authenticated
  using (bucket_id = 'gt-portfolios' and (storage.foldername(name))[1] = 'portfolios' and (storage.foldername(name))[2] = auth.uid()::text);

-- ---------- helpers ----------
create or replace function gt_private.my_athlete_v1() returns public.gt_athletes
language sql stable security definer set search_path = public, gt_private as $$
  select a.* from public.gt_athletes a where a.claimed_by = auth.uid() and auth.uid() is not null limit 1
$$;

/** Verified data built on the server only (the browser cannot add results or awards). */
create or replace function gt_private.portfolio_verified_v1(p_athlete uuid) returns jsonb
language plpgsql stable security definer set search_path = public, gt_private as $$
declare a public.gt_athletes; v_hist jsonb;
begin
  select * into a from public.gt_athletes where id = p_athlete;
  if a.id is null then return null; end if;
  v_hist := case when a.go_id ~ '^GO[0-9-]{6,24}$' then public.gt_history_profile_v1(a.go_id, null) end;   -- every year
  return jsonb_build_object(
    'athlete', jsonb_build_object('id', a.id, 'go_id', a.go_id, 'name', a.full_name, 'photo', a.avatar_url,
       'level', v_hist->'level_history'->'current'),
    'stats', v_hist->'stats',
    'placings', coalesce(v_hist->'placings', '[]'::jsonb),
    'events', coalesce((select jsonb_agg(distinct jsonb_build_object('event_id', g->>'event_id', 'title', g->>'title',
        'date', g->>'event_date', 'division', g->>'division')) from jsonb_array_elements(v_hist->'games') g), '[]'::jsonb),
    'certificates', coalesce((select jsonb_agg(to_jsonb(c)) from public.gt_athlete_certificates_v1(a.id) c), '[]'::jsonb),
    'award_rules', coalesce((select jsonb_object_agg(r.event_id, r.award_places) from public.gt_event_award_rules r
        where r.event_id in (select g->>'event_id' from jsonb_array_elements(v_hist->'games') g)), '{}'::jsonb),
    'built_at', now());
end $$;

-- ---------- owner RPCs ----------
create or replace function public.gt_my_portfolios_v1() returns jsonb
language plpgsql stable security definer set search_path = public, gt_private as $$
declare a public.gt_athletes := gt_private.my_athlete_v1();
begin
  if a.id is null then return jsonb_build_object('ok', false, 'error', 'NO_ATHLETE'); end if;
  return jsonb_build_object('ok', true, 'athlete_id', a.id, 'portfolios', coalesce((select jsonb_agg(jsonb_build_object(
      'id', p.id, 'title', p.title, 'purpose', p.purpose, 'edu_level', p.edu_level, 'target_grade', p.target_grade,
      'academic_year', p.academic_year, 'school_name', p.school_name, 'updated_at', p.updated_at, 'version', p.version,
      'exports', (select count(*) from public.gt_portfolio_exports e where e.portfolio_id = p.id)) order by p.updated_at desc)
    from public.gt_portfolios p where p.athlete_id = a.id and p.deleted_at is null), '[]'::jsonb));
end $$;

create or replace function public.gt_my_portfolio_get_v1(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public, gt_private as $$
declare a public.gt_athletes := gt_private.my_athlete_v1(); p public.gt_portfolios;
begin
  select * into p from public.gt_portfolios where id = p_id and athlete_id = a.id and deleted_at is null;
  if p.id is null then return jsonb_build_object('ok', false, 'error', 'NOT_FOUND'); end if;
  return jsonb_build_object('ok', true, 'portfolio', to_jsonb(p) - 'owner_uid', 'verified', gt_private.portfolio_verified_v1(a.id));
end $$;

/** Create (p_id null) or autosave. p_version must equal the stored version, otherwise CONFLICT (edited elsewhere). */
create or replace function public.gt_my_portfolio_save_v1(p_id uuid, p_data jsonb, p_version int) returns jsonb
language plpgsql security definer set search_path = public, gt_private as $$
declare a public.gt_athletes := gt_private.my_athlete_v1(); p public.gt_portfolios; v_n int;
begin
  if a.id is null then return jsonb_build_object('ok', false, 'error', 'NO_ATHLETE'); end if;
  if p_id is null then
    select count(*) into v_n from public.gt_portfolios where athlete_id = a.id and deleted_at is null;
    if v_n >= 20 then return jsonb_build_object('ok', false, 'error', 'LIMIT'); end if;
    insert into public.gt_portfolios (athlete_id, owner_uid, title, purpose, edu_level, target_grade, academic_year, school_name, faculty, program, settings)
    values (a.id, auth.uid(), coalesce(nullif(p_data->>'title',''), 'Athlete Portfolio'), coalesce(p_data->>'purpose','sports_quota'),
      p_data->>'edu_level', p_data->>'target_grade', p_data->>'academic_year', p_data->>'school_name', p_data->>'faculty', p_data->>'program',
      coalesce(p_data->'settings', '{}'::jsonb))
    returning * into p;
    return jsonb_build_object('ok', true, 'id', p.id, 'version', p.version);
  end if;
  update public.gt_portfolios set
    title = coalesce(nullif(p_data->>'title',''), title), purpose = coalesce(p_data->>'purpose', purpose),
    edu_level = p_data->>'edu_level', target_grade = p_data->>'target_grade', academic_year = p_data->>'academic_year',
    school_name = p_data->>'school_name', faculty = p_data->>'faculty', program = p_data->>'program',
    settings = coalesce(p_data->'settings', settings), version = version + 1, updated_at = now()
  where id = p_id and athlete_id = a.id and deleted_at is null and version = p_version
  returning * into p;
  if p.id is null then
    if exists (select 1 from public.gt_portfolios where id = p_id and athlete_id = a.id and deleted_at is null)
      then return jsonb_build_object('ok', false, 'error', 'CONFLICT'); end if;
    return jsonb_build_object('ok', false, 'error', 'NOT_FOUND');
  end if;
  return jsonb_build_object('ok', true, 'id', p.id, 'version', p.version);
end $$;

create or replace function public.gt_my_portfolio_delete_v1(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, gt_private as $$
declare a public.gt_athletes := gt_private.my_athlete_v1();
begin
  update public.gt_portfolios set deleted_at = now() where id = p_id and athlete_id = a.id and deleted_at is null;
  return jsonb_build_object('ok', found);
end $$;

/** Freeze an export: verified part is rebuilt on the server, self-declared part is the saved settings. */
create or replace function public.gt_my_portfolio_export_v1(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, gt_private as $$
declare a public.gt_athletes := gt_private.my_athlete_v1(); p public.gt_portfolios; v jsonb; e public.gt_portfolio_exports; v_n int;
begin
  select * into p from public.gt_portfolios where id = p_id and athlete_id = a.id and deleted_at is null;
  if p.id is null then return jsonb_build_object('ok', false, 'error', 'NOT_FOUND'); end if;
  select count(*) into v_n from public.gt_portfolio_exports where portfolio_id = p.id;
  if v_n >= 50 then return jsonb_build_object('ok', false, 'error', 'LIMIT'); end if;
  v := gt_private.portfolio_verified_v1(a.id);
  insert into public.gt_portfolio_exports (portfolio_id, athlete_id, owner_uid, snapshot, fingerprint)
  values (p.id, a.id, auth.uid(), jsonb_build_object('verified', v, 'self', to_jsonb(p) - 'owner_uid'), md5(v::text))
  returning * into e;
  return jsonb_build_object('ok', true, 'export_id', e.id, 'fingerprint', e.fingerprint, 'created_at', e.created_at, 'snapshot', e.snapshot);
end $$;

create or replace function public.gt_my_portfolio_exports_v1(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public, gt_private as $$
declare a public.gt_athletes := gt_private.my_athlete_v1();
begin
  return jsonb_build_object('ok', a.id is not null, 'exports', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'created_at', e.created_at,
      'fingerprint', e.fingerprint, 'links', (select coalesce(jsonb_agg(jsonb_build_object('token', l.token, 'revoked_at', l.revoked_at, 'views', l.views)), '[]'::jsonb)
        from public.gt_portfolio_links l where l.export_id = e.id)) order by e.created_at desc)
    from public.gt_portfolio_exports e where e.portfolio_id = p_id and e.athlete_id = a.id), '[]'::jsonb));
end $$;

/** Create (p_on true) or revoke (false) the verify link of an export. */
create or replace function public.gt_my_portfolio_link_v1(p_export uuid, p_on boolean) returns jsonb
language plpgsql security definer set search_path = public, gt_private as $$
declare a public.gt_athletes := gt_private.my_athlete_v1(); v_token text;
begin
  if not exists (select 1 from public.gt_portfolio_exports where id = p_export and athlete_id = a.id) then
    return jsonb_build_object('ok', false, 'error', 'NOT_FOUND'); end if;
  if not p_on then
    update public.gt_portfolio_links set revoked_at = now() where export_id = p_export and revoked_at is null;
    return jsonb_build_object('ok', true);
  end if;
  v_token := translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/=', '-_');
  insert into public.gt_portfolio_links (token, export_id, owner_uid) values (v_token, p_export, auth.uid());
  return jsonb_build_object('ok', true, 'token', v_token);
end $$;

-- ---------- public RPCs ----------
/** QR page: limited verified summary only (no self-declared text, no photos, no contact data). */
create or replace function public.gt_portfolio_verify_v1(p_token text) returns jsonb
language plpgsql security definer set search_path = public, gt_private as $$
declare l public.gt_portfolio_links; e public.gt_portfolio_exports;
begin
  if p_token !~ '^[A-Za-z0-9_-]{22,40}$' then return null; end if;
  select * into l from public.gt_portfolio_links where token = p_token;
  if l.token is null or l.revoked_at is not null then return jsonb_build_object('ok', false, 'error', 'REVOKED'); end if;
  select * into e from public.gt_portfolio_exports where id = l.export_id;
  update public.gt_portfolio_links set views = views + 1 where token = p_token;
  return jsonb_build_object('ok', true, 'created_at', e.created_at, 'fingerprint', e.fingerprint,
    'athlete', (e.snapshot->'verified'->'athlete') - 'photo', 'stats', e.snapshot->'verified'->'stats',
    'placings', e.snapshot->'verified'->'placings',
    'certificates', coalesce((select jsonb_agg(jsonb_build_object('title', c->>'title', 'date', c->>'event_date', 'division', c->>'division',
        'kind', c->>'kind', 'pos', c->'pos', 'medal', c->>'medal', 'number', c->>'number'))
      from jsonb_array_elements(e.snapshot->'verified'->'certificates') c), '[]'::jsonb),
    'note', 'ข้อมูลจากผลการแข่งขันที่บันทึกในระบบ GO TOURNAMENT ณ วันที่สร้างเอกสาร ไม่ใช่การรับรองจากสถานศึกษา');
end $$;

/** Institutions of an athlete from the institution system (verified memberships of active academies). */
create or replace function public.gt_public_athlete_academies_v1(p_athlete uuid) returns jsonb
language sql stable security definer set search_path = public, gt_private as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', ac.id, 'name', ac.name) order by ac.name), '[]'::jsonb)
  from public.gt_academy_memberships m join public.gt_academies ac on ac.id = m.academy_id
  where m.athlete_id = p_athlete and m.membership_status = 'verified' and ac.status = 'active' and ac.workspace_type = 'academy'
$$;

create or replace function public.gt_public_award_rules_v1(p_events text[]) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('event_id', event_id, 'award_places', award_places)), '[]'::jsonb)
  from public.gt_event_award_rules where event_id = any(p_events[1:500])
$$;

create or replace function public.gt_staff_set_award_rule_v1(p_event text, p_places int, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.gt_is_platform_admin_v1() then return jsonb_build_object('ok', false, 'error', 'FORBIDDEN'); end if;
  if p_places is null then delete from public.gt_event_award_rules where event_id = p_event; return jsonb_build_object('ok', true); end if;
  insert into public.gt_event_award_rules (event_id, award_places, note, set_by) values (p_event, p_places, p_note, auth.uid())
  on conflict (event_id) do update set award_places = excluded.award_places, note = excluded.note, set_by = auth.uid(), set_at = now();
  return jsonb_build_object('ok', true);
end $$;

-- ---------- grants ----------
revoke all on function gt_private.my_athlete_v1() from public;
revoke all on function gt_private.portfolio_verified_v1(uuid) from public;
do $$ declare f text; begin
  foreach f in array array['gt_my_portfolios_v1()','gt_my_portfolio_get_v1(uuid)','gt_my_portfolio_save_v1(uuid, jsonb, int)',
    'gt_my_portfolio_delete_v1(uuid)','gt_my_portfolio_export_v1(uuid)','gt_my_portfolio_exports_v1(uuid)',
    'gt_my_portfolio_link_v1(uuid, boolean)','gt_staff_set_award_rule_v1(text, int, text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array['gt_portfolio_verify_v1(text)','gt_public_athlete_academies_v1(uuid)','gt_public_award_rules_v1(text[])'] loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
end $$;
