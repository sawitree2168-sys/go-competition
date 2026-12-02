-- ใบรับเงิน v2 (3 Dec 2026) — builds on gt_payout_docs_v1.sql
-- • เลขที่เอกสาร PAY-<ปี พ.ศ.>-00001 ออกฝั่งเซิร์ฟเวอร์จากตัวนับแถวเดียว (ล็อกแถว = ไม่ซ้ำแม้สร้างพร้อมกัน, rollback ไม่ทำให้เลขหาย)
--   ตัวนับเริ่มต่อจากเลขสูงสุดที่มีอยู่แล้ว · ไม่ลดลงเด็ดขาด → เลขที่ยกเลิก/ลบไม่ถูกนำกลับมาใช้
--   เลขของรายการเดิมแก้ไม่ได้ (trigger) → แก้ไข ดาวน์โหลด พิมพ์ซ้ำ ใช้เลขเดิมเสมอ
-- • ยกเลิกรายการ = เก็บแถวไว้พร้อมเลข (ไม่ลบ) · รายการที่ยกเลิกแล้วแก้ไม่ได้
-- • ตั้งค่าใบรับเงินรายงาน: ผู้จ่ายเงิน, ชื่อกำกับผู้จ่าย, วันที่รับเงิน, วันที่แข่งขัน/ปฏิบัติงาน (แยกจากวันที่สร้างเอกสาร)
--   ZEER GO KYU WAR 2026: ผู้จ่าย TOP CLASS GO · วันที่รับเงิน 8 ธ.ค. 2569 · วันที่ปฏิบัติงาน 5 ธ.ค. 2569
-- • ใบรับเงินดาวน์โหลดได้เมื่อข้อมูลผู้รับครบ (ไม่ต้องรอผู้จัดอนุมัติสำเนาบัตร) · แนบใบที่ลงนามได้เมื่อข้อมูลครบ
-- • ไม่มีส่วนใดเปลี่ยนสถานะการจ่ายเงินอัตโนมัติ

-- ---------- เลขที่เอกสาร ----------
create table if not exists gt_private.payout_doc_counter_v2 (
  id smallint primary key default 1 check (id = 1),
  last_no integer not null check (last_no >= 0)
);
alter table gt_private.payout_doc_counter_v2 enable row level security;

insert into gt_private.payout_doc_counter_v2 (id, last_no)
select 1, greatest(
  coalesce((select max(substring(doc_no from '([0-9]+)$')::int) from gt_private.payout_items_v1), 0),
  coalesce((select case when is_called then last_value else 0 end from gt_private.payout_doc_seq_v1), 0))
on conflict (id) do update set last_no = greatest(payout_doc_counter_v2.last_no, excluded.last_no);

create or replace function gt_private.next_payout_doc_no_v2() returns text
 language plpgsql security definer set search_path = gt_private
as $$
declare n integer;
begin
  update gt_private.payout_doc_counter_v2 set last_no = last_no + 1 where id = 1 returning last_no into n;
  if n is null then raise exception 'PAYOUT_COUNTER_MISSING'; end if;
  return 'PAY-' || (extract(year from now() at time zone 'Asia/Bangkok')::int + 543) || '-' || lpad(n::text, 5, '0');
end $$;
revoke all on function gt_private.next_payout_doc_no_v2() from public, anon, authenticated;

alter table gt_private.payout_items_v1 add column if not exists cancelled_at timestamptz;
alter table gt_private.payout_items_v1 add column if not exists cancel_reason text;
alter table gt_private.payout_items_v1 add column if not exists cancelled_by uuid;

-- the number never changes; a cancelled item is frozen
create or replace function gt_private.payout_items_guard_v2() returns trigger
 language plpgsql set search_path = gt_private
as $$
begin
  if new.doc_no is distinct from old.doc_no then raise exception 'DOC_NO_IMMUTABLE'; end if;
  if old.cancelled_at is not null then raise exception 'CANCELLED'; end if;
  return new;
