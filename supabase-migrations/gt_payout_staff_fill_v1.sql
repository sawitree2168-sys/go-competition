-- เอกสารการรับเงิน: แอดมิน/ผู้จัดกรอกข้อมูลและแนบหลักฐานแทนผู้รับ (8 Dec 2026)
-- ใช้เมื่อกรรมการ / นักกีฬา / สต๊าฟ ส่งหลักฐานมาทางส่วนตัว (ไลน์ ฯลฯ) แทนการกรอกเองในเว็บ
-- • กรอกชื่อตามบัตร ที่อยู่ เบอร์ วิธีรับเงิน บัญชี ผู้ปกครองรับแทน + แนบสำเนาบัตร + แนบใบรับเงินที่ลงนาม ทำทีละอย่างได้ (บันทึกบางส่วนได้)
-- • ข้อมูลครบ + มีสำเนาบัตร → เอกสาร "ผ่านการตรวจ" ทันที (ผู้จัดเป็นคนตรวจเอง) · ใบรับเงินที่แนบ → "ผ่านการตรวจ" (เหมือนแนบใบที่เซ็นหน้างาน)
-- • แก้ข้อมูลผู้รับหลังมีใบรับเงินที่แนบไว้ และไม่ได้แนบใบใหม่มาด้วย → ใบเดิมถูกยกเลิก (ต้องตรงกับข้อมูลที่พิมพ์)
-- • ไม่เปลี่ยนสถานะการจ่ายเงิน · ไฟล์อยู่ bucket ส่วนตัวเดิม (staff/{item}/uuid.ext) · สิทธิ์ = ทีมผู้จัดของงาน + แอดมินระบบ (เหมือนเดิม)

alter table gt_private.payout_items_v1 add column if not exists filled_by uuid;
alter table gt_private.payout_items_v1 add column if not exists filled_at timestamptz;

create or replace function public.gt_staff_payout_fill_v1(p_id uuid, p_data jsonb, p_id_copy text default null, p_receipt text default null) returns jsonb
 language plpgsql security definer set search_path = public, gt_private
as $$
declare i gt_private.payout_items_v1; v_old gt_private.payout_items_v1; d jsonb := p_data; v_method text; v_guard boolean;
  v_file text := '^staff/' || p_id::text || '/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$'; v_missing text[]; v_owner uuid;
begin
  select * into i from gt_private.payout_items_v1 where id = p_id for update;
  if not found or not gt_private.can_manage_payouts_v1(i.tournament_id) then return jsonb_build_object('ok', false, 'error', 'NOT_ALLOWED'); end if;
  if i.cancelled_at is not null then return jsonb_build_object('ok', false, 'error', 'CANCELLED'); end if;
  if p_id_copy is not null and p_id_copy !~ v_file then return jsonb_build_object('ok', false, 'error', 'BAD_FILE'); end if;
  if p_receipt is not null and p_receipt !~ v_file then return jsonb_build_object('ok', false, 'error', 'BAD_FILE'); end if;
  v_old := i;

  if d is not null then
    v_method := nullif(d->>'method', ''); if v_method is not null and v_method not in ('cash', 'transfer') then v_method := null; end if;
    v_guard := coalesce((d->>'guardian')::boolean, false);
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
      guardian_relation = case when v_guard then left(nullif(btrim(d->>'guardian_relation'), ''), 60) end
    where id = i.id returning * into i;
  end if;

  if p_id_copy is not null then
    update gt_private.payout_items_v1 set id_copy_path = p_id_copy where id = i.id returning * into i;
  end if;

  -- changed recipient data voids an older signed receipt unless a new one comes with this save
  if p_receipt is null and v_old.signed_receipt_path is not null
     and (i.id_name, i.address, i.phone, i.method, i.bank_name, i.account_name, i.account_no, i.guardian, i.guardian_name)
       is distinct from (v_old.id_name, v_old.address, v_old.phone, v_old.method, v_old.bank_name, v_old.account_name, v_old.account_no, v_old.guardian, v_old.guardian_name) then
    update gt_private.payout_items_v1 set signed_receipt_path = null, receipt_status = 'none', receipt_by_staff = false,
      receipt_note = 'ข้อมูลผู้รับเปลี่ยน ต้องพิมพ์ใบรับเงินใหม่ ลงนาม แล้วแนบอีกครั้ง' where id = i.id returning * into i;
  end if;

  if p_receipt is not null then
    update gt_private.payout_items_v1 set signed_receipt_path = p_receipt, receipt_status = 'approved', receipt_by_staff = true, receipt_note = null,
      receipt_reviewed_at = now() where id = i.id returning * into i;
  end if;

  v_missing := gt_private.payout_receipt_missing_v2(i);
  if i.id_copy_path is null then v_missing := array_append(v_missing, 'id_copy'); end if;
  if cardinality(v_missing) = 0 then
    update gt_private.payout_items_v1 set doc_status = 'approved', doc_note = null, fix_fields = '{}', submitted_at = coalesce(submitted_at, now()),
      doc_reviewed_by = auth.uid(), doc_reviewed_at = now() where id = i.id returning * into i;
    -- remember for the recipient's next event (never the ID copy)
    v_owner := gt_private.payout_owner_v1(i);
    if v_owner is not null then
      insert into gt_private.payout_profile_v1 (user_id, id_name, address, phone, method, bank_name, account_name, account_no, guardian, guardian_name, guardian_relation, updated_at)
      values (v_owner, i.id_name, i.address, i.phone, i.method, i.bank_name, i.account_name, i.account_no, i.guardian, i.guardian_name, i.guardian_relation, now())
      on conflict (user_id) do update set id_name = excluded.id_name, address = excluded.address, phone = excluded.phone, method = excluded.method,
        bank_name = coalesce(excluded.bank_name, payout_profile_v1.bank_name), account_name = coalesce(excluded.account_name, payout_profile_v1.account_name),
        account_no = coalesce(excluded.account_no, payout_profile_v1.account_no), guardian = excluded.guardian,
        guardian_name = excluded.guardian_name, guardian_relation = excluded.guardian_relation, updated_at = now();
    end if;
  elsif i.doc_status = 'approved' then
    -- staff removed something required: back to incomplete rather than a false "approved"
    update gt_private.payout_items_v1 set doc_status = 'incomplete' where id = i.id returning * into i;
  end if;

  update gt_private.payout_items_v1 set filled_by = auth.uid(), filled_at = now(), updated_at = now() where id = i.id returning * into i;
  return jsonb_build_object('ok', true, 'doc_status', i.doc_status, 'receipt_status', i.receipt_status, 'missing', to_jsonb(v_missing));
