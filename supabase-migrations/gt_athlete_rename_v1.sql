-- นักกีฬาแก้ชื่อ–นามสกุลของตัวเองที่หน้า "บัญชีของฉัน" (ต้องเข้าสู่ระบบ)
-- • ใช้กับโปรไฟล์ที่ผูกกับบัญชีนี้ (gt_athletes.claimed_by = ผู้ใช้)
-- • เก็บชื่อเดิมทุกครั้ง (gt_private.athlete_name_history_v1) · แอดมิน/ผู้จัดย้อนกลับได้
-- • ใบประกาศ: ตอนผู้จัด "ยืนยันผล" ระบบเก็บชื่อ ณ ตอนนั้นไว้ด้วย → ใบประกาศงานนั้นใช้ชื่อที่ยืนยัน
--   แก้ชื่อหลังยืนยันแล้ว ใบประกาศงานนั้นไม่เปลี่ยน (ผู้จัดกดยกเลิกยืนยัน + ยืนยันใหม่ ถ้าต้องการใช้ชื่อใหม่)

create table if not exists gt_private.athlete_name_history_v1 (
  id bigserial primary key,
  athlete_id uuid not null references public.gt_athletes(id) on delete cascade,
  old_name text not null,
  new_name text not null,
  source text not null check (source in ('self', 'revert')),
  changed_by uuid,
  changed_at timestamptz not null default now(),
  reverted_at timestamptz,
  reverted_by uuid
);
create index if not exists athlete_name_history_v1_athlete on gt_private.athlete_name_history_v1 (athlete_id, changed_at desc);
revoke all on gt_private.athlete_name_history_v1 from public, anon, authenticated;

-- ตรวจรูปแบบชื่อ: คืนชื่อที่จัดเว้นวรรคแล้ว หรือ raise ข้อความภาษาไทย
create or replace function gt_private.clean_person_name_v1(p_name text) returns text
language plpgsql immutable set search_path = public as $$
declare v text := regexp_replace(btrim(coalesce(p_name, '')), '[\s​]+', ' ', 'g');
begin
  if v ~ '^(ด\.ช\.|ด\.ญ\.|เด็กชาย|เด็กหญิง|นาย|นางสาว|นาง|น\.ส\.)\s*' then
    raise exception 'ไม่ต้องใส่คำนำหน้า (ด.ช. ด.ญ. นาย นางสาว) ใส่เฉพาะชื่อและนามสกุล';
  end if;
  if char_length(v) < 4 or char_length(v) > 100 then raise exception 'ชื่อ–นามสกุลต้องยาว 4–100 ตัวอักษร'; end if;
  if position(' ' in v) = 0 then raise exception 'กรุณาพิมพ์ชื่อและนามสกุล โดยเว้นวรรคระหว่างกัน'; end if;
  if v ~ '[0-9๐-๙]' then raise exception 'ชื่อ–นามสกุลต้องไม่มีตัวเลข'; end if;
  if v !~ '^[ก-๏a-zA-Z .''-]+$' then raise exception 'ชื่อ–นามสกุลใช้ได้เฉพาะตัวอักษรไทยหรืออังกฤษ'; end if;
  return v;
end $$;

