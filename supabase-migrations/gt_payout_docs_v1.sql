-- เอกสารการรับเงิน (2 Dec 2026): ค่าตอบแทนกรรมการ + เงินรางวัลนักกีฬา
-- • ผู้จัดสร้างรายการรับเงิน (ชื่องาน ประเภท จำนวน รายละเอียด) ผูกกับบัญชีผู้รับด้วยรหัสอ้างอิง (user id ของกรรมการ / athlete id ของนักกีฬา)
-- • ผู้รับกรอกข้อมูลตามบัตรประชาชน ที่อยู่ เบอร์ วิธีรับเงิน บัญชี ผู้ปกครองรับแทน + แนบสำเนาบัตรที่ลงนาม → รอผู้จัดตรวจ
-- • สถานะแยก 3 ชุด: เอกสาร / ใบรับเงินที่ลงนาม / การจ่ายเงิน · "บันทึกว่าจ่ายแล้ว" เป็นการบันทึกเท่านั้น
-- • ไฟล์อยู่ใน bucket ส่วนตัว gt-payout-docs · เปิดได้เฉพาะเจ้าของ และผู้จัด (สมาชิกทีมผู้จัดของงานนั้น) / แอดมินระบบ · ไม่มีลิงก์สาธารณะ
--   (แอดมินจับคู่ประจำงานและสถาบันไม่เห็น)

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('gt-payout-docs', 'gt-payout-docs', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create sequence if not exists gt_private.payout_doc_seq_v1;

create table if not exists gt_private.payout_items_v1 (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.gt_tournaments(id) on delete cascade,
  kind text not null check (kind in ('referee', 'prize')),
  recipient_user uuid references auth.users(id) on delete set null,
  athlete_id uuid references public.gt_athletes(id) on delete set null,
  recipient_label text not null,
  title text not null,
  detail text,
  amount numeric(12, 2) not null check (amount > 0 and amount <= 10000000),
  doc_no text not null unique,
  -- what the recipient fills in (frozen per item)
  id_name text, address text, phone text,
  method text check (method in ('cash', 'transfer')),
  bank_name text, account_name text, account_no text,
  guardian boolean not null default false, guardian_name text, guardian_relation text,
  id_copy_path text,
  submitted_at timestamptz,
  -- statuses
  doc_status text not null default 'incomplete' check (doc_status in ('incomplete', 'review', 'fix', 'approved')),
  doc_note text, fix_fields text[] not null default '{}',
  doc_reviewed_by uuid, doc_reviewed_at timestamptz,
  receipt_status text not null default 'none' check (receipt_status in ('none', 'review', 'approved')),
  receipt_note text, signed_receipt_path text, receipt_by_staff boolean not null default false, receipt_reviewed_at timestamptz,
  pay_status text not null default 'unpaid' check (pay_status in ('unpaid', 'paid')),
  paid_on date, paid_amount numeric(12, 2), paid_method text check (paid_method in ('cash', 'transfer')), transfer_proof_path text,
  paid_recorded_by uuid, paid_recorded_at timestamptz,
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (recipient_user is not null or athlete_id is not null)
);
create index if not exists payout_items_t_v1 on gt_private.payout_items_v1 (tournament_id);
create index if not exists payout_items_u_v1 on gt_private.payout_items_v1 (recipient_user);
create index if not exists payout_items_a_v1 on gt_private.payout_items_v1 (athlete_id);
alter table gt_private.payout_items_v1 enable row level security;

-- remembered answers (so the next event is pre-filled); never the ID copy
create table if not exists gt_private.payout_profile_v1 (
  user_id uuid primary key references auth.users(id) on delete cascade,
  id_name text, address text, phone text, method text, bank_name text, account_name text, account_no text,
  guardian boolean not null default false, guardian_name text, guardian_relation text,
  updated_at timestamptz not null default now()
);
alter table gt_private.payout_profile_v1 enable row level security;

-- ---------- helpers ----------
create or replace function gt_private.payout_owner_v1(i gt_private.payout_items_v1) returns uuid
 language sql stable security definer set search_path = public, gt_private
as $$ select coalesce(i.recipient_user, (select a.claimed_by from gt_athletes a where a.id = i.athlete_id)) $$;

-- organiser team of that event (or platform admin) — not per-event pairing admins
create or replace function gt_private.can_manage_payouts_v1(p_tournament uuid) returns boolean
 language sql stable security definer set search_path = public
as $$
  select auth.uid() is not null and (gt_is_platform_admin_v1()
    or exists (select 1 from gt_tournaments t join gt_organizers o on o.id = t.organizer_id and o.status = 'active'
               join gt_organizer_members m on m.organizer_id = o.id and m.user_id = auth.uid() and m.active where t.id = p_tournament))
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
    'has_account', gt_private.payout_owner_v1(i) is not null)
  from gt_tournaments t where t.id = i.tournament_id
