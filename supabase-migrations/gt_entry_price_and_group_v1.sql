-- GO TOURNAMENT · 1 ม.ค. 2570
-- เวลาเปิดรับสมัคร · ค่าดูแลระบบคนละครั้งต่องาน · ส่วนลดเฟรนชิพครบ 2 รุ่น · สถาบันสมัครหลายคนสลิปเดียว · ใบเสร็จรวม
-- Runs as one transaction: if any step fails, nothing changes. Patches live functions; each anchor must match exactly once.
begin;

alter table public.gt_tournaments add column if not exists registration_open_time time;
alter table public.gt_tournaments add column if not exists system_fee_thb numeric not null default 0 check (system_fee_thb between 0 and 10000);
alter table public.gt_tournaments add column if not exists friendship_pair_discount_thb numeric not null default 0 check (friendship_pair_discount_thb between 0 and 100000);

-- fee_thb = what was paid for this entry, after the discount and with the system fee.
alter table gt_private.web_application_details_v1 add column if not exists batch_id uuid;
alter table gt_private.web_application_details_v1 add column if not exists system_fee_thb numeric not null default 0;
alter table gt_private.web_application_details_v1 add column if not exists pair_discount_thb numeric not null default 0;
drop index if exists gt_private.web_application_details_slip_v1;
create unique index web_application_details_slip_v1 on gt_private.web_application_details_v1 (slip_path) where slip_path is not null and batch_id is null;
create index if not exists web_application_details_batch_v1 on gt_private.web_application_details_v1 (batch_id) where batch_id is not null;
alter table gt_private.fee_receipts_v1 add column if not exists batch_id uuid;
create unique index if not exists fee_receipts_batch_active_v1 on gt_private.fee_receipts_v1 (batch_id) where batch_id is not null and cancelled_at is null;

create or replace function gt_private.registration_opened_v1(p_tournament uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select t.registration_open_date is null
      or (now() at time zone 'Asia/Bangkok') >= t.registration_open_date + coalesce(t.registration_open_time, time '00:00')
    from gt_tournaments t where t.id = p_tournament), false)
$$;

-- This person's active entries in the event.
create or replace function gt_private.person_entries_v1(p_tournament uuid, p_athlete uuid, p_go text, p_name text)
returns table (application_id uuid, division_id uuid, friendship boolean, system_fee numeric, pair_discount numeric)
language sql stable security definer set search_path = public, gt_private as $$
  select a.id, a.division_id, d.friendship_board_size is not null, coalesce(w.system_fee_thb, 0), coalesce(w.pair_discount_thb, 0)
  from gt_web_applications a join gt_divisions d on d.id = a.division_id
  left join web_application_details_v1 w on w.application_id = a.id
  left join gt_athletes at on at.id = a.athlete_id left join gt_registrations r on r.id = a.registration_id
  where a.tournament_id = p_tournament and a.status <> 'rejected' and (r.id is null or r.registration_status = 'confirmed')
    and (a.athlete_id = p_athlete or coalesce(w.go_id, at.go_id) = p_go or lower(a.full_name) = lower(regexp_replace(btrim(p_name), '\s+', ' ', 'g')))
$$;

-- Price of one more entry for this person: {fee, system, discount, total}.
create or replace function gt_private.entry_price_v1(p_division uuid, p_athlete uuid, p_go text, p_name text) returns jsonb
language plpgsql stable security definer set search_path = public, gt_private as $$
declare d record; v_sys numeric; v_disc numeric := 0;
begin
  select dv.tournament_id, coalesce(dv.entry_fee_thb, 0) fee, dv.friendship_board_size is not null friendship, t.system_fee_thb, t.friendship_pair_discount_thb
    into d from gt_divisions dv join gt_tournaments t on t.id = dv.tournament_id where dv.id = p_division;
  if not found then return null; end if;
  v_sys := case when exists (select 1 from person_entries_v1(d.tournament_id, p_athlete, p_go, p_name) e where e.system_fee > 0) then 0 else d.system_fee_thb end;
  if d.friendship and d.friendship_pair_discount_thb > 0
     and exists (select 1 from person_entries_v1(d.tournament_id, p_athlete, p_go, p_name) e where e.friendship and e.division_id <> p_division)
     and not exists (select 1 from person_entries_v1(d.tournament_id, p_athlete, p_go, p_name) e where e.pair_discount > 0) then
    v_disc := least(d.friendship_pair_discount_thb, d.fee);
  end if;
  return jsonb_build_object('fee', d.fee, 'system', v_sys, 'discount', v_disc, 'total', d.fee - v_disc + v_sys);
