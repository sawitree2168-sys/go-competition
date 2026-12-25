-- ชื่อไทยเป็นชื่อหลัก · ชื่ออังกฤษสำหรับใบประกาศ · นักกีฬาต่างชาติ (ครูเล็ก 25 ธ.ค. 2569)
-- นักกีฬาไทย: gt_athletes.full_name = ชื่อไทย (ใช้จับคู่) · ต่างชาติเท่านั้นที่ใช้ชื่ออังกฤษเป็นชื่อหลัก

create table if not exists gt_private.athlete_names_en_v1 (
  athlete_id uuid primary key references public.gt_athletes(id) on delete cascade,
  foreign_player boolean not null default false,
  name_en text, both_certificates boolean not null default false,
  updated_at timestamptz not null default now(), updated_by uuid,
  check (not (both_certificates or foreign_player) or name_en is not null)
);
create table if not exists gt_private.athlete_names_en_log_v1 (
  id bigint generated always as identity primary key, athlete_id uuid not null, old_row jsonb, new_row jsonb not null, by_user uuid, at timestamptz not null default now()
);
alter table gt_private.athlete_names_en_v1 enable row level security;
alter table gt_private.athlete_names_en_log_v1 enable row level security;
revoke all on gt_private.athlete_names_en_v1, gt_private.athlete_names_en_log_v1 from public, anon, authenticated;

create or replace function public.gt_my_name_settings_v1() returns jsonb
language sql stable security definer set search_path to 'pg_catalog' as $$
  select public.gt_my_athlete_name_v1() || coalesce((select jsonb_build_object('foreign', coalesce(e.foreign_player, false), 'name_en', e.name_en, 'both', coalesce(e.both_certificates, false))
    from public.gt_athletes a left join gt_private.athlete_names_en_v1 e on e.athlete_id = a.id
    where auth.uid() is not null and a.claimed_by = auth.uid() order by a.created_at limit 1), '{}'::jsonb)
$$;

create or replace function public.gt_my_name_settings_save_v1(p_foreign boolean, p_name text, p_name_en text, p_both boolean) returns jsonb
language plpgsql security definer set search_path to 'pg_catalog' as $$
declare a public.gt_athletes; f boolean := coalesce(p_foreign, false); b boolean := coalesce(p_both, false) and not f; en text; v text; o jsonb; r gt_private.athlete_names_en_v1;
begin
  if auth.uid() is null then raise exception 'กรุณาเข้าสู่ระบบก่อน' using errcode = '42501'; end if;
  select * into a from public.gt_athletes where claimed_by = auth.uid() order by created_at limit 1 for update;
  if a.id is null then raise exception 'บัญชีนี้ยังไม่ได้เชื่อมกับโปรไฟล์นักกีฬา' using errcode = '42501'; end if;
  if nullif(btrim(coalesce(p_name_en, '')), '') is not null then
    en := gt_private.clean_person_name_v1(p_name_en);
    if en !~ '^[A-Za-z .''-]+$' then raise exception 'ช่องชื่ออังกฤษ ใช้ตัวอักษรภาษาอังกฤษเท่านั้น'; end if;
  end if;
  if (f or b) and en is null then raise exception 'กรุณาพิมพ์ชื่อ–นามสกุลภาษาอังกฤษ'; end if;
  v := case when f then en else gt_private.clean_person_name_v1(p_name) end;
  if not f and v ~ '[A-Za-z]' then raise exception 'กรุณาพิมพ์ชื่อ–นามสกุลภาษาไทย'; end if;
  -- an English name already on the profile is kept, so results written in English can still be found
  if en is null and a.full_name ~ '^[A-Za-z .''-]+$' and not f then en := a.full_name; end if;
  select to_jsonb(e) into o from gt_private.athlete_names_en_v1 e where e.athlete_id = a.id;
  en := coalesce(en, o->>'name_en');
  if en is distinct from (o->>'name_en') and (select count(*) from gt_private.athlete_names_en_log_v1 l where l.athlete_id = a.id
      and l.new_row->>'name_en' is distinct from l.old_row->>'name_en' and l.at > now() - interval '24 hours') >= 3 then
    raise exception 'แก้ชื่ออังกฤษได้ไม่เกิน 3 ครั้งใน 24 ชั่วโมง';
  end if;
  if v <> a.full_name then perform public.gt_my_athlete_rename_v1(v); end if;
  insert into gt_private.athlete_names_en_v1 as t (athlete_id, foreign_player, name_en, both_certificates, updated_by) values (a.id, f, en, b, auth.uid())
  on conflict (athlete_id) do update set foreign_player = excluded.foreign_player, name_en = excluded.name_en, both_certificates = excluded.both_certificates, updated_at = now(), updated_by = excluded.updated_by
  returning * into r;
  insert into gt_private.athlete_names_en_log_v1(athlete_id, old_row, new_row, by_user) values (a.id, o, to_jsonb(r), auth.uid());
  return jsonb_build_object('ok', true, 'name', v);