end $$;
drop trigger if exists payout_items_guard_v2 on gt_private.payout_items_v1;
create trigger payout_items_guard_v2 before update on gt_private.payout_items_v1 for each row execute function gt_private.payout_items_guard_v2();

-- ---------- ตั้งค่าใบรับเงินรายงาน ----------
create table if not exists gt_private.payout_event_v2 (
  tournament_id uuid primary key references public.gt_tournaments(id) on delete cascade,
  payer_name text, payer_detail text, payer_signer text,
  receive_date date, work_date date,
  updated_by uuid, updated_at timestamptz not null default now()
);
alter table gt_private.payout_event_v2 enable row level security;

insert into gt_private.payout_event_v2 (tournament_id, payer_name, receive_date, work_date)
select t.id, 'TOP CLASS GO', date '2026-12-08', date '2026-12-05' from gt_tournaments t where t.title = 'ZEER GO KYU WAR 2026'
on conflict (tournament_id) do update set receive_date = excluded.receive_date, work_date = excluded.work_date,
  payer_name = coalesce(payout_event_v2.payer_name, excluded.payer_name);

-- recipient fields the A4 receipt needs (the ID copy is separate and not needed for the receipt)
create or replace function gt_private.payout_receipt_missing_v2(i gt_private.payout_items_v1) returns text[]
 language sql immutable
as $$
  select array_remove(array[
    case when i.id_name is null then 'id_name' end,
    case when i.address is null then 'address' end,
    case when i.phone is null or length(i.phone) < 9 then 'phone' end,
    case when i.method is null then 'method' end,
    case when i.method = 'transfer' and (i.bank_name is null or i.account_name is null or i.account_no is null
      or length(regexp_replace(i.account_no, '\D', '', 'g')) < 10) then 'bank' end,
    case when i.guardian and (i.guardian_name is null or i.guardian_relation is null) then 'guardian' end], null)
$$;

create or replace function gt_private.payout_json_v1(i gt_private.payout_items_v1, p_staff boolean) returns jsonb
 language sql stable security definer set search_path = public, gt_private
as $$
  select jsonb_build_object(
    'id', i.id, 'tournament_id', i.tournament_id, 'tournament', t.title, 'event_date', t.event_date,
    'kind', i.kind, 'recipient_label', i.recipient_label, 'title', i.title, 'detail', i.detail, 'amount', i.amount, 'doc_no', i.doc_no,
    'id_name', i.id_name, 'address', i.address, 'phone', i.phone, 'method', i.method,
    'bank_name', i.bank_name, 'account_name', i.account_name, 'account_no', i.account_no,
    'guardian', i.guardian, 'guardian_name', i.guardian_name, 'guardian_relation', i.guardian_relation,
    'id_copy_path', i.id_copy_path, 'submitted_at', i.submitted_at,
    'doc_status', i.doc_status, 'doc_note', i.doc_note, 'fix_fields', to_jsonb(i.fix_fields), 'doc_reviewed_at', i.doc_reviewed_at,
    'receipt_status', i.receipt_status, 'receipt_note', i.receipt_note, 'signed_receipt_path', i.signed_receipt_path, 'receipt_by_staff', i.receipt_by_staff,
    'pay_status', i.pay_status, 'paid_on', i.paid_on, 'paid_amount', i.paid_amount, 'paid_method', i.paid_method, 'transfer_proof_path', i.transfer_proof_path,
    'paid_recorded_at', i.paid_recorded_at, 'created_at', i.created_at, 'updated_at', i.updated_at,
    'go_id', (select a.go_id from gt_athletes a where a.id = i.athlete_id),
    'has_account', gt_private.payout_owner_v1(i) is not null,
    -- v2: receipt header data (same values on the web page and the PDF)
    'payer_name', coalesce(nullif(s.payer_name, ''), o.name, 'ผู้จัดการแข่งขัน'), 'payer_detail', s.payer_detail, 'payer_signer', s.payer_signer,
    'receive_date', s.receive_date, 'work_date', coalesce(s.work_date, t.event_date),
    'receipt_missing', to_jsonb(gt_private.payout_receipt_missing_v2(i)),
    'cancelled_at', i.cancelled_at, 'cancel_reason', i.cancel_reason)
  from gt_tournaments t
  left join gt_organizers o on o.id = t.organizer_id
  left join gt_private.payout_event_v2 s on s.tournament_id = t.id
  where t.id = i.tournament_id