end $$;

-- For the sign-up page, before paying. p_also = the other friendship division taken at the same time.
create or replace function public.gt_entry_price_v1(p_division uuid, p_also uuid, p_go_id text, p_name text) returns jsonb
language plpgsql stable security definer set search_path = public, gt_private as $$
declare a jsonb; b jsonb; v_disc numeric := 0; d record;
begin
  select dv.tournament_id, dv.friendship_board_size is not null friendship, t.friendship_pair_discount_thb disc into d
    from gt_divisions dv join gt_tournaments t on t.id = dv.tournament_id where dv.id = p_division and t.published;
  if not found then return null; end if;
  a := entry_price_v1(p_division, null, nullif(upper(btrim(p_go_id)), ''), p_name);
  if p_also is null or p_also = p_division then return a; end if;
  if not d.friendship or not exists (select 1 from gt_divisions x where x.id = p_also and x.tournament_id = d.tournament_id and x.friendship_board_size is not null) then return a; end if;
  b := entry_price_v1(p_also, null, nullif(upper(btrim(p_go_id)), ''), p_name);
  v_disc := least(d.disc, (b->>'fee')::numeric);
  return jsonb_build_object('fee', (a->>'fee')::numeric + (b->>'fee')::numeric, 'system', (a->>'system')::numeric, 'discount', v_disc,
                            'total', (a->>'fee')::numeric + (b->>'fee')::numeric + (a->>'system')::numeric - v_disc);
end $$;

-- What a withdrawal gives back at 100%: the person who keeps another entry keeps paying the price of that one alone.
create or replace function gt_private.entry_refund_base_v1(p_app uuid) returns numeric
language plpgsql stable security definer set search_path = public, gt_private as $$
declare a gt_web_applications%rowtype; w web_application_details_v1%rowtype; v numeric; v_go text; v_friend boolean; v_other record;
begin
  select * into a from gt_web_applications where id = p_app;
  select * into w from web_application_details_v1 where application_id = p_app;
  if w.slip_path is null then return 0; end if;
  v := coalesce(w.fee_thb, 0);
  select coalesce(w.go_id, (select go_id from gt_athletes where id = a.athlete_id)) into v_go;
  select friendship_board_size is not null into v_friend from gt_divisions where id = a.division_id;
  select count(*) n, max(e.pair_discount) filter (where e.friendship) disc into v_other
    from person_entries_v1(a.tournament_id, a.athlete_id, v_go, a.full_name) e where e.application_id <> p_app;
  if v_other.n > 0 then
    v := v - w.system_fee_thb;
    if v_friend and w.pair_discount_thb = 0 then v := v - coalesce(v_other.disc, 0); end if;
  end if;
  return greatest(v, 0);
end $$;

-- After a withdrawal is accepted: the part that was kept moves to the entry that stays, so a later refund is right.
create or replace function gt_private.move_kept_fee_v1(p_app uuid, p_base numeric) returns void
language plpgsql security definer set search_path = public, gt_private as $$
declare a gt_web_applications%rowtype; w web_application_details_v1%rowtype; v_to uuid; v_go text; v_friend boolean;
begin
  select * into a from gt_web_applications where id = p_app;
  select * into w from web_application_details_v1 where application_id = p_app;
  if w.application_id is null or w.slip_path is null then return; end if;
  select coalesce(w.go_id, (select go_id from gt_athletes where id = a.athlete_id)) into v_go;
  select friendship_board_size is not null into v_friend from gt_divisions where id = a.division_id;
  select e.application_id into v_to from person_entries_v1(a.tournament_id, a.athlete_id, v_go, a.full_name) e
    where e.application_id <> p_app order by (v_friend and e.friendship) desc, e.pair_discount desc, e.application_id limit 1;
  if v_to is null then return; end if;
  update web_application_details_v1 set fee_thb = fee_thb + (w.fee_thb - p_base), system_fee_thb = system_fee_thb + w.system_fee_thb,
         pair_discount_thb = case when v_friend then 0 else pair_discount_thb end where application_id = v_to;
  update web_application_details_v1 set fee_thb = p_base, system_fee_thb = 0, pair_discount_thb = 0 where application_id = p_app;