-- ข้อมูลสำหรับหน้า "บัญชีของฉัน"
create or replace function public.gt_my_athlete_name_v1() returns jsonb
language sql stable security definer set search_path = public, gt_private as $$
  select case when a.id is null then jsonb_build_object('ok', false) else jsonb_build_object('ok', true,
    'athlete_id', a.id, 'name', a.full_name, 'go_id', a.go_id,
    'history', coalesce((select jsonb_agg(jsonb_build_object('old', h.old_name, 'new', h.new_name, 'at', h.changed_at, 'source', h.source,
                         'reverted', h.reverted_at is not null) order by h.changed_at desc)
                         from (select * from gt_private.athlete_name_history_v1 where athlete_id = a.id order by changed_at desc limit 5) h), '[]'::jsonb),
    'frozen', coalesce((select jsonb_agg(distinct jsonb_build_object('title', t.title, 'division', d.name,
                         'name', coalesce((select e->>'name' from jsonb_array_elements(c.snapshot) e where e->>'a' = a.id::text limit 1), a.full_name)))
                         from gt_registrations r join gt_divisions d on d.id = r.division_id join gt_tournaments t on t.id = r.tournament_id
                         join gt_private.cert_confirm_v2 c on c.division_id = r.division_id and c.pool = coalesce(r.pool_label, '')
                         where r.athlete_id = a.id and r.registration_status in ('confirmed', 'withdrawn') and not coalesce(t.pairing_preview, false)), '[]'::jsonb),
    'changes_24h', (select count(*) from gt_private.athlete_name_history_v1 h where h.athlete_id = a.id and h.source = 'self' and h.changed_at > now() - interval '24 hours'))
  end
  from (select 1) x left join lateral (select * from gt_athletes where claimed_by = auth.uid() order by created_at limit 1) a on true
$$;

create or replace function public.gt_my_athlete_rename_v1(p_name text) returns jsonb
language plpgsql security definer set search_path = public, gt_private as $$
declare a gt_athletes; v_new text;
begin
  if auth.uid() is null then raise exception 'กรุณาเข้าสู่ระบบก่อน' using errcode = '42501'; end if;
  select * into a from gt_athletes where claimed_by = auth.uid() order by created_at limit 1 for update;
  if a.id is null then raise exception 'บัญชีนี้ยังไม่ได้เชื่อมกับโปรไฟล์นักกีฬา' using errcode = '42501'; end if;
  v_new := gt_private.clean_person_name_v1(p_name);
  if v_new = a.full_name then return jsonb_build_object('ok', true, 'name', v_new, 'unchanged', true); end if;
  if (select count(*) from gt_private.athlete_name_history_v1 h where h.athlete_id = a.id and h.source = 'self'
      and h.changed_at > now() - interval '24 hours') >= 3 then
    raise exception 'แก้ชื่อได้ไม่เกิน 3 ครั้งใน 24 ชั่วโมง ถ้ายังผิดอยู่ ติดต่อผู้จัดการแข่งขัน';
  end if;
  insert into gt_private.athlete_name_history_v1 (athlete_id, old_name, new_name, source, changed_by)
  values (a.id, a.full_name, v_new, 'self', auth.uid());
  update gt_athletes set full_name = v_new where id = a.id;
  update gt_private.easy_accounts_v1 set display_name = v_new where user_id = auth.uid() and kind = 'athlete' and display_name = a.full_name;
  return jsonb_build_object('ok', true, 'name', v_new);
end $$;

-- แอดมิน: รายการแก้ชื่อล่าสุด (เจ้าของระบบเห็นทั้งหมด · ผู้จัดเห็นเฉพาะนักกีฬาที่ลงงานของตัวเอง)
create or replace function gt_private.can_manage_athlete_name_v1(p_athlete uuid) returns boolean
language sql stable security definer set search_path = public, gt_private as $$
  select auth.uid() is not null and (gt_is_platform_admin_v1() or exists (
    select 1 from gt_registrations r join gt_tournaments t on t.id = r.tournament_id
    join gt_organizer_members m on m.organizer_id = t.organizer_id and m.user_id = auth.uid() and m.active
    where r.athlete_id = p_athlete))
$$;
revoke all on function gt_private.can_manage_athlete_name_v1(uuid), gt_private.clean_person_name_v1(text) from public, anon, authenticated;