$$;

-- ---------- ผู้รับ ----------
/** v2: refuses cancelled items and items whose signed receipt is approved; a changed name/address/method voids an attached
    (not yet approved) signed receipt so it always matches the printed data. Submission rules are unchanged. */
create or replace function public.gt_my_payout_save_v1(p_item uuid, p_data jsonb, p_submit boolean default false) returns jsonb
 language plpgsql security definer set search_path = public, gt_private
as $$
declare i gt_private.payout_items_v1; v_old gt_private.payout_items_v1; v_uid uuid := auth.uid(); d jsonb := coalesce(p_data, '{}'::jsonb);
  v_method text; v_guard boolean; v_copy text; v_missing text[];
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'error', 'SIGNED_OUT'); end if;
  select * into i from gt_private.payout_items_v1 where id = p_item for update;
  if not found or gt_private.payout_owner_v1(i) is distinct from v_uid then return jsonb_build_object('ok', false, 'error', 'NOT_YOURS'); end if;
  if i.cancelled_at is not null then return jsonb_build_object('ok', false, 'error', 'CANCELLED'); end if;
  if i.doc_status = 'approved' or i.receipt_status = 'approved' then return jsonb_build_object('ok', false, 'error', 'LOCKED'); end if;
  v_old := i;
  v_method := nullif(d->>'method', ''); if v_method is not null and v_method not in ('cash', 'transfer') then v_method := null; end if;
  v_guard := coalesce((d->>'guardian')::boolean, false);
  v_copy := nullif(d->>'id_copy_path', '');
  if v_copy is not null and v_copy !~ ('^' || v_uid::text || '/' || i.id::text || '/id-[0-9a-f-]{36}\.(jpg|png|webp|pdf)$') then
    return jsonb_build_object('ok', false, 'error', 'BAD_FILE');
  end if;
  update gt_private.payout_items_v1 set
    id_name = left(nullif(btrim(d->>'id_name'), ''), 160),
    address = left(nullif(btrim(d->>'address'), ''), 500),
    phone = left(nullif(regexp_replace(coalesce(d->>'phone', ''), '[^0-9+]', '', 'g'), ''), 20),
    method = v_method,
    bank_name = case when v_method = 'transfer' then left(nullif(btrim(d->>'bank_name'), ''), 80) end,
    account_name = case when v_method = 'transfer' then left(nullif(btrim(d->>'account_name'), ''), 160) end,
    account_no = case when v_method = 'transfer' then left(nullif(regexp_replace(coalesce(d->>'account_no', ''), '[^0-9-]', '', 'g'), ''), 30) end,
    guardian = v_guard,
    guardian_name = case when v_guard then left(nullif(btrim(d->>'guardian_name'), ''), 160) end,
    guardian_relation = case when v_guard then left(nullif(btrim(d->>'guardian_relation'), ''), 60) end,
    id_copy_path = coalesce(v_copy, id_copy_path),
    updated_at = now()
  where id = i.id returning * into i;
  if v_old.signed_receipt_path is not null and (i.id_name, i.address, i.phone, i.method, i.bank_name, i.account_name, i.account_no, i.guardian, i.guardian_name)
       is distinct from (v_old.id_name, v_old.address, v_old.phone, v_old.method, v_old.bank_name, v_old.account_name, v_old.account_no, v_old.guardian, v_old.guardian_name) then
    update gt_private.payout_items_v1 set signed_receipt_path = null, receipt_status = 'none',
      receipt_note = 'ข้อมูลผู้รับเปลี่ยน กรุณาพิมพ์ใบรับเงินใหม่ ลงนาม แล้วแนบอีกครั้ง' where id = i.id returning * into i;
  end if;
  v_missing := gt_private.payout_receipt_missing_v2(i);
  if i.id_copy_path is null then v_missing := array_append(v_missing, 'id_copy'); end if;
  if p_submit then
    if cardinality(v_missing) > 0 then return jsonb_build_object('ok', false, 'error', 'MISSING', 'missing', to_jsonb(v_missing)); end if;
    update gt_private.payout_items_v1 set doc_status = 'review', submitted_at = now(), fix_fields = '{}' where id = i.id;
    insert into gt_private.payout_profile_v1 (user_id, id_name, address, phone, method, bank_name, account_name, account_no, guardian, guardian_name, guardian_relation, updated_at)
    values (v_uid, i.id_name, i.address, i.phone, i.method, i.bank_name, i.account_name, i.account_no, i.guardian, i.guardian_name, i.guardian_relation, now())
    on conflict (user_id) do update set id_name = excluded.id_name, address = excluded.address, phone = excluded.phone, method = excluded.method,
      bank_name = coalesce(excluded.bank_name, payout_profile_v1.bank_name), account_name = coalesce(excluded.account_name, payout_profile_v1.account_name),
      account_no = coalesce(excluded.account_no, payout_profile_v1.account_no), guardian = excluded.guardian,
      guardian_name = excluded.guardian_name, guardian_relation = excluded.guardian_relation, updated_at = now();
    return jsonb_build_object('ok', true, 'status', 'review', 'receipt_missing', '[]'::jsonb);
  end if;
  return jsonb_build_object('ok', true, 'status', i.doc_status, 'missing', to_jsonb(v_missing),
    'receipt_missing', to_jsonb(gt_private.payout_receipt_missing_v2(i)));