end $$;

-- One receipt for a transfer that paid several entries, once every entry with a seat is decided. A later change cancels and replaces it.
create or replace function gt_private.issue_batch_receipt_v1(p_batch uuid, p_actor uuid) returns void
language plpgsql security definer set search_path = public, gt_private as $$
declare v_lines jsonb; v_total numeric; v_sys numeric; v_people int; v_extras jsonb; v_old gt_private.fee_receipts_v1%rowtype; a gt_web_applications%rowtype; v_name text; v_signer text;
begin
  if p_batch is null then return; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_batch::text, 77));
  select x.* into a from gt_web_applications x join web_application_details_v1 w on w.application_id = x.id where w.batch_id = p_batch order by x.created_at, x.id limit 1;
  if a.id is null then return; end if;
  if exists (select 1 from gt_web_applications x join web_application_details_v1 w on w.application_id = x.id
             where w.batch_id = p_batch and x.status = 'pending' and application_reserve_v1(x.id) = 0) then return; end if;
  select jsonb_agg(jsonb_build_object('registration_id', r.id, 'name', x.full_name,
           'division', d.name || case when w.pair_discount_thb > 0 then ' (ลด ' || trim_scale(w.pair_discount_thb) || ')' else '' end, 'amount', w.fee_thb - w.system_fee_thb) order by x.created_at, x.id),
         sum(w.fee_thb), sum(w.system_fee_thb), count(*) filter (where w.system_fee_thb > 0)
    into v_lines, v_total, v_sys, v_people
  from gt_web_applications x join web_application_details_v1 w on w.application_id = x.id join gt_divisions d on d.id = x.division_id
  join gt_registrations r on r.id = x.registration_id
  where w.batch_id = p_batch and x.status = 'approved' and coalesce(w.fee_thb, 0) > 0
    and not exists (select 1 from application_requests_v1 q where q.application_id = x.id and q.status = 'approved' and q.refund_done_at is not null and q.refund_amount >= w.fee_thb);
  v_extras := case when v_sys > 0 then jsonb_build_array(jsonb_build_object('label', 'ค่าดูแลระบบ ' || v_people || ' คน', 'amount', v_sys)) else '[]'::jsonb end;
  select * into v_old from gt_private.fee_receipts_v1 where batch_id = p_batch and cancelled_at is null for update;
  if v_old.id is not null and v_old.lines = v_lines and v_old.total = v_total then return; end if;
  if v_old.id is not null then
    update gt_private.fee_receipts_v1 set cancelled_at = now(), updated_at = now(),
      cancel_reason = case when v_lines is null then 'คืนเงินค่าสมัครแล้ว' else 'รายการเปลี่ยน ออกใบใหม่แทน' end where id = v_old.id;
  end if;
  if v_lines is null or v_total <= 0 then return; end if;
  select name into v_name from gt_academies where id = a.academy_id;
  select payer_signer into v_signer from gt_private.payout_event_v2 where tournament_id = a.tournament_id;
  insert into gt_private.fee_receipts_v1 (tournament_id, academy_id, receipt_no, issued_to, payer_name, lines, extras, total, paid_on, method, note, receiver_name, created_by, batch_id)
  values (a.tournament_id, a.academy_id, next_fee_receipt_no_v1(), case when a.academy_id is null then 'other' else 'school' end, coalesce(v_name, a.full_name), v_lines, v_extras, v_total,
          (a.created_at at time zone 'Asia/Bangkok')::date, 'transfer', case when a.academy_id is null then '' else 'สมัครแบบกลุ่มโดยสถาบัน · ' end || 'วันที่รับเงินคือวันที่ส่งสลิป', v_signer, p_actor, p_batch);
end $$;