$$;

-- ---------- ผู้รับ ----------
create or replace function public.gt_my_payouts_v1() returns jsonb
 language plpgsql stable security definer set search_path = public, gt_private
as $$
declare v_uid uuid := auth.uid(); v_prefill jsonb; a gt_athletes;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'error', 'SIGNED_OUT'); end if;
  select * into a from gt_athletes where claimed_by = v_uid limit 1;
  select to_jsonb(p) - 'user_id' - 'updated_at' into v_prefill from gt_private.payout_profile_v1 p where p.user_id = v_uid;
  if v_prefill is null then
    -- first time: what the site already knows (athlete name, prize-payout bank account, recovery phone)
    v_prefill := jsonb_strip_nulls(jsonb_build_object(
      'id_name', coalesce(a.full_name, (select e.display_name from gt_private.easy_accounts_v1 e where e.user_id = v_uid)),
      'phone', (select e.recovery_phone from gt_private.easy_accounts_v1 e where e.user_id = v_uid),
      'bank_name', (select p.bank_name from gt_private.athlete_payout_v1 p where p.athlete_id = a.id),
      'account_name', (select p.account_name from gt_private.athlete_payout_v1 p where p.athlete_id = a.id),
      'account_no', (select p.account_no from gt_private.athlete_payout_v1 p where p.athlete_id = a.id)));
  end if;
  return jsonb_build_object('ok', true, 'uid', v_uid, 'prefill', coalesce(v_prefill, '{}'::jsonb),
    'items', coalesce((select jsonb_agg(gt_private.payout_json_v1(i, false) order by i.created_at desc)
      from gt_private.payout_items_v1 i where i.recipient_user = v_uid or (i.athlete_id is not null and i.athlete_id = a.id)), '[]'::jsonb));
end $$;

/** Save (p_submit=false: draft) or send for review (p_submit=true). Not possible once the documents are approved. */
create or replace function public.gt_my_payout_save_v1(p_item uuid, p_data jsonb, p_submit boolean default false) returns jsonb
 language plpgsql security definer set search_path = public, gt_private
as $$
declare i gt_private.payout_items_v1; v_uid uuid := auth.uid(); d jsonb := coalesce(p_data, '{}'::jsonb);
  v_method text; v_guard boolean; v_copy text; v_missing text[] := '{}';
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'error', 'SIGNED_OUT'); end if;
  select * into i from gt_private.payout_items_v1 where id = p_item for update;
  if not found or gt_private.payout_owner_v1(i) is distinct from v_uid then return jsonb_build_object('ok', false, 'error', 'NOT_YOURS'); end if;
  if i.doc_status = 'approved' then return jsonb_build_object('ok', false, 'error', 'LOCKED'); end if;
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
  if i.id_name is null then v_missing := array_append(v_missing, 'id_name'); end if;
  if i.address is null then v_missing := array_append(v_missing, 'address'); end if;
  if i.phone is null or length(i.phone) < 9 then v_missing := array_append(v_missing, 'phone'); end if;
  if i.method is null then v_missing := array_append(v_missing, 'method'); end if;
  if i.method = 'transfer' and (i.bank_name is null or i.account_name is null or i.account_no is null or length(regexp_replace(i.account_no, '\D', '', 'g')) < 10) then v_missing := array_append(v_missing, 'bank'); end if;
  if i.guardian and (i.guardian_name is null or i.guardian_relation is null) then v_missing := array_append(v_missing, 'guardian'); end if;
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
    return jsonb_build_object('ok', true, 'status', 'review');
  end if;
  return jsonb_build_object('ok', true, 'status', i.doc_status, 'missing', to_jsonb(v_missing));