end $$;

/** v2: the signed receipt can be attached once the receipt data is complete (no need to wait for the ID-copy review). */
create or replace function public.gt_my_payout_receipt_v1(p_item uuid, p_path text) returns jsonb
 language plpgsql security definer set search_path = public, gt_private
as $$
declare i gt_private.payout_items_v1; v_uid uuid := auth.uid(); v_missing text[];
begin
  select * into i from gt_private.payout_items_v1 where id = p_item for update;
  if not found or v_uid is null or gt_private.payout_owner_v1(i) is distinct from v_uid then return jsonb_build_object('ok', false, 'error', 'NOT_YOURS'); end if;
  if i.cancelled_at is not null then return jsonb_build_object('ok', false, 'error', 'CANCELLED'); end if;
  if i.receipt_status = 'approved' then return jsonb_build_object('ok', false, 'error', 'LOCKED'); end if;
  v_missing := gt_private.payout_receipt_missing_v2(i);
  if cardinality(v_missing) > 0 then return jsonb_build_object('ok', false, 'error', 'MISSING', 'missing', to_jsonb(v_missing)); end if;
  if coalesce(p_path, '') !~ ('^' || v_uid::text || '/' || i.id::text || '/receipt-[0-9a-f-]{36}\.(jpg|png|webp|pdf)$') then return jsonb_build_object('ok', false, 'error', 'BAD_FILE'); end if;
  update gt_private.payout_items_v1 set signed_receipt_path = p_path, receipt_status = 'review', receipt_by_staff = false, receipt_note = null, updated_at = now() where id = i.id;
  return jsonb_build_object('ok', true);
end $$;

-- recipients still see a cancelled item (marked cancelled) so a number never silently disappears
-- (gt_my_payouts_v1 unchanged: it already returns every item; payout_json_v1 now carries cancelled_at)