-- p_group: also the institution's group receipt (only for the institution itself, it lists other students).
create or replace function gt_private.entry_receipt_json_v2(p_app uuid, p_group boolean) returns jsonb
language sql stable security definer set search_path = public, gt_private as $$
  select jsonb_build_object('no', r.receipt_no, 'code', r.share_code)
  from gt_private.fee_receipts_v1 r join gt_web_applications a on a.id = p_app left join web_application_details_v1 w on w.application_id = a.id
  where r.cancelled_at is null and a.status = 'approved' and (r.application_id = p_app or (r.batch_id = w.batch_id and (p_group or a.academy_id is null))) limit 1
$$;

-- p: {academy, tournament, phone, slip, slip_mime, accept, expected, entries:[{athlete, division}]} · all or nothing
create or replace function public.gt_academy_batch_apply_v1(p jsonb) returns jsonb
language plpgsql security definer set search_path = public, gt_private as $$
declare v_academy uuid; v_t uuid; v_role text; v_ac gt_academies%rowtype; t gt_tournaments%rowtype; n int; m int;
        v_phone text := regexp_replace(coalesce(p->>'phone', ''), '[^0-9]', '', 'g'); v_slip text := nullif(btrim(coalesce(p->>'slip', '')), '');
        v_mime text := nullif(btrim(coalesce(p->>'slip_mime', '')), ''); v_total numeric := 0; v_batch uuid := gen_random_uuid(); e record; v_id uuid; v_bad jsonb; v_res int := 0; v_rows jsonb; v_price jsonb;
