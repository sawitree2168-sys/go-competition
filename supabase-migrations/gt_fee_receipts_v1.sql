-- ใบเสร็จรับเงินค่าสมัครแข่งขัน (ผู้จัดออกให้ครู/โรงเรียน/ผู้ปกครอง นำไปเบิก) — 7 ธ.ค. 2569
-- เลขที่ REC-ปีพ.ศ.-00001 (ตัวนับของตัวเอง ไม่ reset ไม่นำเลขที่ยกเลิกกลับมาใช้) · แก้ได้จนกว่าจะเซ็น (แก้หลังเซ็น = ลายเซ็น/ไฟล์ที่เซ็นถูกล้าง)
-- ลายเซ็นผู้รับเงิน 3 แบบ: เซ็นออนไลน์ (เก็บรูป PNG) · เซ็นใน PDF หรือพิมพ์เซ็นแล้วแนบไฟล์กลับ (bucket ส่วนตัว gt-payout-docs: fee/{id}/{uuid}.ext)
-- ครูเปิดดาวน์โหลดได้ด้วยลิงก์ลับ (share_code) และที่หน้าสถาบัน (ถ้าผูกสถาบัน)

create table if not exists gt_private.fee_receipts_v1 (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.gt_tournaments(id) on delete cascade,
  receipt_no text not null unique,
  issued_to text not null default 'school' check (issued_to in ('school', 'teacher', 'parent', 'other')),
  payer_name text not null, payer_address text, paid_by text,
  academy_id uuid references public.gt_academies(id) on delete set null,
  lines jsonb not null default '[]'::jsonb,   -- [{registration_id, name, division, amount}]
  extras jsonb not null default '[]'::jsonb,  -- [{label, amount}]
  total numeric(12, 2) not null check (total > 0 and total <= 10000000),
  issue_date date not null default (now() at time zone 'Asia/Bangkok')::date,
  paid_on date, method text check (method in ('cash', 'transfer')), note text,
  receiver_name text, receiver_title text,
  signature_data text, signed_file_path text, signed_on date,
  share_code text not null unique default encode(extensions.gen_random_bytes(12), 'hex'),
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  cancelled_at timestamptz, cancel_reason text
);
create index if not exists fee_receipts_t_v1 on gt_private.fee_receipts_v1 (tournament_id);
create index if not exists fee_receipts_a_v1 on gt_private.fee_receipts_v1 (academy_id);
alter table gt_private.fee_receipts_v1 enable row level security;

create table if not exists gt_private.fee_receipt_counter_v1 (id int primary key default 1 check (id = 1), last_no int not null default 0);
insert into gt_private.fee_receipt_counter_v1 (id, last_no) values (1, 0) on conflict do nothing;
alter table gt_private.fee_receipt_counter_v1 enable row level security;

create or replace function gt_private.next_fee_receipt_no_v1() returns text
 language plpgsql security definer set search_path = public, gt_private
as $$
declare v int;
begin
  update gt_private.fee_receipt_counter_v1 set last_no = last_no + 1 where id = 1 returning last_no into v;
  return 'REC-' || (extract(year from (now() at time zone 'Asia/Bangkok'))::int + 543)::text || '-' || lpad(v::text, 5, '0');
end $$;

/** ข้อมูลผู้รับเงิน (ผู้จัด) ใช้ชุดเดียวกับตั้งค่าใบรับเงินของงาน */
create or replace function gt_private.fee_receipt_json_v1(r gt_private.fee_receipts_v1, p_staff boolean) returns jsonb
 language sql stable security definer set search_path = public, gt_private