end $$;

/** Recipient attaches the receipt they signed (only after the organiser approved the documents). */
create or replace function public.gt_my_payout_receipt_v1(p_item uuid, p_path text) returns jsonb
 language plpgsql security definer set search_path = public, gt_private
as $$
declare i gt_private.payout_items_v1; v_uid uuid := auth.uid();
begin
  select * into i from gt_private.payout_items_v1 where id = p_item for update;
  if not found or gt_private.payout_owner_v1(i) is distinct from v_uid then return jsonb_build_object('ok', false, 'error', 'NOT_YOURS'); end if;
  if i.doc_status <> 'approved' then return jsonb_build_object('ok', false, 'error', 'DOC_NOT_APPROVED'); end if;
  if i.receipt_status = 'approved' then return jsonb_build_object('ok', false, 'error', 'LOCKED'); end if;
  if coalesce(p_path, '') !~ ('^' || v_uid::text || '/' || i.id::text || '/receipt-[0-9a-f-]{36}\.(jpg|png|webp|pdf)$') then return jsonb_build_object('ok', false, 'error', 'BAD_FILE'); end if;
  update gt_private.payout_items_v1 set signed_receipt_path = p_path, receipt_status = 'review', receipt_by_staff = false, receipt_note = null, updated_at = now() where id = i.id;
  return jsonb_build_object('ok', true);
end $$;

-- ---------- ผู้จัด ----------
create or replace function public.gt_staff_payout_events_v1() returns jsonb
 language sql stable security definer set search_path = public, gt_private
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'title', t.title, 'event_date', t.event_date) order by t.event_date desc nulls last), '[]'::jsonb)
  from gt_tournaments t where gt_private.can_manage_payouts_v1(t.id)
$$;

/** People who can be paid for this event: its referees with an account, and prize winners with cash. */
create or replace function public.gt_staff_payout_candidates_v1(p_tournament uuid) returns jsonb
 language plpgsql stable security definer set search_path = public, gt_private
as $$
begin
  if not gt_private.can_manage_payouts_v1(p_tournament) then return jsonb_build_object('ok', false, 'error', 'NOT_ALLOWED'); end if;
  return jsonb_build_object('ok', true,
    'referees', coalesce((select jsonb_agg(x order by x->>'name') from (
      select distinct on (r.user_id) jsonb_build_object('user_id', r.user_id,
        'name', coalesce((select a.full_name from gt_athletes a where a.claimed_by = r.user_id limit 1), (select e.display_name from gt_private.easy_accounts_v1 e where e.user_id = r.user_id), r.referee_name)) x
      from gt_referee_access r where r.tournament_id = p_tournament and r.user_id is not null and r.revoked_at is null) q), '[]'::jsonb),
    'winners', coalesce((select jsonb_agg(jsonb_build_object('athlete_id', w.athlete_id, 'name', coalesce(a.full_name, w.name), 'go_id', a.go_id,
        'division', w.division, 'pool', w.pool, 'place', w.place, 'cash', w.cash, 'has_account', a.claimed_by is not null) order by w.division, w.pool nulls first, w.place)
      from gt_private.prize_winners_v1(p_tournament) w left join gt_athletes a on a.id = w.athlete_id where w.cash > 0), '[]'::jsonb),
    'title', (select title from gt_tournaments where id = p_tournament));
end $$;

/** Create (p_id null) or edit an item. Edits are refused once paid or once the signed receipt is approved. */
create or replace function public.gt_staff_payout_upsert_v1(p_id uuid, p_tournament uuid, p_kind text, p_user uuid, p_athlete uuid,
  p_label text, p_title text, p_detail text, p_amount numeric) returns jsonb
 language plpgsql security definer set search_path = public, gt_private