-- ---------- ผู้จัด ----------
create or replace function public.gt_staff_payout_upsert_v1(p_id uuid, p_tournament uuid, p_kind text, p_user uuid, p_athlete uuid,
  p_label text, p_title text, p_detail text, p_amount numeric) returns jsonb
 language plpgsql security definer set search_path = public, gt_private
as $$
declare i gt_private.payout_items_v1; v_id uuid; v_no text; v_label text := left(nullif(btrim(coalesce(p_label, '')), ''), 160);
begin
  if p_amount is null or p_amount <= 0 or p_amount > 10000000 then return jsonb_build_object('ok', false, 'error', 'AMOUNT'); end if;
  if nullif(btrim(coalesce(p_title, '')), '') is null then return jsonb_build_object('ok', false, 'error', 'TITLE'); end if;
  if p_id is null then
    if not gt_private.can_manage_payouts_v1(p_tournament) then return jsonb_build_object('ok', false, 'error', 'NOT_ALLOWED'); end if;
    if p_kind not in ('referee', 'prize') then return jsonb_build_object('ok', false, 'error', 'KIND'); end if;
    if p_kind = 'referee' then
      if p_user is null or not exists (select 1 from gt_referee_access r where r.tournament_id = p_tournament and r.user_id = p_user and r.revoked_at is null) then
        return jsonb_build_object('ok', false, 'error', 'NOT_REFEREE'); end if;
      p_athlete := null;
    else
      if p_athlete is null or not exists (select 1 from gt_athletes a where a.id = p_athlete) then return jsonb_build_object('ok', false, 'error', 'NO_ATHLETE'); end if;
      p_user := null;
    end if;
    v_label := coalesce(v_label, (select a.full_name from gt_athletes a where a.id = p_athlete),
      (select e.display_name from gt_private.easy_accounts_v1 e where e.user_id = p_user), 'ผู้รับเงิน');
    v_no := gt_private.next_payout_doc_no_v2();
    insert into gt_private.payout_items_v1 (tournament_id, kind, recipient_user, athlete_id, recipient_label, title, detail, amount, doc_no, created_by)
    values (p_tournament, p_kind, p_user, p_athlete, v_label, left(btrim(p_title), 200), left(nullif(btrim(coalesce(p_detail, '')), ''), 500), round(p_amount, 2), v_no, auth.uid())
    returning id into v_id;
    return jsonb_build_object('ok', true, 'id', v_id, 'doc_no', v_no);
  end if;
  select * into i from gt_private.payout_items_v1 where id = p_id for update;
  if not found or not gt_private.can_manage_payouts_v1(i.tournament_id) then return jsonb_build_object('ok', false, 'error', 'NOT_ALLOWED'); end if;
  if i.cancelled_at is not null then return jsonb_build_object('ok', false, 'error', 'CANCELLED'); end if;
  if i.pay_status = 'paid' or i.receipt_status = 'approved' then return jsonb_build_object('ok', false, 'error', 'LOCKED'); end if;
  update gt_private.payout_items_v1 set title = left(btrim(p_title), 200), detail = left(nullif(btrim(coalesce(p_detail, '')), ''), 500),
    amount = round(p_amount, 2), recipient_label = coalesce(v_label, recipient_label),
    signed_receipt_path = case when amount is distinct from round(p_amount, 2) or title is distinct from left(btrim(p_title), 200) then null else signed_receipt_path end,
    receipt_status = case when amount is distinct from round(p_amount, 2) or title is distinct from left(btrim(p_title), 200) then 'none' else receipt_status end,
    updated_at = now()
  where id = i.id;
  return jsonb_build_object('ok', true, 'id', i.id, 'doc_no', i.doc_no);
end $$;

/** ยกเลิกรายการ: keeps the row and its number (never reused). Not possible once marked paid. */
create or replace function public.gt_staff_payout_cancel_v2(p_id uuid, p_reason text default null) returns jsonb
 language plpgsql security definer set search_path = public, gt_private