as $$
  select jsonb_build_object(
    'id', r.id, 'tournament_id', r.tournament_id, 'receipt_no', r.receipt_no, 'issued_to', r.issued_to,
    'payer_name', r.payer_name, 'payer_address', r.payer_address, 'paid_by', r.paid_by, 'academy_id', r.academy_id,
    'academy_name', (select a.name from gt_academies a where a.id = r.academy_id),
    'lines', r.lines, 'extras', r.extras, 'total', r.total, 'issue_date', r.issue_date, 'paid_on', r.paid_on, 'method', r.method, 'note', r.note,
    'receiver_name', r.receiver_name, 'receiver_title', r.receiver_title, 'signature_data', r.signature_data, 'signed_on', r.signed_on,
    'signed_file_path', case when p_staff then r.signed_file_path end, 'has_signed_file', r.signed_file_path is not null,
    'share_code', case when p_staff then r.share_code end,
    'created_at', r.created_at, 'updated_at', r.updated_at, 'cancelled_at', r.cancelled_at, 'cancel_reason', r.cancel_reason,
    'event_title', t.title, 'event_date', t.event_date, 'venue', t.venue,
    'receiver_org', coalesce(nullif(s.payer_name, ''), o.name, 'ผู้จัดการแข่งขัน'), 'receiver_detail', s.payer_detail,
    'default_receiver_name', s.payer_signer)
  from gt_tournaments t left join gt_organizers o on o.id = t.organizer_id left join gt_private.payout_event_v2 s on s.tournament_id = t.id
  where t.id = r.tournament_id
$$;

-- ---------- ผู้จัด ----------
create or replace function public.gt_staff_fee_receipts_v1(p_tournament uuid) returns jsonb
 language plpgsql stable security definer set search_path = public, gt_private
as $$
begin
  perform gt_private.organizer_area_require_v1();
  if not gt_private.can_manage_payouts_v1(p_tournament) then return jsonb_build_object('ok', false, 'error', 'NOT_ALLOWED'); end if;
  return jsonb_build_object('ok', true,
    'event', (select jsonb_build_object('title', t.title, 'event_date', t.event_date, 'venue', t.venue,
        'receiver_org', coalesce(nullif(s.payer_name, ''), o.name, 'ผู้จัดการแข่งขัน'), 'receiver_detail', s.payer_detail, 'receiver_name', s.payer_signer)
      from gt_tournaments t left join gt_organizers o on o.id = t.organizer_id left join gt_private.payout_event_v2 s on s.tournament_id = t.id where t.id = p_tournament),
    'items', coalesce((select jsonb_agg(gt_private.fee_receipt_json_v1(r, true) order by r.created_at desc) from gt_private.fee_receipts_v1 r where r.tournament_id = p_tournament), '[]'::jsonb));
end $$;

/** นักกีฬาที่สมัครงานนี้ (ยืนยัน/ถอนตัว) + ค่าสมัคร + สถาบัน · สถาบันในระบบที่ชื่อตรงกัน (ไว้ผูกให้ครูดาวน์โหลดที่หน้าสถาบัน) */
create or replace function public.gt_staff_fee_candidates_v1(p_tournament uuid) returns jsonb
 language plpgsql stable security definer set search_path = public, gt_private
as $$
begin
  perform gt_private.organizer_area_require_v1();
  if not gt_private.can_manage_payouts_v1(p_tournament) then return jsonb_build_object('ok', false, 'error', 'NOT_ALLOWED'); end if;
  return jsonb_build_object('ok', true,
    'entries', coalesce((select jsonb_agg(jsonb_build_object('registration_id', g.id, 'name', coalesce(a.full_name, ''), 'go_id', a.go_id,
        'division', d.name, 'pool', nullif(g.pool_label, ''), 'amount', coalesce(g.fee_snapshot_thb, d.entry_fee_thb, 0),
        'institution', nullif(btrim(coalesce(g.display_institution, '')), ''), 'status', g.registration_status)
      order by g.display_institution nulls last, a.full_name)
      from gt_registrations g join gt_divisions d on d.id = g.division_id left join gt_athletes a on a.id = g.athlete_id
      where g.tournament_id = p_tournament and g.registration_status in ('confirmed', 'withdrawn')), '[]'::jsonb),
    'academies', coalesce((select jsonb_agg(distinct jsonb_build_object('id', ac.id, 'name', ac.name))
      from gt_academies ac where exists (select 1 from gt_registrations g where g.tournament_id = p_tournament
        and lower(btrim(g.display_institution)) = lower(btrim(ac.name)))), '[]'::jsonb));
end $$;

/** สร้าง (p_id null) หรือแก้ · ยอดรวมคำนวณที่เซิร์ฟเวอร์ · แก้ใบที่เซ็นแล้ว = ล้างลายเซ็นและไฟล์ที่เซ็น */
create or replace function public.gt_staff_fee_receipt_save_v1(p_id uuid, p_tournament uuid, p_data jsonb) returns jsonb
 language plpgsql security definer set search_path = public, gt_private