as $$
declare i gt_private.payout_items_v1; v_id uuid; v_label text := left(nullif(btrim(coalesce(p_label, '')), ''), 160);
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
    insert into gt_private.payout_items_v1 (tournament_id, kind, recipient_user, athlete_id, recipient_label, title, detail, amount, doc_no, created_by)
    values (p_tournament, p_kind, p_user, p_athlete, v_label, left(btrim(p_title), 200), left(nullif(btrim(coalesce(p_detail, '')), ''), 500), round(p_amount, 2),
      'PAY-' || (extract(year from now() at time zone 'Asia/Bangkok')::int + 543) || '-' || lpad(nextval('gt_private.payout_doc_seq_v1')::text, 5, '0'), auth.uid())
    returning id into v_id;
    return jsonb_build_object('ok', true, 'id', v_id);
  end if;
  select * into i from gt_private.payout_items_v1 where id = p_id for update;
  if not found or not gt_private.can_manage_payouts_v1(i.tournament_id) then return jsonb_build_object('ok', false, 'error', 'NOT_ALLOWED'); end if;
  if i.pay_status = 'paid' or i.receipt_status = 'approved' then return jsonb_build_object('ok', false, 'error', 'LOCKED'); end if;
  update gt_private.payout_items_v1 set title = left(btrim(p_title), 200), detail = left(nullif(btrim(coalesce(p_detail, '')), ''), 500),
    amount = round(p_amount, 2), recipient_label = coalesce(v_label, recipient_label),
    -- a signed receipt no longer matches changed figures
    signed_receipt_path = case when amount is distinct from round(p_amount, 2) or title is distinct from left(btrim(p_title), 200) then null else signed_receipt_path end,
    receipt_status = case when amount is distinct from round(p_amount, 2) or title is distinct from left(btrim(p_title), 200) then 'none' else receipt_status end,
    updated_at = now()
  where id = i.id;
  return jsonb_build_object('ok', true, 'id', i.id);
end $$;

create or replace function public.gt_staff_payout_delete_v1(p_id uuid) returns jsonb
 language plpgsql security definer set search_path = public, gt_private
as $$
declare i gt_private.payout_items_v1;
begin
  select * into i from gt_private.payout_items_v1 where id = p_id for update;
  if not found or not gt_private.can_manage_payouts_v1(i.tournament_id) then return jsonb_build_object('ok', false, 'error', 'NOT_ALLOWED'); end if;
  if i.pay_status = 'paid' or i.signed_receipt_path is not null then return jsonb_build_object('ok', false, 'error', 'LOCKED'); end if;
  delete from gt_private.payout_items_v1 where id = i.id;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.gt_staff_payouts_v1(p_tournament uuid default null) returns jsonb
 language sql stable security definer set search_path = public, gt_private
as $$
  select jsonb_build_object('ok', true, 'items', coalesce(jsonb_agg(gt_private.payout_json_v1(i, true) order by t.event_date desc nulls last, i.kind, i.recipient_label), '[]'::jsonb))
  from gt_private.payout_items_v1 i join gt_tournaments t on t.id = i.tournament_id
  where (p_tournament is null or i.tournament_id = p_tournament) and gt_private.can_manage_payouts_v1(i.tournament_id)
$$;

/** p_target 'doc' | 'receipt'. Returning for a fix needs a reason; p_fields says which parts (doc only). */
create or replace function public.gt_staff_payout_review_v1(p_id uuid, p_target text, p_approve boolean, p_note text default null, p_fields text[] default '{}') returns jsonb
 language plpgsql security definer set search_path = public, gt_private