as $$
declare i gt_private.payout_items_v1;
begin
  select * into i from gt_private.payout_items_v1 where id = p_id for update;
  if not found or not gt_private.can_manage_payouts_v1(i.tournament_id) then return jsonb_build_object('ok', false, 'error', 'NOT_ALLOWED'); end if;
  if i.cancelled_at is not null then return jsonb_build_object('ok', true, 'already', true); end if;
  if i.pay_status = 'paid' then return jsonb_build_object('ok', false, 'error', 'LOCKED'); end if;
  update gt_private.payout_items_v1 set cancelled_at = now(), cancelled_by = auth.uid(),
    cancel_reason = left(nullif(btrim(coalesce(p_reason, '')), ''), 300), updated_at = now() where id = i.id;
  return jsonb_build_object('ok', true, 'doc_no', i.doc_no);
end $$;

-- the old "ลบรายการ" call now cancels (the number stays used)
create or replace function public.gt_staff_payout_delete_v1(p_id uuid) returns jsonb
 language sql security definer set search_path = public, gt_private
as $$ select public.gt_staff_payout_cancel_v2(p_id, null) $$;

create or replace function public.gt_staff_payout_event_get_v2(p_tournament uuid) returns jsonb
 language plpgsql stable security definer set search_path = public, gt_private
as $$
begin
  if not gt_private.can_manage_payouts_v1(p_tournament) then return jsonb_build_object('ok', false, 'error', 'NOT_ALLOWED'); end if;
  return (select jsonb_build_object('ok', true, 'tournament_id', t.id, 'title', t.title, 'event_date', t.event_date, 'organizer_name', o.name,
      'payer_name', s.payer_name, 'payer_detail', s.payer_detail, 'payer_signer', s.payer_signer,
      'receive_date', s.receive_date, 'work_date', s.work_date)
    from gt_tournaments t left join gt_organizers o on o.id = t.organizer_id left join gt_private.payout_event_v2 s on s.tournament_id = t.id
    where t.id = p_tournament);
end $$;

create or replace function public.gt_staff_payout_event_save_v2(p_tournament uuid, p_payer_name text, p_payer_detail text, p_payer_signer text,
  p_receive_date date, p_work_date date) returns jsonb
 language plpgsql security definer set search_path = public, gt_private
as $$
begin
  if not gt_private.can_manage_payouts_v1(p_tournament) then return jsonb_build_object('ok', false, 'error', 'NOT_ALLOWED'); end if;
  insert into gt_private.payout_event_v2 (tournament_id, payer_name, payer_detail, payer_signer, receive_date, work_date, updated_by, updated_at)
  values (p_tournament, left(nullif(btrim(coalesce(p_payer_name, '')), ''), 160), left(nullif(btrim(coalesce(p_payer_detail, '')), ''), 300),
    left(nullif(btrim(coalesce(p_payer_signer, '')), ''), 160), p_receive_date, p_work_date, auth.uid(), now())
  on conflict (tournament_id) do update set payer_name = excluded.payer_name, payer_detail = excluded.payer_detail, payer_signer = excluded.payer_signer,
    receive_date = excluded.receive_date, work_date = excluded.work_date, updated_by = excluded.updated_by, updated_at = now();
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.gt_staff_payout_cancel_v2(uuid, text), public.gt_staff_payout_event_get_v2(uuid),
  public.gt_staff_payout_event_save_v2(uuid, text, text, text, date, date) from public, anon;
grant execute on function public.gt_staff_payout_cancel_v2(uuid, text), public.gt_staff_payout_event_get_v2(uuid),
  public.gt_staff_payout_event_save_v2(uuid, text, text, text, date, date) to authenticated;
revoke all on function gt_private.payout_receipt_missing_v2(gt_private.payout_items_v1), gt_private.payout_items_guard_v2() from public, anon, authenticated;