as $$
declare r gt_private.fee_receipts_v1; v_lines jsonb; v_extras jsonb; v_total numeric; v_id uuid; v_no text; v_t uuid;
  v_payer text := left(nullif(btrim(coalesce(p_data->>'payer_name', '')), ''), 200);
begin perform gt_private.organizer_area_require_v1();
  if p_id is not null then
    select * into r from gt_private.fee_receipts_v1 where id = p_id for update;
    if not found then return jsonb_build_object('ok', false, 'error', 'NOT_FOUND'); end if;
    if r.cancelled_at is not null then return jsonb_build_object('ok', false, 'error', 'CANCELLED'); end if;
    v_t := r.tournament_id;
  else v_t := p_tournament; end if;
  if not gt_private.can_manage_payouts_v1(v_t) then return jsonb_build_object('ok', false, 'error', 'NOT_ALLOWED'); end if;
  if v_payer is null then return jsonb_build_object('ok', false, 'error', 'PAYER'); end if;
  select coalesce(jsonb_agg(jsonb_build_object('registration_id', nullif(x->>'registration_id', ''), 'name', left(btrim(x->>'name'), 160),
      'division', left(coalesce(x->>'division', ''), 120), 'amount', round((x->>'amount')::numeric, 2))), '[]'::jsonb)
    into v_lines from jsonb_array_elements(coalesce(p_data->'lines', '[]'::jsonb)) x
    where nullif(btrim(coalesce(x->>'name', '')), '') is not null and coalesce(x->>'amount', '') ~ '^[0-9]+(\.[0-9]+)?$';
  select coalesce(jsonb_agg(jsonb_build_object('label', left(btrim(x->>'label'), 160), 'amount', round((x->>'amount')::numeric, 2))), '[]'::jsonb)
    into v_extras from jsonb_array_elements(coalesce(p_data->'extras', '[]'::jsonb)) x
    where nullif(btrim(coalesce(x->>'label', '')), '') is not null and coalesce(x->>'amount', '') ~ '^[0-9]+(\.[0-9]+)?$';
  select coalesce(sum((x->>'amount')::numeric), 0) into v_total from jsonb_array_elements(v_lines || v_extras) x;
  if v_total <= 0 or v_total > 10000000 then return jsonb_build_object('ok', false, 'error', 'AMOUNT'); end if;
  if coalesce(p_data->>'method', '') not in ('', 'cash', 'transfer') then return jsonb_build_object('ok', false, 'error', 'METHOD'); end if;
  if p_id is null then
    v_no := gt_private.next_fee_receipt_no_v1();
    insert into gt_private.fee_receipts_v1 (tournament_id, receipt_no, issued_to, payer_name, payer_address, paid_by, academy_id, lines, extras, total,
      issue_date, paid_on, method, note, receiver_name, receiver_title, created_by)
    values (v_t, v_no, coalesce(nullif(p_data->>'issued_to', ''), 'school'), v_payer, left(nullif(btrim(coalesce(p_data->>'payer_address', '')), ''), 300),
      left(nullif(btrim(coalesce(p_data->>'paid_by', '')), ''), 200), nullif(p_data->>'academy_id', '')::uuid, v_lines, v_extras, v_total,
      coalesce(nullif(p_data->>'issue_date', '')::date, (now() at time zone 'Asia/Bangkok')::date), nullif(p_data->>'paid_on', '')::date,
      nullif(p_data->>'method', ''), left(nullif(btrim(coalesce(p_data->>'note', '')), ''), 300),
      left(nullif(btrim(coalesce(p_data->>'receiver_name', '')), ''), 160), left(nullif(btrim(coalesce(p_data->>'receiver_title', '')), ''), 160), auth.uid())
    returning id into v_id;
    return jsonb_build_object('ok', true, 'id', v_id, 'receipt_no', v_no);
  end if;
  update gt_private.fee_receipts_v1 set issued_to = coalesce(nullif(p_data->>'issued_to', ''), issued_to), payer_name = v_payer,
    payer_address = left(nullif(btrim(coalesce(p_data->>'payer_address', '')), ''), 300), paid_by = left(nullif(btrim(coalesce(p_data->>'paid_by', '')), ''), 200),
    academy_id = nullif(p_data->>'academy_id', '')::uuid, lines = v_lines, extras = v_extras, total = v_total,
    issue_date = coalesce(nullif(p_data->>'issue_date', '')::date, issue_date), paid_on = nullif(p_data->>'paid_on', '')::date,
    method = nullif(p_data->>'method', ''), note = left(nullif(btrim(coalesce(p_data->>'note', '')), ''), 300),
    receiver_name = left(nullif(btrim(coalesce(p_data->>'receiver_name', '')), ''), 160), receiver_title = left(nullif(btrim(coalesce(p_data->>'receiver_title', '')), ''), 160),
    signature_data = null, signed_file_path = null, signed_on = null, updated_at = now()
  where id = r.id;
  return jsonb_build_object('ok', true, 'id', r.id, 'receipt_no', r.receipt_no, 'cleared_signature', r.signature_data is not null or r.signed_file_path is not null);
