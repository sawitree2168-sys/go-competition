-- รุ่นคิวสมัครได้รุ่นเดียว + กติกา/โคมิของงาน (1 Jan 2027, ครูเล็ก). Run on production 1 Jan 2027.
-- In her events one person may enter both friendship divisions, but someone in a kyu division is in that division only.
-- Brothers, sisters and twins are different people (different names), so they are never affected.
alter table public.gt_tournaments add column if not exists kyu_single_entry boolean not null default false, add column if not exists rule_text text;
comment on column public.gt_tournaments.kyu_single_entry is 'true = ลงรุ่นคิวแล้ว ลงรุ่นอื่นในงานเดียวกันไม่ได้ (เฟรนชิพ 2 รุ่นได้)';
comment on column public.gt_tournaments.rule_text is 'กติกา โคมิ เวลาแข่ง: 1 บรรทัด = 1 ข้อ "หัวข้อ: ค่า"';
grant select (kyu_single_entry, rule_text) on public.gt_tournaments to anon, authenticated;

create or replace function gt_private.kyu_conflict_v1(p_division uuid, p_athlete uuid, p_go text, p_name text, p_except uuid default null) returns boolean
language sql stable security definer set search_path = public, gt_private as $$
  select exists (
    select 1 from gt_divisions d join gt_tournaments t on t.id = d.tournament_id and t.kyu_single_entry
    where d.id = p_division and (
      exists (select 1 from person_entries_v1(t.id, p_athlete, p_go, p_name) pe
              where pe.division_id <> d.id and pe.application_id is distinct from p_except and (d.friendship_board_size is null or not pe.friendship))
      or exists (select 1 from gt_registrations r join gt_divisions o on o.id = r.division_id join gt_athletes a on a.id = r.athlete_id
                 where r.tournament_id = t.id and r.registration_status = 'confirmed' and o.id <> d.id and (d.friendship_board_size is null or o.friendship_board_size is null)
                   and (a.id = p_athlete or a.go_id = p_go or lower(regexp_replace(btrim(a.full_name), '\s+', ' ', 'g')) = lower(regexp_replace(btrim(p_name), '\s+', ' ', 'g')))
                   and not exists (select 1 from gt_web_applications x where x.registration_id = r.id and x.id = p_except))))
$$;
revoke all on function gt_private.kyu_conflict_v1(uuid, uuid, text, text, uuid) from public, anon, authenticated;

-- Same prices as before, plus conflict = this person can't enter that division. Shown before anyone transfers money.
create or replace function public.gt_entry_price_v1(p_division uuid, p_also uuid, p_go_id text, p_name text) returns jsonb
language plpgsql stable security definer set search_path = public, gt_private as $$
declare a jsonb; b jsonb; v_disc numeric := 0; d record; v_go text := nullif(upper(btrim(p_go_id)), '');
begin
  select dv.tournament_id, dv.friendship_board_size is not null friendship, t.friendship_pair_discount_thb disc into d
    from gt_divisions dv join gt_tournaments t on t.id = dv.tournament_id where dv.id = p_division and t.published;
  if not found then return null; end if;
  a := entry_price_v1(p_division, null, v_go, p_name) || jsonb_build_object('conflict', kyu_conflict_v1(p_division, null, v_go, p_name));
  if p_also is null or p_also = p_division then return a; end if;
  if not d.friendship or not exists (select 1 from gt_divisions x where x.id = p_also and x.tournament_id = d.tournament_id and x.friendship_board_size is not null) then return a; end if;
  b := entry_price_v1(p_also, null, v_go, p_name);
  v_disc := least(d.disc, (b->>'fee')::numeric);
  return jsonb_build_object('fee', (a->>'fee')::numeric + (b->>'fee')::numeric, 'system', (a->>'system')::numeric, 'discount', v_disc, 'conflict', a->'conflict',
                            'total', (a->>'fee')::numeric + (b->>'fee')::numeric + (a->>'system')::numeric - v_disc);
end $$;

do $do$
declare x record; v_def text;
begin
  for x in select * from (values
    (1, 'public.gt_register_v1(jsonb)', $a$if (select count(*) from gt_web_applications a where a.tournament_id = d.id and a.created_at >$a$,
     $b$perform pg_advisory_xact_lock(hashtextextended(d.id::text || lower(v_name), 32));
  if kyu_conflict_v1(v_div, v_athlete, v_go, v_name) then return jsonb_build_object('ok', false, 'errors', jsonb_build_array('KYU_SINGLE')); end if;
  if (select count(*) from gt_web_applications a where a.tournament_id = d.id and a.created_at >$b$),
    (2, 'public.gt_academy_batch_apply_v1(jsonb)', $a$and r.registration_status in ('confirmed', 'withdrawn')) then 'DUPLICATE' end why$a$,
     $b$and r.registration_status in ('confirmed', 'withdrawn')) then 'DUPLICATE'
        when kyu_conflict_v1(d.id, a.id, a.go_id, a.full_name)
          or (t.kyu_single_entry and exists (select 1 from jsonb_to_recordset(v_rows) b2(athlete uuid, division uuid) join gt_divisions d2 on d2.id = b2.division
              where b2.athlete = a.id and d2.id <> d.id and (d.friendship_board_size is null or d2.friendship_board_size is null))) then 'KYU_SINGLE' end why$b$),
    (3, 'public.gt_application_request_v1(jsonb)', $a$      select entry_fee_thb into v_old_fee from gt_divisions where id = a.division_id;$a$,
     $b$      if kyu_conflict_v1(v_new_div.id, a.athlete_id, w.go_id, a.full_name, v_id) then e := array_append(e, 'KYU_SINGLE'); end if;
      select entry_fee_thb into v_old_fee from gt_divisions where id = a.division_id;$b$),
    (4, 'public.gt_open_events_v1()', $a$'pair_discount', t.friendship_pair_discount_thb,$a$, $b$'pair_discount', t.friendship_pair_discount_thb, 'kyu_single', t.kyu_single_entry,$b$)
  ) v(n, fn, a, b) order by n loop
    v_def := pg_get_functiondef(x.fn::regprocedure);
    if (length(v_def) - length(replace(v_def, x.a, ''))) / length(x.a) <> 1 then raise exception 'anchor % not found once in %', x.n, x.fn; end if;
    execute replace(v_def, x.a, x.b);
  end loop;
end $do$;