end $$;

revoke all on function public.gt_my_name_settings_v1(), public.gt_my_name_settings_save_v1(boolean, text, text, boolean) from public, anon;
grant execute on function public.gt_my_name_settings_v1(), public.gt_my_name_settings_save_v1(boolean, text, text, boolean) to authenticated;

-- ใบประกาศ: เพิ่มชื่ออังกฤษ (ชื่อไทยและผลที่ยืนยันแล้วไม่เปลี่ยน)
CREATE OR REPLACE FUNCTION public.gt_athlete_certificates_v1(p_athlete uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'gt_private'
AS $function$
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
      -- ภาษาอังกฤษเฉพาะคนที่ขอไว้ หรือนักกีฬาต่างชาติ
      'name_en', case when en.both_certificates or en.foreign_player then en.name_en end, 'foreign', coalesce(en.foreign_player, false),
      'pos', case when f.mine->>'kind' = 'placement' then (f.mine->>'pos')::int end,
      'medal', case when f.mine->>'kind' = 'medal' then f.mine->>'medal' end)
    order by r.event_date desc nulls last, r.title, r.dname), '[]'::jsonb)
  from regs r left join conf f on f.reg_id = r.reg_id left join gt_private.athlete_names_en_v1 en on en.athlete_id = p_athlete
$function$;

-- แม่แบบ: เพิ่มรูปภาษาอังกฤษ (ไม่บังคับ)
create or replace function public.gt_staff_set_certificate_template_v1(p_tournament uuid, p_template jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb; v_bg text; v_bg2 text; v_en text; v_en2 text;
  num constant text := '^-?[0-9]+(\.[0-9]+)?$';
  pic text := '^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/gt-site-assets/certificate-bg/' || p_tournament::text || '/[0-9a-f-]{36}\.(jpg|png|webp)$';
begin
  perform gt_private.organizer_area_require_v1();
  perform gt_require_tournament_staff_v1(p_tournament);
  v_bg := p_template->>'bg';
  v_bg2 := nullif(p_template->>'bg_participation', '');
  v_en := nullif(p_template->>'bg_en', ''); v_en2 := nullif(p_template->>'bg_participation_en', '');
  if p_template is null or jsonb_typeof(p_template) <> 'object' or coalesce(v_bg, '') = '' then
    update gt_tournaments set certificate_template = null where id = p_tournament;
    return jsonb_build_object('ok', true, 'template', null);
  end if;
  if v_bg !~ pic or (v_bg2 is not null and v_bg2 !~ pic) or v_en !~ pic or v_en2 !~ pic then return jsonb_build_object('ok', false, 'error', 'bad_image'); end if;
  v := jsonb_build_object(
    'bg', v_bg, 'bg_participation', v_bg2, 'bg_en', v_en, 'bg_participation_en', v_en2,
    'name_y', least(0.95, greatest(0.05, case when p_template->>'name_y' ~ num then (p_template->>'name_y')::numeric else 0.45 end)),
    'award_y', least(0.97, greatest(0.05, case when p_template->>'award_y' ~ num then (p_template->>'award_y')::numeric else 0.56 end)),
    'size', least(200, greatest(40, case when p_template->>'size' ~ num then (p_template->>'size')::numeric else 104 end)),
    'color', case when p_template->>'color' ~ '^#[0-9a-fA-F]{6}$' then p_template->>'color' else '#0b2a5b' end,
    'division', coalesce((p_template->>'division')::boolean, true),
    'number', coalesce((p_template->>'number')::boolean, false));
  update gt_tournaments set certificate_template = v where id = p_tournament;
  return jsonb_build_object('ok', true, 'template', v);
end $$;