end $$;

/** เซ็น: p_signature = รูป PNG (data URL) จากช่องเซ็นออนไลน์ · p_file = ไฟล์ที่เซ็นแล้ว (fee/{id}/{uuid}.ext) · ทั้งคู่ null = ยกเลิกลายเซ็น */
create or replace function public.gt_staff_fee_receipt_sign_v1(p_id uuid, p_signature text default null, p_file text default null) returns jsonb
 language plpgsql security definer set search_path = public, gt_private
as $$
declare r gt_private.fee_receipts_v1;
begin perform gt_private.organizer_area_require_v1();
  select * into r from gt_private.fee_receipts_v1 where id = p_id for update;
  if not found or not gt_private.can_manage_payouts_v1(r.tournament_id) then return jsonb_build_object('ok', false, 'error', 'NOT_ALLOWED'); end if;
  if r.cancelled_at is not null then return jsonb_build_object('ok', false, 'error', 'CANCELLED'); end if;
  if p_signature is not null and (p_signature !~ '^data:image/png;base64,[A-Za-z0-9+/=]+$' or length(p_signature) > 400000) then return jsonb_build_object('ok', false, 'error', 'BAD_SIGNATURE'); end if;
  if p_file is not null and p_file !~ ('^fee/' || r.id::text || '/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$') then return jsonb_build_object('ok', false, 'error', 'BAD_FILE'); end if;
  if p_signature is null and p_file is null then
    update gt_private.fee_receipts_v1 set signature_data = null, signed_file_path = null, signed_on = null, updated_at = now() where id = r.id;
  elsif p_signature is not null then
    update gt_private.fee_receipts_v1 set signature_data = p_signature, signed_on = (now() at time zone 'Asia/Bangkok')::date, updated_at = now() where id = r.id;
  else
    update gt_private.fee_receipts_v1 set signed_file_path = p_file, signed_on = coalesce(signed_on, (now() at time zone 'Asia/Bangkok')::date), updated_at = now() where id = r.id;
  end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.gt_staff_fee_receipt_cancel_v1(p_id uuid, p_reason text default null) returns jsonb
 language plpgsql security definer set search_path = public, gt_private
as $$
declare r gt_private.fee_receipts_v1;
begin perform gt_private.organizer_area_require_v1();
  select * into r from gt_private.fee_receipts_v1 where id = p_id for update;
  if not found or not gt_private.can_manage_payouts_v1(r.tournament_id) then return jsonb_build_object('ok', false, 'error', 'NOT_ALLOWED'); end if;
  update gt_private.fee_receipts_v1 set cancelled_at = coalesce(cancelled_at, now()), cancel_reason = left(nullif(btrim(coalesce(p_reason, '')), ''), 300), updated_at = now() where id = r.id;
  return jsonb_build_object('ok', true);
end $$;

-- ---------- ครู ----------
/** ลิงก์ลับที่ผู้จัดส่งให้ครู (ไม่ต้องเข้าสู่ระบบ) */
create or replace function public.gt_fee_receipt_public_v1(p_code text) returns jsonb
 language sql stable security definer set search_path = public, gt_private
