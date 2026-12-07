-- เอกสารการรับเงิน: ดึง "โอนแล้ว + สลิป" จากหน้า รางวัล / โอนเงิน (gt_prize_status_v1) มาแสดงในรายการเงินรางวัล
-- ไม่เพิ่ม/แก้ข้อมูลใด ๆ — อ่านอย่างเดียว · เพิ่มคีย์ prize_transfer {paid_at, paid_on, paid_amount, slip_path} (null = ยังไม่โอนที่หน้ารางวัล)
-- หน้าเว็บ (components/payout/bits.tsx withPrizeTransfer) ใช้ของเอกสารการรับเงินก่อน ถ้าบันทึกจ่ายที่นั่นแล้ว
create or replace function gt_private.payout_json_v1(i gt_private.payout_items_v1, p_staff boolean)
 returns jsonb language sql stable security definer set search_path = public, gt_private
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
  from gt_tournaments t
  left join gt_organizers o on o.id = t.organizer_id
  left join gt_private.payout_event_v2 s on s.tournament_id = t.id
  left join pz on true
  where t.id = i.tournament_id
$$;
revoke all on function gt_private.payout_json_v1(gt_private.payout_items_v1, boolean) from public, anon, authenticated;