begin
  begin v_academy := (p->>'academy')::uuid; v_t := (p->>'tournament')::uuid;
  exception when others then return jsonb_build_object('ok', false, 'error', 'NOT_FOUND'); end;
  v_role := academy_role(v_academy);
  if v_role is null or v_role = 'pending' then return jsonb_build_object('ok', false, 'error', 'NOT_APPROVED'); end if;
  if jsonb_typeof(p->'entries') is distinct from 'array' or jsonb_array_length(p->'entries') = 0 then return jsonb_build_object('ok', false, 'error', 'NONE'); end if;
  if jsonb_array_length(p->'entries') > 180 then return jsonb_build_object('ok', false, 'error', 'TOO_MANY'); end if;
  select * into v_ac from gt_academies where id = v_academy;
  select * into t from gt_tournaments where id = v_t and published;
  if t.id is null then return jsonb_build_object('ok', false, 'error', 'NOT_FOUND'); end if;
  if t.registration_mode <> 'web' then return jsonb_build_object('ok', false, 'error', 'NOT_WEB'); end if;
  if not registration_opened_v1(v_t) or (t.registration_close_date is not null and (now() at time zone 'Asia/Bangkok')::date > t.registration_close_date) then
    return jsonb_build_object('ok', false, 'error', 'CLOSED'); end if;
  if v_phone !~ '^0[0-9]{8,9}$' then return jsonb_build_object('ok', false, 'error', 'PHONE'); end if;
  if not coalesce((p->>'accept')::boolean, false) then return jsonb_build_object('ok', false, 'error', 'ACCEPT'); end if;
  begin
    select jsonb_agg(distinct jsonb_build_object('athlete', (x->>'athlete')::uuid, 'division', (x->>'division')::uuid)) into v_rows from jsonb_array_elements(p->'entries') x;
  exception when invalid_text_representation then return jsonb_build_object('ok', false, 'error', 'NOT_FOUND'); end;
  n := jsonb_array_length(v_rows);
  select count(*) into m from jsonb_to_recordset(v_rows) b(athlete uuid, division uuid) join gt_athletes a on a.id = b.athlete join gt_divisions d on d.id = b.division and d.tournament_id = v_t;
  if m <> n then return jsonb_build_object('ok', false, 'error', 'NOT_FOUND'); end if;
  if coalesce((p->>'expected')::numeric, 0) > 0 then
    if not exists (select 1 from gt_event_payment_settings_v2 s where s.tournament_id = v_t and s.registration_enabled) then return jsonb_build_object('ok', false, 'error', 'PAYMENT_NOT_READY'); end if;
    if v_slip is null then return jsonb_build_object('ok', false, 'error', 'SLIP'); end if;
    perform pg_advisory_xact_lock(hashtextextended(v_slip, 55));
    if v_slip !~ '^web/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|pdf)$'
       or not exists (select 1 from storage.objects o where o.bucket_id = 'gt-payment-slips' and o.name = v_slip)
       or exists (select 1 from web_application_details_v1 w where w.slip_path = v_slip)
       or exists (select 1 from application_requests_v1 q where q.pay_slip_path = v_slip) then return jsonb_build_object('ok', false, 'error', 'SLIP_INVALID'); end if;
  else v_slip := null; end if;
  for e in select distinct b.division from jsonb_to_recordset(v_rows) b(athlete uuid, division uuid) order by 1 loop perform pg_advisory_xact_lock(hashtextextended(e.division::text, 417031)); end loop;

  select coalesce(jsonb_agg(jsonb_build_object('name', z.full_name, 'division', z.div, 'why', z.why)), '[]'::jsonb) into v_bad from (
    select a.full_name, d.name div, case
        when a.id not in (select s.athlete_id from academy_students(v_academy) s) then 'NOT_STUDENT'
        when coalesce(btrim(a.current_rank), '') = '' then 'RANK'
        when exists (select 1 from person_entries_v1(v_t, a.id, a.go_id, a.full_name) pe where pe.division_id = d.id)
          or exists (select 1 from gt_registrations r where r.division_id = d.id and r.athlete_id = a.id and r.registration_status in ('confirmed', 'withdrawn')) then 'DUPLICATE' end why
    from jsonb_to_recordset(v_rows) b(athlete uuid, division uuid) join gt_athletes a on a.id = b.athlete join gt_divisions d on d.id = b.division) z where z.why is not null;
  if jsonb_array_length(v_bad) > 0 then return jsonb_build_object('ok', false, 'error', 'ENTRIES', 'entries', v_bad); end if;

  begin
    for e in select a.id, a.go_id, a.full_name, a.current_rank, d.id div
             from jsonb_to_recordset(v_rows) b(athlete uuid, division uuid) join gt_athletes a on a.id = b.athlete join gt_divisions d on d.id = b.division order by a.full_name, a.id, d.name loop
      v_price := entry_price_v1(e.div, e.id, e.go_id, e.full_name);
      v_total := v_total + (v_price->>'total')::numeric;
      insert into gt_web_applications (tournament_id, division_id, full_name, rank_label, club, athlete_id, academy_id, submitted_by, created_at)
      values (v_t, e.div, regexp_replace(btrim(e.full_name), '\s+', ' ', 'g'), btrim(e.current_rank), v_ac.name, e.id, v_academy, auth.uid(), clock_timestamp()) returning id into v_id;
      insert into web_application_details_v1 (application_id, mode, go_id, phone, academies, show_in_academy, rank_source, fee_thb, system_fee_thb, pair_discount_thb, slip_path, slip_mime, batch_id)
      values (v_id, 'existing', e.go_id, v_phone, '{}', true, 'self', (v_price->>'total')::numeric, (v_price->>'system')::numeric, (v_price->>'discount')::numeric, v_slip, case when v_slip is not null then v_mime end, v_batch);
      if application_reserve_v1(v_id) > 0 then
        v_res := v_res + 1;
        update web_application_details_v1 set was_reserve = true where application_id = v_id;
      end if;
    end loop;
    if (p->>'expected')::numeric is distinct from v_total then raise exception 'TOTAL_CHANGED' using errcode = 'P0777'; end if;
  exception when sqlstate 'P0777' then
    return jsonb_build_object('ok', false, 'error', 'TOTAL_CHANGED', 'total', v_total);
  end;
  return jsonb_build_object('ok', true, 'added', n, 'reserve', v_res, 'fee', v_total);
end $$;