as $$
  select coalesce((select gt_private.fee_receipt_json_v1(r, false) from gt_private.fee_receipts_v1 r
                   where r.share_code = p_code and length(coalesce(p_code, '')) = 24), 'null'::jsonb)
$$;

/** หน้าสถาบัน: ใบเสร็จที่ผู้จัดผูกกับสถาบันนี้ */
create or replace function public.gt_academy_fee_receipts_v1(p_academy uuid) returns jsonb
 language plpgsql stable security definer set search_path = public, gt_private
as $$
begin
  if gt_private.academy_role(p_academy) is null then return jsonb_build_object('ok', false, 'error', 'NO_ACCESS'); end if;
  return jsonb_build_object('ok', true, 'items', coalesce((select jsonb_agg(gt_private.fee_receipt_json_v1(r, false) || jsonb_build_object('share_code', r.share_code, 'signed_file_path', r.signed_file_path) order by r.created_at desc)
    from gt_private.fee_receipts_v1 r where r.academy_id = p_academy and r.cancelled_at is null), '[]'::jsonb));
end $$;

-- ---------- ไฟล์ที่เซ็นแล้ว (bucket gt-payout-docs) ----------
create or replace function public.gt_can_upload_payout_file_v1(p_name text) returns boolean
 language sql stable security definer set search_path = public, gt_private
as $$
  select auth.uid() is not null and (
    (p_name ~ ('^' || auth.uid()::text || '/[0-9a-f-]{36}/(id|receipt)-[0-9a-f-]{36}\.(jpg|png|webp|pdf)$')
      and exists (select 1 from gt_private.payout_items_v1 i where i.id::text = split_part(p_name, '/', 2) and gt_private.payout_owner_v1(i) = auth.uid()))
    or (p_name ~ '^staff/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$'
      and exists (select 1 from gt_private.payout_items_v1 i where i.id::text = split_part(p_name, '/', 2) and gt_private.can_manage_payouts_v1(i.tournament_id)))
    or (p_name ~ '^fee/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$'
      and exists (select 1 from gt_private.fee_receipts_v1 r where r.id::text = split_part(p_name, '/', 2) and gt_private.can_manage_payouts_v1(r.tournament_id))))
$$;

create or replace function public.gt_can_view_payout_file_v1(p_name text) returns boolean
 language sql stable security definer set search_path = public, gt_private
as $$
  select auth.uid() is not null and (
    split_part(p_name, '/', 1) = auth.uid()::text
    or exists (select 1 from gt_private.payout_items_v1 i
               where p_name in (i.id_copy_path, i.signed_receipt_path, i.transfer_proof_path)
                 and (gt_private.payout_owner_v1(i) = auth.uid() or gt_private.can_manage_payouts_v1(i.tournament_id)))
    or exists (select 1 from gt_private.fee_receipts_v1 r where r.signed_file_path = p_name
                 and (gt_private.can_manage_payouts_v1(r.tournament_id) or (r.academy_id is not null and gt_private.academy_role(r.academy_id) is not null))))
$$;

-- ---------- grants ----------
revoke all on function gt_private.next_fee_receipt_no_v1(), gt_private.fee_receipt_json_v1(gt_private.fee_receipts_v1, boolean) from public, anon, authenticated;
revoke all on function public.gt_staff_fee_receipts_v1(uuid), public.gt_staff_fee_candidates_v1(uuid), public.gt_staff_fee_receipt_save_v1(uuid, uuid, jsonb),
  public.gt_staff_fee_receipt_sign_v1(uuid, text, text), public.gt_staff_fee_receipt_cancel_v1(uuid, text), public.gt_academy_fee_receipts_v1(uuid) from public, anon;
grant execute on function public.gt_staff_fee_receipts_v1(uuid), public.gt_staff_fee_candidates_v1(uuid), public.gt_staff_fee_receipt_save_v1(uuid, uuid, jsonb),
  public.gt_staff_fee_receipt_sign_v1(uuid, text, text), public.gt_staff_fee_receipt_cancel_v1(uuid, text), public.gt_academy_fee_receipts_v1(uuid) to authenticated;
grant execute on function public.gt_fee_receipt_public_v1(text) to anon, authenticated;