end $$;

revoke all on function public.gt_staff_payout_fill_v1(uuid, jsonb, text, text) from public, anon;
grant execute on function public.gt_staff_payout_fill_v1(uuid, jsonb, text, text) to authenticated;

-- payout_json_v1: same as gt_payout_prize_transfer_v1 + 'filled_by_staff' / 'filled_at'
create or replace function gt_private.payout_json_v1(i gt_private.payout_items_v1, p_staff boolean) returns jsonb
 language sql stable security definer set search_path = public, gt_private
as $$
  with pz as (
    select st.paid_at, st.paid_amount, st.slip_path
    from gt_prize_status_v1 st join gt_divisions d on d.id = st.division_id
    where i.kind = 'prize' and i.athlete_id is not null and i.pay_status = 'unpaid'
      and st.athlete_id = i.athlete_id and d.tournament_id = i.tournament_id and st.paid_at is not null
    order by st.paid_at desc limit 1)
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
    'prize_transfer', case when pz.paid_at is not null then jsonb_build_object('paid_at', pz.paid_at,
      'paid_on', (pz.paid_at at time zone 'Asia/Bangkok')::date, 'paid_amount', pz.paid_amount, 'slip_path', pz.slip_path) end,
    'go_id', (select a.go_id from gt_athletes a where a.id = i.athlete_id),
    'has_account', gt_private.payout_owner_v1(i) is not null,
    'payer_name', coalesce(nullif(s.payer_name, ''), o.name, 'ผู้จัดการแข่งขัน'), 'payer_detail', s.payer_detail, 'payer_signer', s.payer_signer,
    'receive_date', s.receive_date, 'work_date', coalesce(s.work_date, t.event_date),
    'receipt_missing', to_jsonb(gt_private.payout_receipt_missing_v2(i)),
    'cancelled_at', i.cancelled_at, 'cancel_reason', i.cancel_reason)
    || jsonb_build_object('filled_by_staff', i.filled_by is not null, 'filled_at', i.filled_at)
  from gt_tournaments t
  left join gt_organizers o on o.id = t.organizer_id
  left join gt_private.payout_event_v2 s on s.tournament_id = t.id
  left join pz on true
  where t.id = i.tournament_id
$$;
revoke all on function gt_private.payout_json_v1(gt_private.payout_items_v1, boolean) from public, anon, authenticated;