as $$
declare i gt_private.payout_items_v1; v_note text := left(nullif(btrim(coalesce(p_note, '')), ''), 500);
begin
  select * into i from gt_private.payout_items_v1 where id = p_id for update;
  if not found or not gt_private.can_manage_payouts_v1(i.tournament_id) then return jsonb_build_object('ok', false, 'error', 'NOT_ALLOWED'); end if;
  if not p_approve and v_note is null then return jsonb_build_object('ok', false, 'error', 'NEED_REASON'); end if;
  if p_target = 'doc' then
    if i.doc_status not in ('review', 'approved', 'fix') then return jsonb_build_object('ok', false, 'error', 'NOT_SUBMITTED'); end if;
    if not p_approve and i.receipt_status = 'approved' then return jsonb_build_object('ok', false, 'error', 'LOCKED'); end if;
    update gt_private.payout_items_v1 set doc_status = case when p_approve then 'approved' else 'fix' end, doc_note = case when p_approve then null else v_note end,
      fix_fields = case when p_approve then '{}' else coalesce((select array_agg(f) from unnest(p_fields) f
        where f in ('id_name', 'address', 'phone', 'method', 'bank', 'guardian', 'id_copy', 'other')), '{other}') end,
      doc_reviewed_by = auth.uid(), doc_reviewed_at = now(), updated_at = now() where id = i.id;
  elsif p_target = 'receipt' then
    if i.signed_receipt_path is null then return jsonb_build_object('ok', false, 'error', 'NO_RECEIPT'); end if;
    update gt_private.payout_items_v1 set receipt_status = case when p_approve then 'approved' else 'none' end,
      receipt_note = case when p_approve then null else v_note end,
      signed_receipt_path = case when p_approve then signed_receipt_path end, receipt_reviewed_at = now(), updated_at = now() where id = i.id;
  else return jsonb_build_object('ok', false, 'error', 'TARGET'); end if;
  return jsonb_build_object('ok', true);
end $$;

/** Organiser attaches a receipt the recipient signed in person (printed at the venue) — counts as checked. */
create or replace function public.gt_staff_payout_receipt_v1(p_id uuid, p_path text) returns jsonb
 language plpgsql security definer set search_path = public, gt_private
as $$
declare i gt_private.payout_items_v1;
begin
  select * into i from gt_private.payout_items_v1 where id = p_id for update;
  if not found or not gt_private.can_manage_payouts_v1(i.tournament_id) then return jsonb_build_object('ok', false, 'error', 'NOT_ALLOWED'); end if;
  if coalesce(p_path, '') !~ ('^staff/' || i.id::text || '/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$') then return jsonb_build_object('ok', false, 'error', 'BAD_FILE'); end if;
  update gt_private.payout_items_v1 set signed_receipt_path = p_path, receipt_status = 'approved', receipt_by_staff = true, receipt_note = null,
    receipt_reviewed_at = now(), updated_at = now() where id = i.id;
  return jsonb_build_object('ok', true);
end $$;

/** "บันทึกว่าจ่ายแล้ว" — a record only, never a transfer instruction. p_paid=false undoes it. */
create or replace function public.gt_staff_payout_paid_v1(p_id uuid, p_paid boolean, p_date date default null, p_amount numeric default null,
  p_method text default null, p_proof text default null) returns jsonb
 language plpgsql security definer set search_path = public, gt_private
as $$
declare i gt_private.payout_items_v1;
begin
  select * into i from gt_private.payout_items_v1 where id = p_id for update;
  if not found or not gt_private.can_manage_payouts_v1(i.tournament_id) then return jsonb_build_object('ok', false, 'error', 'NOT_ALLOWED'); end if;
  if not p_paid then
    update gt_private.payout_items_v1 set pay_status = 'unpaid', paid_on = null, paid_amount = null, paid_method = null, transfer_proof_path = null,
      paid_recorded_by = auth.uid(), paid_recorded_at = now(), updated_at = now() where id = i.id;
    return jsonb_build_object('ok', true);
  end if;
  if p_date is null or p_amount is null or p_amount <= 0 then return jsonb_build_object('ok', false, 'error', 'NEED_DATE_AMOUNT'); end if;
  if p_method not in ('cash', 'transfer') then return jsonb_build_object('ok', false, 'error', 'METHOD'); end if;
  if p_proof is not null and p_proof !~ ('^staff/' || i.id::text || '/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$') then return jsonb_build_object('ok', false, 'error', 'BAD_FILE'); end if;
  update gt_private.payout_items_v1 set pay_status = 'paid', paid_on = p_date, paid_amount = round(p_amount, 2), paid_method = p_method,
    transfer_proof_path = coalesce(p_proof, transfer_proof_path), paid_recorded_by = auth.uid(), paid_recorded_at = now(), updated_at = now() where id = i.id;
  return jsonb_build_object('ok', true);