create or replace function public.gt_admin_athlete_name_changes_v1(p_query text default null) returns jsonb
language plpgsql stable security definer set search_path = public, gt_private as $$
begin
  perform gt_private.organizer_area_require_v1();
  if auth.uid() is null then raise exception 'NOT_ALLOWED' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(x order by x->>'at' desc) from (
    select jsonb_build_object('id', h.id, 'athlete_id', h.athlete_id, 'go_id', a.go_id, 'current', a.full_name,
      'old', h.old_name, 'new', h.new_name, 'at', h.changed_at, 'source', h.source,
      'reverted', h.reverted_at is not null, 'latest', h.id = (select max(id) from gt_private.athlete_name_history_v1 z where z.athlete_id = h.athlete_id)) x
    from gt_private.athlete_name_history_v1 h join gt_athletes a on a.id = h.athlete_id
    where gt_private.can_manage_athlete_name_v1(h.athlete_id)
      and (coalesce(btrim(p_query), '') = '' or a.full_name ilike '%' || btrim(p_query) || '%' or h.old_name ilike '%' || btrim(p_query) || '%' or a.go_id ilike '%' || btrim(p_query) || '%')
    order by h.changed_at desc limit 100) q), '[]'::jsonb);
end $$;

-- ย้อนกลับ: ใช้ชื่อเดิมของรายการนั้น (เฉพาะรายการล่าสุดของคนนั้น และยังไม่ถูกย้อน)
create or replace function public.gt_admin_athlete_name_revert_v1(p_id bigint) returns jsonb
language plpgsql security definer set search_path = public, gt_private as $$
declare h gt_private.athlete_name_history_v1; a gt_athletes;
begin
  perform gt_private.organizer_area_require_v1();
  select * into h from gt_private.athlete_name_history_v1 where id = p_id for update;
  if h.id is null then raise exception 'ไม่พบรายการ'; end if;
  if not gt_private.can_manage_athlete_name_v1(h.athlete_id) then raise exception 'NOT_ALLOWED' using errcode = '42501'; end if;
  if h.reverted_at is not null then raise exception 'รายการนี้ย้อนกลับไปแล้ว'; end if;
  if h.id <> (select max(id) from gt_private.athlete_name_history_v1 where athlete_id = h.athlete_id) then
    raise exception 'ย้อนได้เฉพาะการแก้ครั้งล่าสุดของนักกีฬาคนนี้';
  end if;
  select * into a from gt_athletes where id = h.athlete_id for update;
  update gt_private.athlete_name_history_v1 set reverted_at = now(), reverted_by = auth.uid() where id = h.id;
  insert into gt_private.athlete_name_history_v1 (athlete_id, old_name, new_name, source, changed_by, reverted_at, reverted_by)
  values (a.id, a.full_name, h.old_name, 'revert', auth.uid(), now(), auth.uid());
  update gt_athletes set full_name = h.old_name where id = a.id;
  if a.claimed_by is not null then
    update gt_private.easy_accounts_v1 set display_name = h.old_name where user_id = a.claimed_by and kind = 'athlete' and display_name = a.full_name;
  end if;
  return jsonb_build_object('ok', true, 'name', h.old_name);
end $$;

revoke all on function public.gt_my_athlete_name_v1(), public.gt_my_athlete_rename_v1(text),
  public.gt_admin_athlete_name_changes_v1(text), public.gt_admin_athlete_name_revert_v1(bigint) from public, anon;
grant execute on function public.gt_my_athlete_name_v1(), public.gt_my_athlete_rename_v1(text),
  public.gt_admin_athlete_name_changes_v1(text), public.gt_admin_athlete_name_revert_v1(bigint) to authenticated;

