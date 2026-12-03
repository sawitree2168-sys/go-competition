-- สรุปรายรับ–ค่าใช้จ่าย v2: ค่าสมัครดึงจากรายชื่อผู้สมัครล่าสุด
-- แหล่งเดียวกับหน้า "รายชื่อนักกีฬา": ชีตผู้จัด (gt_public_entrants ซิงก์จาก Google Form) + สมัครผ่านเว็บที่ไม่ซ้ำชื่อ
-- ถ้างานไม่มีชีต ใช้ gt_registrations ตามเดิม · ผู้ถอนตัวที่ชำระแล้ว (ไม่อยู่ในชีต) แยกเป็นบรรทัดของตัวเอง

create or replace function gt_private.div_key_v1(p_name text) returns text
language sql immutable as $$
  select case
    when c ~ '(friendship|เฟรนชิพ)' and c ~ '13[x×]13' then 'friendship:13x13'
    when c ~ '(friendship|เฟรนชิพ)' and c ~ '9[x×]9' then 'friendship:9x9'
    when c ~ '(kyu|คิว)' and c ~ '(1-2|3-4|5-6|7-8|9-12)' then 'kyu:' || substring(c from '(9-12|1-2|3-4|5-6|7-8)')
    else c end
  from (select regexp_replace(translate(lower(coalesce(p_name, '')), '–—−', '---'), '\s+', '', 'g') c) x
$$;

create or replace function gt_private.finance_entrants_v1(p_tournament uuid)
returns table(division_id uuid, name text, fee numeric, st text, label text)
language sql stable security definer set search_path = public, gt_private as $$
  with divs as (select d.id, gt_private.div_key_v1(d.name) k, coalesce(d.entry_fee_thb, 0) fee from gt_divisions d where d.tournament_id = p_tournament),
  sheet as (
    select v.id division_id, regexp_replace(e.full_name, '[\s\u200b-\u200d\ufeff]+', '', 'g') nk, e.full_name, v.fee, e.payment_status
    from gt_public_entrants e join divs v on v.k = gt_private.div_key_v1(e.division_name)
    where e.tournament_id = p_tournament),
  has_sheet as (select exists (select 1 from sheet) yes)
  -- 1) ชีตผู้จัด
  select s.division_id, s.full_name, s.fee, case when s.payment_status = 'ชำระเงินแล้ว' then 'done' else 'pending' end, s.payment_status
  from sheet s
  union all
  -- 2) สมัครผ่านเว็บ ที่ไม่ซ้ำกับชีต (ชื่อเดียวกัน รุ่นเดียวกัน)
  select a.division_id, a.full_name, coalesce(w.fee_thb, v.fee),
         case when a.status = 'approved' and r.payment_status = 'verified' then 'done' else 'pending' end,
         case when a.status = 'approved' and r.payment_status = 'verified' then 'ชำระเงินแล้ว' when w.slip_path is not null then 'รอตรวจสลิป' else 'รอผู้จัดตรวจ' end
  from gt_web_applications a join divs v on v.id = a.division_id
  left join web_application_details_v1 w on w.application_id = a.id
  left join gt_registrations r on r.id = a.registration_id
  where a.tournament_id = p_tournament and a.status in ('pending', 'approved') and (r.id is null or r.registration_status = 'confirmed')
    and not exists (select 1 from sheet s where s.division_id = a.division_id and s.nk = regexp_replace(a.full_name, '[\s\u200b-\u200d\ufeff]+', '', 'g'))
  union all
  -- 3) ไม่มีชีต: ใช้ข้อมูลการสมัครในระบบ
  select g.division_id, coalesce(at.full_name, ''), coalesce(g.fee_snapshot_thb, v.fee),
         case when g.payment_status in ('verified', 'paid') then 'done' else 'pending' end,
         case when g.payment_status in ('verified', 'paid') then 'ชำระเงินแล้ว' else 'รอตรวจสลิป / รอชำระ' end
  from gt_registrations g join divs v on v.id = g.division_id left join gt_athletes at on at.id = g.athlete_id, has_sheet h
  where g.tournament_id = p_tournament and not h.yes and g.registration_status = 'confirmed'
    and g.payment_status not in ('waived', 'refunded', 'cancelled')
    and not exists (select 1 from gt_web_applications a where a.registration_id = g.id)
$$;

