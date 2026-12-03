-- ปุ่ม "ตรวจยืนยันและนำเข้า" (หน้าจับคู่): ไม่สร้างนักกีฬาซ้ำ
-- 4 ธ.ค. 2569 ปุ่มนี้สร้างชื่อซ้ำ 17 คน เพราะเทียบชื่อแบบตัวอักษรตรงทุกตัว (คำนำหน้า ด.ญ., ช่องว่างที่มองไม่เห็น, สถาบันสะกดต่าง)
-- ตอนนี้: ตัดคำนำหน้า/ช่องว่างที่มองไม่เห็นก่อนเทียบ · คนที่สมัครรุ่นนี้อยู่แล้ว = ผูกกับคนเดิมเสมอ (ไม่ดูสถาบัน)

create or replace function gt_private.entrant_name_key_v1(p text) returns text
language sql immutable set search_path = pg_catalog as $$
  select lower(regexp_replace(
    regexp_replace(regexp_replace(btrim(coalesce(p, '')), '[\u200b-\u200d\u2060\ufeff]', '', 'g'),
      '^(เด็กชาย|เด็กหญิง|ด\.\s*ช\.?|ด\.\s*ญ\.?|นางสาว|นาง|นาย)\s*', ''),
    '[[:space:]]+', '', 'g'))
$$;

create or replace function gt_private.entrant_clean_name_v1(p text) returns text
language sql immutable set search_path = pg_catalog as $$
  select regexp_replace(btrim(
    regexp_replace(regexp_replace(btrim(coalesce(p, '')), '[\u200b-\u200d\u2060\ufeff]', '', 'g'),
      '^(เด็กชาย|เด็กหญิง|ด\.\s*ช\.?|ด\.\s*ญ\.?|นางสาว|นาง|นาย)\s*', '')), '\s+', ' ', 'g')
$$;

create or replace function public.gt_staff_import_entrants_v1(p_tournament uuid, p_rows jsonb)
returns table(source_row integer, division_id uuid, athlete_id uuid, go_id text, outcome text)
language plpgsql security definer set search_path = public, gt_private as $$
#variable_conflict use_column
declare
  v_actor uuid := gt_require_tournament_staff_v1(p_tournament);
  r jsonb; e record; v_div uuid; v_name text; v_key text; v_school text; v_ath gt_athletes%rowtype; v_new boolean;
begin
  for r in select * from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) loop
    source_row := (r->>'source_row')::int; v_div := (r->>'division_id')::uuid; division_id := v_div;
    athlete_id := null; go_id := null;
    select pe.* into e from gt_public_entrants pe where pe.tournament_id = p_tournament and pe.source_row = (r->>'source_row')::int;
    if not found then outcome := 'entrant_not_found'; return next; continue; end if;
    if not exists (select 1 from gt_divisions d where d.id = v_div and d.tournament_id = p_tournament) then
      outcome := 'division_not_in_tournament'; return next; continue;
    end if;
    v_name := gt_private.entrant_clean_name_v1(e.full_name);
    v_key := gt_private.entrant_name_key_v1(e.full_name);
    v_school := nullif(btrim(coalesce(e.institution, '')), '');
    begin
      perform pg_advisory_xact_lock(hashtextextended(v_key, 417));
      -- 1) already entered in this division (any spelling of title/spaces, any institution) → same person
      select a.* into v_ath from gt_registrations g join gt_athletes a on a.id = g.athlete_id
       where g.tournament_id = p_tournament and g.division_id = v_div
         and gt_private.entrant_name_key_v1(a.full_name) = v_key
       order by a.created_at limit 1;
      -- 2) entered anywhere in this event → same person
      if not found then
        select a.* into v_ath from gt_registrations g join gt_athletes a on a.id = g.athlete_id
         where g.tournament_id = p_tournament and gt_private.entrant_name_key_v1(a.full_name) = v_key
         order by a.created_at limit 1;
      end if;
      -- 3) known athlete with the same name and a compatible institution
      if not found then
        select a.* into v_ath from gt_athletes a
         where gt_private.entrant_name_key_v1(a.full_name) = v_key
           and (a.school_name is null or v_school is null or lower(btrim(a.school_name)) = lower(v_school))
         order by a.created_at limit 1;
      end if;
      v_new := not found;
      -- 4) someone in this division shares the first name or the surname (typo like ปุญ/ปุณ, ทัน/ทัต) → ask, don't create
      if v_new and exists (select 1 from gt_registrations g join gt_athletes a on a.id = g.athlete_id
          where g.tournament_id = p_tournament and g.division_id = v_div and g.registration_status <> 'withdrawn'
            and (lower(split_part(gt_private.entrant_clean_name_v1(a.full_name), ' ', 1)) = lower(split_part(v_name, ' ', 1))
                 or (split_part(v_name, ' ', 2) <> '' and lower(split_part(gt_private.entrant_clean_name_v1(a.full_name), ' ', 2)) = lower(split_part(v_name, ' ', 2))))) then
        outcome := 'needs_review'; return next; continue;
      end if;
      if v_new then
        insert into gt_athletes (go_id, full_name, school_name)
        values (gt_private.next_go_id_v1(), v_name, v_school)
        returning * into v_ath;
      end if;
      insert into gt_registrations (tournament_id, division_id, athlete_id, registration_status, payment_status, display_institution)
      values (p_tournament, v_div, v_ath.id, 'confirmed',
              case when e.payment_status = 'ชำระเงินแล้ว' then 'verified' else 'pending' end, v_school)
      on conflict (tournament_id, division_id, athlete_id) do update
        set registration_status = case when gt_registrations.registration_status = 'withdrawn' then 'withdrawn' else 'confirmed' end,
            display_institution = coalesce(gt_registrations.display_institution, excluded.display_institution),
            payment_status = case when gt_registrations.payment_status in ('verified','waived') then gt_registrations.payment_status else excluded.payment_status end;
      athlete_id := v_ath.id; go_id := v_ath.go_id;
      outcome := case when v_new then 'created' else 'linked_existing' end;
    exception when others then
      outcome := case when sqlerrm like '%DUPLICATE_REVIEW_REQUIRED%' then 'needs_review' else 'error: ' || left(sqlerrm, 120) end;
    end;
    return next;
  end loop;
  insert into gt_match_audit_v1 (action, after, actor) values ('import_entrants', jsonb_build_object('tournament', p_tournament, 'rows', jsonb_array_length(coalesce(p_rows,'[]'::jsonb))), v_actor);
end $$;