end $$;

-- ---------- files ----------
create or replace function public.gt_can_view_payout_file_v1(p_name text) returns boolean
 language sql stable security definer set search_path = public, gt_private
as $$
  select auth.uid() is not null and (
    split_part(p_name, '/', 1) = auth.uid()::text   -- my own upload (preview before sending)
    or exists (select 1 from gt_private.payout_items_v1 i
               where p_name in (i.id_copy_path, i.signed_receipt_path, i.transfer_proof_path)
                 and (gt_private.payout_owner_v1(i) = auth.uid() or gt_private.can_manage_payouts_v1(i.tournament_id))))
$$;

create or replace function public.gt_can_upload_payout_file_v1(p_name text) returns boolean
 language sql stable security definer set search_path = public, gt_private
as $$
  select auth.uid() is not null and (
    (p_name ~ ('^' || auth.uid()::text || '/[0-9a-f-]{36}/(id|receipt)-[0-9a-f-]{36}\.(jpg|png|webp|pdf)$')
      and exists (select 1 from gt_private.payout_items_v1 i where i.id::text = split_part(p_name, '/', 2) and gt_private.payout_owner_v1(i) = auth.uid()))
    or (p_name ~ '^staff/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$'
      and exists (select 1 from gt_private.payout_items_v1 i where i.id::text = split_part(p_name, '/', 2) and gt_private.can_manage_payouts_v1(i.tournament_id))))
$$;

drop policy if exists gt_payout_docs_read_v1 on storage.objects;
create policy gt_payout_docs_read_v1 on storage.objects for select to authenticated
  using (bucket_id = 'gt-payout-docs' and public.gt_can_view_payout_file_v1(name));
drop policy if exists gt_payout_docs_upload_v1 on storage.objects;
create policy gt_payout_docs_upload_v1 on storage.objects for insert to authenticated
  with check (bucket_id = 'gt-payout-docs' and public.gt_can_upload_payout_file_v1(name));

revoke all on function public.gt_my_payouts_v1(), public.gt_my_payout_save_v1(uuid, jsonb, boolean), public.gt_my_payout_receipt_v1(uuid, text),
  public.gt_staff_payout_events_v1(), public.gt_staff_payout_candidates_v1(uuid),
  public.gt_staff_payout_upsert_v1(uuid, uuid, text, uuid, uuid, text, text, text, numeric), public.gt_staff_payout_delete_v1(uuid),
  public.gt_staff_payouts_v1(uuid), public.gt_staff_payout_review_v1(uuid, text, boolean, text, text[]), public.gt_staff_payout_receipt_v1(uuid, text),
  public.gt_staff_payout_paid_v1(uuid, boolean, date, numeric, text, text), public.gt_can_view_payout_file_v1(text), public.gt_can_upload_payout_file_v1(text) from public, anon;
grant execute on function public.gt_my_payouts_v1(), public.gt_my_payout_save_v1(uuid, jsonb, boolean), public.gt_my_payout_receipt_v1(uuid, text),
  public.gt_staff_payout_events_v1(), public.gt_staff_payout_candidates_v1(uuid),
  public.gt_staff_payout_upsert_v1(uuid, uuid, text, uuid, uuid, text, text, text, numeric), public.gt_staff_payout_delete_v1(uuid),
  public.gt_staff_payouts_v1(uuid), public.gt_staff_payout_review_v1(uuid, text, boolean, text, text[]), public.gt_staff_payout_receipt_v1(uuid, text),
  public.gt_staff_payout_paid_v1(uuid, boolean, date, numeric, text, text), public.gt_can_view_payout_file_v1(text), public.gt_can_upload_payout_file_v1(text) to authenticated;
revoke all on function gt_private.payout_owner_v1(gt_private.payout_items_v1), gt_private.can_manage_payouts_v1(uuid),
  gt_private.payout_json_v1(gt_private.payout_items_v1, boolean) from public, anon, authenticated;