-- ยืนยันผลใบประกาศ: เก็บชื่อ ณ ตอนยืนยันไว้ในผลสรุป (ชื่อบนใบประกาศงานนั้นล็อก)
create or replace function public.gt_staff_certificate_confirm_v2(p_tournament uuid, p_division uuid, p_pool text, p_confirm boolean, p_fingerprint text default null)
returns jsonb language plpgsql security definer set search_path = public, gt_private as $function$
declare v_pool text := coalesce(p_pool, ''); v_fp text; v_state jsonb;
begin perform gt_private.organizer_area_require_v1();
  perform gt_require_tournament_staff_v1(p_tournament);
  if not exists (select 1 from gt_divisions d where d.id = p_division and d.tournament_id = p_tournament) then
    return jsonb_build_object('ok', false, 'error', 'NOT_FOUND'); end if;
  if not coalesce(p_confirm, false) then
    delete from gt_private.cert_confirm_v2 where division_id = p_division and pool = v_pool;
    return jsonb_build_object('ok', true, 'confirmed', false);
  end if;
  v_state := gt_private.cert_group_state_v2(p_division, v_pool);
  if not (v_state->>'complete')::boolean then return jsonb_build_object('ok', false, 'error', 'INCOMPLETE', 'state', v_state); end if;
  v_fp := gt_private.cert_fingerprint_v2(p_division, v_pool);
  if p_fingerprint is distinct from v_fp then return jsonb_build_object('ok', false, 'error', 'CHANGED'); end if;
  insert into gt_private.cert_confirm_v2 (division_id, pool, tournament_id, fingerprint, snapshot, confirmed_by, confirmed_at)
  select p_division, v_pool, p_tournament, v_fp,
    coalesce(jsonb_agg(jsonb_build_object('a', r.athlete_id, 'pos', r.pos, 'wins', r.wins, 'byes', r.byes,
      'name', (select a.full_name from gt_athletes a where a.id = r.athlete_id)) || r.award), '[]'::jsonb), auth.uid(), now()
  from gt_private.cert_rows_v2(p_division) r where r.pool = v_pool
  on conflict (division_id, pool) do update set fingerprint = excluded.fingerprint, snapshot = excluded.snapshot,
    confirmed_by = excluded.confirmed_by, confirmed_at = excluded.confirmed_at;
  return jsonb_build_object('ok', true, 'confirmed', true);
end $function$;

-- ใบประกาศของนักกีฬา: ส่งชื่อที่ยืนยันไว้ (ถ้ามี)
create or replace function public.gt_athlete_certificates_v1(p_athlete uuid) returns jsonb
language sql stable security definer set search_path = public, gt_private as $function$
  with regs as (
    select r.id reg_id, r.division_id, coalesce(r.pool_label, '') pool, t.id tid, t.title, t.event_date, t.venue, t.certificates_open,
           t.certificate_signers, t.certificate_template, o.name organizer, d.name dname
    from gt_registrations r join gt_tournaments t on t.id = r.tournament_id join gt_divisions d on d.id = r.division_id
    left join gt_organizers o on o.id = t.organizer_id
    where r.athlete_id = p_athlete and (t.published and not t.pairing_preview) and r.registration_status in ('confirmed', 'withdrawn')
  ),
  conf as (
    select r.reg_id, (select e from jsonb_array_elements(c.snapshot) e where e->>'a' = p_athlete::text limit 1) as mine
    from regs r join gt_private.cert_confirm_v2 c on c.division_id = r.division_id and c.pool = r.pool
    where r.certificates_open and c.fingerprint = gt_private.cert_fingerprint_v2(r.division_id, r.pool)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'tournament_id', r.tid, 'title', r.title, 'event_date', r.event_date, 'venue', r.venue, 'organizer', r.organizer,
      'division_id', r.division_id, 'division', r.dname, 'pool', nullif(r.pool, ''), 'open', r.certificates_open,
      'pending', r.certificates_open and f.mine is null,
      'signers', case when r.certificates_open then r.certificate_signers else '[]'::jsonb end,
      'template', case when r.certificates_open then r.certificate_template end,
      'number', case when f.mine is not null then 'GT-' || upper(left(replace(r.reg_id::text, '-', ''), 8)) end,
      'kind', f.mine->>'kind',
      'name', f.mine->>'name',
      'pos', case when f.mine->>'kind' = 'placement' then (f.mine->>'pos')::int end,
      'medal', case when f.mine->>'kind' = 'medal' then f.mine->>'medal' end)
    order by r.event_date desc nulls last, r.title, r.dname), '[]'::jsonb)
  from regs r left join conf f on f.reg_id = r.reg_id
$function$;