create or replace function gt_private.finance_linked_v1(p_tournament uuid) returns jsonb
language sql stable security definer set search_path = public, gt_private as $$
  select coalesce(jsonb_agg(x.j order by x.ord, x.j->>'title'), '[]'::jsonb) from (
    -- ค่าสมัคร: ยึดรายชื่อผู้สมัครล่าสุด (ชีตผู้จัด + สมัครผ่านเว็บ ตามหน้า "รายชื่อนักกีฬา") รวมตามรุ่น / สถานะ
    select 1 ord, jsonb_build_object(
      'key', 'fee:' || e.division_id || ':' || e.fee || ':' || e.st, 'source', 'entry_fee', 'direction', 'income', 'category', 'entry_fee',
      'title', 'ค่าสมัคร รุ่น ' || d.name, 'qty', count(*), 'unit_price', e.fee, 'amount', count(*) * e.fee,
      'party', 'นักกีฬา ' || count(*) || ' คน', 'status', e.st, 'paid_on', null, 'slip', null,
      'note', case when e.st = 'done' then 'ชำระเงินแล้ว' else string_agg(distinct e.label, ' / ') end,
      'link', '/tournaments/' || p_tournament || '/entrants') j
    from gt_private.finance_entrants_v1(p_tournament) e join gt_divisions d on d.id = e.division_id
    where e.fee > 0
    group by e.division_id, d.name, e.fee, e.st
    union all
    -- ผู้ถอนตัวที่ชำระค่าสมัครแล้ว (ไม่อยู่ในรายชื่อล่าสุด) · ถ้าคืนเงินนอกระบบ ให้บันทึก "คืนค่าสมัคร" ในค่าใช้จ่ายอื่น ๆ
    select 1, jsonb_build_object(
      'key', 'feewd:' || d.id, 'source', 'entry_fee', 'direction', 'income', 'category', 'entry_fee',
      'title', 'ค่าสมัคร รุ่น ' || d.name || ' · ผู้ถอนตัว', 'qty', count(*), 'unit_price', max(coalesce(g.fee_snapshot_thb, d.entry_fee_thb, 0)),
      'amount', sum(coalesce(g.fee_snapshot_thb, d.entry_fee_thb, 0)),
      'party', string_agg(coalesce(at.full_name, ''), ', '), 'status', 'done', 'paid_on', null, 'slip', null,
      'note', 'ถอนตัวหลังชำระ · ถ้าคืนเงินแล้วให้บันทึกคืนค่าสมัคร', 'link', '/organizer/' || p_tournament)
    from gt_registrations g join gt_divisions d on d.id = g.division_id left join gt_athletes at on at.id = g.athlete_id
    where g.tournament_id = p_tournament and g.registration_status = 'withdrawn' and g.payment_status in ('verified', 'paid')
      and coalesce(g.fee_snapshot_thb, d.entry_fee_thb, 0) > 0
      and not exists (select 1 from gt_private.application_requests_v1 q join gt_web_applications a on a.id = q.application_id
                      where a.registration_id = g.id and q.refund_done_at is not null)
      and not exists (select 1 from gt_public_entrants e where e.tournament_id = p_tournament
                      and regexp_replace(e.full_name, '[\s\u200b-\u200d\ufeff]+', '', 'g') = regexp_replace(coalesce(at.full_name, ''), '[\s\u200b-\u200d\ufeff]+', '', 'g'))
    group by d.id, d.name
    union all
    -- ค่าตอบแทนกรรมการ (เอกสารการรับเงิน)
    select 3, jsonb_build_object(
      'key', 'payout:' || i.id, 'source', 'referee_pay', 'direction', 'expense', 'category', 'referee_pay',
      'title', 'ค่าตอบแทนกรรมการ', 'qty', null, 'unit_price', null,
      'amount', case when i.pay_status = 'paid' then coalesce(i.paid_amount, i.amount) else i.amount end,
      'party', i.recipient_label, 'status', case when i.pay_status = 'paid' then 'done' else 'pending' end, 'paid_on', i.paid_on,
      'slip', case when i.transfer_proof_path is not null then jsonb_build_object('bucket', 'gt-payout-docs', 'path', i.transfer_proof_path) end,
      'note', i.doc_no, 'link', '/organizer/payouts?event=' || p_tournament)
    from gt_private.payout_items_v1 i
    where i.tournament_id = p_tournament and i.kind = 'referee' and i.cancelled_at is null
    union all
    -- เงินรางวัล: ผู้ชนะที่ลงผลครบแล้ว (ยืนยัน/ยังไม่ยืนยัน) · จ่ายแล้วเมื่อบันทึกในหน้ารางวัล หรือในเอกสารการรับเงิน
    select 2, jsonb_build_object(
      'key', 'prize:' || w.division_id || ':' || w.athlete_id, 'source', 'prize_money', 'direction', 'expense', 'category', 'prize_money',
      'title', 'เงินรางวัล รุ่น ' || w.division || coalesce(' สาย ' || w.pool, '') || ' อันดับ ' || w.place,
      'qty', null, 'unit_price', null,
      'amount', coalesce(st.paid_amount, pi.paid_amount, w.cash),
      'party', w.name, 'status', case when st.paid_at is not null or pi.pay_status = 'paid' then 'done' else 'pending' end,
      'paid_on', coalesce((st.paid_at at time zone 'Asia/Bangkok')::date, pi.paid_on),
      'slip', case when st.slip_path is not null then jsonb_build_object('bucket', 'gt-payment-slips', 'path', st.slip_path)
                   when pi.transfer_proof_path is not null then jsonb_build_object('bucket', 'gt-payout-docs', 'path', pi.transfer_proof_path) end,
      'note', case when w.confirmed then 'ยืนยันผลแล้ว' else 'ลงผลครบ รอยืนยันผล' end, 'link', '/organizer/' || p_tournament || '/prizes')
    from gt_private.prize_winners_v2(p_tournament) w
    left join gt_prize_status_v1 st on st.division_id = w.division_id and st.athlete_id = w.athlete_id
    left join lateral (select i.pay_status, i.paid_on, i.paid_amount, i.transfer_proof_path from gt_private.payout_items_v1 i
                       where i.kind = 'prize' and i.tournament_id = p_tournament and i.athlete_id = w.athlete_id and i.cancelled_at is null
                       order by (i.pay_status = 'paid') desc limit 1) pi on true
    where w.cash > 0
    union all
    -- เงินรางวัลที่ทำเอกสารการรับเงินไว้ แต่ไม่ตรงกับผู้ชนะในระบบ (กันตกหล่น ไม่นับซ้ำ)
    select 2, jsonb_build_object(
      'key', 'payout:' || i.id, 'source', 'prize_money', 'direction', 'expense', 'category', 'prize_money',
      'title', coalesce(nullif(i.title, ''), 'เงินรางวัล'), 'qty', null, 'unit_price', null,
      'amount', case when i.pay_status = 'paid' then coalesce(i.paid_amount, i.amount) else i.amount end,
      'party', i.recipient_label, 'status', case when i.pay_status = 'paid' then 'done' else 'pending' end, 'paid_on', i.paid_on,
      'slip', case when i.transfer_proof_path is not null then jsonb_build_object('bucket', 'gt-payout-docs', 'path', i.transfer_proof_path) end,
      'note', i.doc_no, 'link', '/organizer/payouts?event=' || p_tournament)
    from gt_private.payout_items_v1 i
    where i.tournament_id = p_tournament and i.kind = 'prize' and i.cancelled_at is null
      and not exists (select 1 from gt_private.prize_winners_v2(p_tournament) w where w.athlete_id = i.athlete_id and w.cash > 0)
    union all
    -- คืนค่าสมัคร (ถอนตัว) ที่โอนคืนแล้ว
    select 4, jsonb_build_object(
      'key', 'refund:' || q.id, 'source', 'refund', 'direction', 'expense', 'category', 'other_expense',
      'title', 'คืนค่าสมัคร · ' || coalesce(a.full_name, ''), 'qty', null, 'unit_price', null, 'amount', q.refund_amount,
      'party', a.full_name, 'status', 'done', 'paid_on', (q.refund_done_at at time zone 'Asia/Bangkok')::date,
      'slip', null, 'note', 'คำขอถอนตัว', 'link', '/organizer/' || p_tournament)
    from gt_private.application_requests_v1 q join gt_web_applications a on a.id = q.application_id
    where a.tournament_id = p_tournament and q.refund_done_at is not null and coalesce(q.refund_amount, 0) > 0
  ) x
$$;

revoke all on function gt_private.div_key_v1(text), gt_private.finance_entrants_v1(uuid), gt_private.finance_linked_v1(uuid) from public, anon, authenticated;