do $mig$
declare x record; v_def text;
begin
  for x in select * from (values
    (1, 'public.gt_register_v1(jsonb)', $a$(d.registration_open_date is not null and v_today < d.registration_open_date)$a$, $b$not gt_private.registration_opened_v1(d.id)$b$),
    (2, 'public.gt_register_v1(jsonb)', $a$interval '1 minute') >= 20 then$a$, $b$interval '1 minute') >= 200 then$b$),
    (3, 'public.gt_register_v1(jsonb)', $a$v_id uuid; v_club text;$a$, $b$v_id uuid; v_club text; v_price jsonb; v_both jsonb; v_also uuid; v_id2 uuid;$b$),
    (4, 'public.gt_register_v1(jsonb)', $a$  v_fee := d.fee;$a$, $b$  -- also_division: the other friendship division, paid with the same slip
  begin v_also := nullif(p->>'also_division', '')::uuid; exception when others then v_also := null; end;
  if v_also is not null and not exists (select 1 from gt_divisions x join gt_divisions y on y.tournament_id = x.tournament_id and y.id = v_also
       where x.id = v_div and y.id <> x.id and x.friendship_board_size is not null and y.friendship_board_size is not null) then
    v_also := null; e := array_append(e, 'DIVISION');
  end if;
  v_fee := d.fee;
  if v_div is not null then
    v_price := entry_price_v1(v_div, v_athlete, v_go, v_name);
    if (v_price->>'total')::numeric > 0 then v_fee := (v_price->>'total')::numeric; end if;
  end if;$b$),
    (5, 'public.gt_register_v1(jsonb)', $a$  if (select count(*) from gt_web_applications a where a.tournament_id = d.id and a.created_at >$a$,
     $b$  if v_also is not null then
    perform pg_advisory_xact_lock(hashtextextended(v_also::text, 417031));
    if exists (select 1 from person_entries_v1(d.id, v_athlete, v_go, v_name) pe where pe.division_id = v_also)
       or exists (select 1 from gt_registrations r join gt_athletes at on at.id = r.athlete_id where r.division_id = v_also and r.registration_status in ('confirmed', 'withdrawn')
                    and (lower(regexp_replace(btrim(at.full_name), '\s+', ' ', 'g')) = lower(v_name) or at.id = v_athlete)) then
      return jsonb_build_object('ok', false, 'errors', jsonb_build_array('DUPLICATE'));
    end if;
  end if;
  if (select count(*) from gt_web_applications a where a.tournament_id = d.id and a.created_at >$b$),
    (6, 'public.gt_register_v1(jsonb)', $a$  update web_application_details_v1 set was_reserve = true where application_id = v_id$a$,
     $b$  update web_application_details_v1 set system_fee_thb = coalesce((v_price->>'system')::numeric, 0), pair_discount_thb = coalesce((v_price->>'discount')::numeric, 0),
         batch_id = case when v_also is not null then gen_random_uuid() end where application_id = v_id;
  if v_also is not null then
    v_both := entry_price_v1(v_also, v_athlete, v_go, v_name);
    insert into gt_web_applications (tournament_id, division_id, full_name, rank_label, club, athlete_id, created_at)
    values (d.id, v_also, v_name, v_rank, v_club, v_athlete, clock_timestamp()) returning id into v_id2;
    insert into web_application_details_v1 (application_id, mode, go_id, birth_date, phone, school, school_level, academies, show_in_academy, rank_source, fee_thb, slip_path, slip_mime, system_fee_thb, pair_discount_thb, batch_id)
    select v_id2, w.mode, w.go_id, w.birth_date, w.phone, w.school, w.school_level, w.academies, w.show_in_academy, w.rank_source, (v_both->>'total')::numeric, w.slip_path, w.slip_mime,
           (v_both->>'system')::numeric, (v_both->>'discount')::numeric, w.batch_id from web_application_details_v1 w where w.application_id = v_id;
    update web_application_details_v1 set was_reserve = true where application_id = v_id2 and gt_private.application_reserve_v1(v_id2) > 0;
  end if;
  update web_application_details_v1 set was_reserve = true where application_id = v_id$b$),
    (7, 'public.gt_register_v1(jsonb)', $a$'name', v_name, 'fee', v_fee,$a$, $b$'name', v_name, 'fee', v_fee + coalesce((v_both->>'total')::numeric, 0),
                            'also', case when v_id2 is not null then jsonb_build_object('reference', upper(left(replace(v_id2::text, '-', ''), 6)), 'reserve', gt_private.application_reserve_v1(v_id2)) end,$b$),
    (8, 'public.gt_academy_group_apply_v1(uuid,uuid,uuid[])', $a$(d.registration_open_date is not null and v_today < d.registration_open_date)$a$, $b$not gt_private.registration_opened_v1(d.tournament_id)$b$),
    (9, 'public.gt_academy_group_apply_v1(uuid,uuid,uuid[])', $a$  perform pg_advisory_xact_lock(hashtextextended(p_division::text, 417031));$a$,
     $b$  -- anything with a price needs the slip: gt_academy_batch_apply_v1
  if exists (select 1 from gt_divisions f join gt_tournaments ft on ft.id = f.tournament_id where f.id = p_division and coalesce(f.entry_fee_thb, 0) + ft.system_fee_thb > 0) then return jsonb_build_object('ok', false, 'error', 'SLIP'); end if;
  perform pg_advisory_xact_lock(hashtextextended(p_division::text, 417031));$b$),
    (10, 'public.gt_apply_v2(uuid,text,text,text,text)', $a$(d.registration_open_date is not null and v_today < d.registration_open_date)$a$, $b$not gt_private.registration_opened_v1(d.tournament_id)$b$),
    (11, 'gt_private.submit_application_v2(uuid,uuid,uuid,text,text,numeric,timestamp with time zone)', $a$or today<t.registration_open_date or$a$, $b$or not gt_private.registration_opened_v1(t.id) or$b$),
    (12, 'public.gt_open_events_v1()', $a$(t.registration_open_date is null or (now() at time zone 'Asia/Bangkok')::date >= t.registration_open_date)$a$, $b$gt_private.registration_opened_v1(t.id)$b$),
    (13, 'public.gt_open_events_v1()', $a$'close', t.registration_close_date,$a$, $b$'close', t.registration_close_date, 'system_fee', t.system_fee_thb, 'pair_discount', t.friendship_pair_discount_thb,$b$),
    (14, 'gt_private.issue_entry_receipt_v1(uuid,uuid,uuid)', $a$  if a.id is null or w.slip_path is null$a$,
     $b$  if w.batch_id is not null then perform gt_private.issue_batch_receipt_v1(w.batch_id, p_actor); return; end if;
  if a.id is null or w.slip_path is null$b$),
    (15, 'gt_private.issue_entry_receipt_v1(uuid,uuid,uuid)', $a$payer_name, lines, total,$a$, $b$payer_name, lines, extras, total,$b$),
    (16, 'gt_private.issue_entry_receipt_v1(uuid,uuid,uuid)', $a$'division', v_div, 'amount', w.fee_thb)), w.fee_thb,$a$,
     $b$'division', v_div || case when w.pair_discount_thb > 0 then ' (ลด ' || trim_scale(w.pair_discount_thb) || ')' else '' end, 'amount', w.fee_thb - w.system_fee_thb)),
          case when w.system_fee_thb > 0 then jsonb_build_array(jsonb_build_object('label', 'ค่าดูแลระบบ', 'amount', w.system_fee_thb)) else '[]'::jsonb end, w.fee_thb,$b$),
    (17, 'public.gt_staff_decide_application_v1(uuid,boolean)', $a$'reject_application', jsonb_build_object('application', p_id), v_actor);$a$,
     $b$'reject_application', jsonb_build_object('application', p_id), v_actor);
    perform gt_private.issue_batch_receipt_v1((select batch_id from web_application_details_v1 where application_id = p_id), v_actor);$b$),
    (18, 'public.gt_staff_refund_done_v1(uuid,text)', $a$  return 'refunded';$a$,
     $b$  perform gt_private.issue_batch_receipt_v1((select batch_id from web_application_details_v1 where application_id = q.application_id), auth.uid());
  return 'refunded';$b$),
    (19, 'public.gt_staff_decide_request_v1(uuid,boolean,text)', $a$  insert into gt_match_audit_v1 (division_id, action, after, actor)
  values (a.division_id, 'application_' || q.kind$a$, $b$  if q.kind = 'withdraw' then perform gt_private.move_kept_fee_v1(a.id, q.fee_paid); end if;
  if q.kind <> 'withdraw' or q.refund_amount <= 0 then perform gt_private.issue_batch_receipt_v1(w.batch_id, v_actor); end if;
  insert into gt_match_audit_v1 (division_id, action, after, actor)
  values (a.division_id, 'application_' || q.kind$b$),
    (20, 'public.gt_staff_decide_request_v1(uuid,boolean,text)', $a$set fee_thb = (select entry_fee_thb from gt_divisions where id = q.new_division) where$a$,
     $b$set fee_thb = system_fee_thb - pair_discount_thb + (select entry_fee_thb from gt_divisions where id = q.new_division) where$b$),
    (21, 'public.gt_application_request_v1(jsonb)', $a$coalesce(w.fee_thb, v_old_fee, 0)$a$, $b$coalesce(w.fee_thb - w.system_fee_thb + w.pair_discount_thb, v_old_fee, 0)$b$),
    (22, 'public.gt_application_request_v1(jsonb)', $a$    v_pct := refund_percent_for_v1(v_id, v_today);$a$, $b$    v_paid := entry_refund_base_v1(v_id);
    v_pct := refund_percent_for_v1(v_id, v_today);$b$),
    (23, 'gt_private.application_json_v1(uuid)', $a$'paid', w.slip_path is not null,$a$, $b$'paid', w.slip_path is not null, 'refund_base', entry_refund_base_v1(a.id),$b$),
    (24, 'gt_private.application_json_v1(uuid)', $a$entry_receipt_json_v1(a.id)$a$, $b$entry_receipt_json_v2(a.id, false)$b$),
    (25, 'public.gt_staff_list_applications_v2(uuid,uuid)', $a$'slip_path', w.slip_path,$a$,
     $b$'slip_path', w.slip_path, 'system_fee', w.system_fee_thb, 'pair_discount', w.pair_discount_thb, 'batch', w.batch_id,
             'batch_by', case when w.batch_id is not null then case when a.academy_id is null then a.full_name else a.club end end,
             'batch_count', case when w.batch_id is not null then (select count(*) from web_application_details_v1 b where b.batch_id = w.batch_id) end,
             'batch_total', case when w.batch_id is not null then (select sum(b.fee_thb) from web_application_details_v1 b where b.batch_id = w.batch_id) end,$b$),
    (26, 'public.gt_academy_applications_v1(uuid)', $a$then entry_receipt_json_v1(w.id) end$a$,
     $b$then entry_receipt_json_v2(w.id, true) end, 'paid', exists (select 1 from web_application_details_v1 wp where wp.application_id = w.id and wp.slip_path is not null)$b$),
    (27, 'public.gt_academy_applications_v1(uuid)', $a$'fee', d.entry_fee_thb$a$, $b$'fee', coalesce((select wf.fee_thb from web_application_details_v1 wf where wf.application_id = w.id), d.entry_fee_thb)$b$)
  ) v(n, fn, old, new) order by n
  loop
    v_def := pg_get_functiondef(x.fn::regprocedure);
    if (length(v_def) - length(replace(v_def, x.old, ''))) <> length(x.old) then
      raise exception 'step %: anchor not found exactly once in %', x.n, x.fn;
    end if;
    execute replace(v_def, x.old, x.new);
  end loop;
end $mig$;

revoke all on function gt_private.registration_opened_v1(uuid), gt_private.person_entries_v1(uuid, uuid, text, text), gt_private.entry_price_v1(uuid, uuid, text, text),
  gt_private.entry_refund_base_v1(uuid), gt_private.move_kept_fee_v1(uuid, numeric), gt_private.issue_batch_receipt_v1(uuid, uuid), gt_private.entry_receipt_json_v2(uuid, boolean) from public, anon, authenticated;
revoke all on function public.gt_entry_price_v1(uuid, uuid, text, text), public.gt_academy_batch_apply_v1(jsonb) from public, anon;
grant execute on function public.gt_entry_price_v1(uuid, uuid, text, text) to anon, authenticated;
grant execute on function public.gt_academy_batch_apply_v1(jsonb) to authenticated;

update public.gt_tournaments set registration_open_time = '10:00', system_fee_thb = 30, friendship_pair_discount_thb = 200,
  refund_policy_text = replace(refund_policy_text, 'คืนเงินเต็มจำนวน', 'คืนเงินเต็มจำนวน รวมค่าดูแลระบบ')
where title = 'ZEER GO KYU WAR 2027 GO@LOVE' and system_fee_thb = 0;

commit;
