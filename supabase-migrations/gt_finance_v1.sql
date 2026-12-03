-- สรุปรายรับ–ค่าใช้จ่าย ต่องานแข่งขัน
-- • รายการที่ผู้จัดบันทึกเอง: gt_private.finance_entries_v1
-- • รายการที่เชื่อมจากระบบเดิม (อ่านอย่างเดียว ไม่นับซ้ำ): ค่าสมัคร (gt_registrations), เงินรางวัล (prize_winners_v2 + payout items 'prize'),
--   ค่าตอบแทนกรรมการ (payout items 'referee'), คืนค่าสมัคร (application_requests_v1 ที่โอนคืนแล้ว)
-- • เข้าถึงได้เฉพาะทีมผู้จัดของงาน (สมาชิกผู้จัด) และแอดมินระบบ — ผู้ช่วยจับคู่ (pairing) ไม่เห็นการเงิน
-- • สถานะ "ชำระแล้ว" เปลี่ยนเมื่อผู้จัดบันทึกเท่านั้น ไม่มีการเปลี่ยนอัตโนมัติ

create table if not exists gt_private.finance_entries_v1 (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.gt_tournaments(id) on delete cascade,
  direction text not null check (direction in ('income', 'expense')),
  category text not null check (category in ('entry_fee', 'sponsor', 'other_income',
    'signage', 'medals', 'trophies', 'staff', 'prize_money', 'referee_pay', 'other_expense')),
  title text not null check (length(btrim(title)) between 1 and 200),
  qty numeric(12, 2) check (qty is null or (qty > 0 and qty <= 100000)),
  unit_price numeric(12, 2) check (unit_price is null or (unit_price >= 0 and unit_price <= 10000000)),
  amount numeric(12, 2) not null check (amount >= 0 and amount <= 100000000),
  party text check (party is null or length(party) <= 200),
  status text not null default 'pending' check (status in ('done', 'pending')),
  entry_date date,
  paid_on date,
  note text check (note is null or length(note) <= 1000),
  slip_path text,
  created_by uuid, created_at timestamptz not null default now(),
  updated_by uuid, updated_at timestamptz not null default now(),
  check ((direction = 'income') = (category in ('entry_fee', 'sponsor', 'other_income')))
);
create index if not exists finance_entries_v1_t on gt_private.finance_entries_v1 (tournament_id);
revoke all on gt_private.finance_entries_v1 from public, anon, authenticated;

-- ผู้จัดของงาน (สมาชิกทีมผู้จัดที่ใช้งานอยู่) หรือแอดมินระบบ
create or replace function gt_private.finance_can_v1(p_tournament uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (
    gt_is_platform_admin_v1()
    or exists (select 1 from gt_tournaments t
               join gt_organizers o on o.id = t.organizer_id and o.status = 'active'
               join gt_organizer_members m on m.organizer_id = o.id and m.user_id = auth.uid() and m.active
               where t.id = p_tournament))
$$;

create or replace function gt_private.finance_require_v1(p_tournament uuid) returns uuid
language plpgsql stable security definer set search_path = public as $$
begin
  if p_tournament is null or not gt_private.finance_can_v1(p_tournament) then
    raise exception 'FINANCE_ONLY' using errcode = '42501';
  end if;
  return auth.uid();
end $$;

-- รายการเชื่อมจากระบบเดิม
create or replace function gt_private.finance_linked_v1(p_tournament uuid) returns jsonb
language sql stable security definer set search_path = public, gt_private as $$
  select coalesce(jsonb_agg(x.j order by x.ord, x.j->>'title'), '[]'::jsonb) from (
    -- ค่าสมัคร: รวมตามรุ่น / ค่าสมัคร / สถานะ
    select 1 ord, jsonb_build_object(
      'key', 'fee:' || d.id || ':' || r.fee || ':' || r.st, 'source', 'entry_fee', 'direction', 'income', 'category', 'entry_fee',
      'title', 'ค่าสมัคร รุ่น ' || d.name || case when r.withdrawn > 0 then ' (รวมถอนตัว ' || r.withdrawn || ' คน)' else '' end,
      'qty', r.n, 'unit_price', r.fee, 'amount', r.n * r.fee,
      'party', 'นักกีฬา ' || r.n || ' คน', 'status', r.st, 'paid_on', null, 'slip', null,
      'note', case when r.st = 'done' then 'ตรวจสลิปแล้ว' else 'รอตรวจสลิป / รอชำระ' end, 'link', '/organizer/' || p_tournament) j
    from (select g.division_id, coalesce(g.fee_snapshot_thb, 0) fee,
                 case when g.payment_status in ('verified', 'paid') then 'done' else 'pending' end st,
                 count(*) n, count(*) filter (where g.registration_status = 'withdrawn') withdrawn
          from gt_registrations g
          where g.tournament_id = p_tournament
            and (g.registration_status = 'confirmed' or (g.registration_status = 'withdrawn' and g.payment_status in ('verified', 'paid')))
            and g.payment_status not in ('waived', 'refunded', 'cancelled')
          group by 1, 2, 3) r
    join gt_divisions d on d.id = r.division_id
    where r.fee > 0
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

create or replace function gt_private.finance_entry_json_v1(e gt_private.finance_entries_v1) returns jsonb
language sql immutable as $$
  select jsonb_build_object('id', e.id, 'direction', e.direction, 'category', e.category, 'title', e.title,
    'qty', e.qty, 'unit_price', e.unit_price, 'amount', e.amount, 'party', e.party, 'status', e.status,
    'entry_date', e.entry_date, 'paid_on', e.paid_on, 'note', e.note,
    'slip', case when e.slip_path is not null then jsonb_build_object('bucket', 'gt-finance-slips', 'path', e.slip_path) end,
    'updated_at', e.updated_at)
$$;

create or replace function public.gt_staff_finance_v1(p_tournament uuid) returns jsonb
language plpgsql stable security definer set search_path = public, gt_private as $$
declare t gt_tournaments;
begin
  perform gt_private.finance_require_v1(p_tournament);
  select * into t from gt_tournaments where id = p_tournament;
  return jsonb_build_object(
    'event', jsonb_build_object('id', t.id, 'title', t.title, 'event_date', t.event_date, 'venue', t.venue, 'test', coalesce(t.pairing_preview, false)),
    'entries', coalesce((select jsonb_agg(gt_private.finance_entry_json_v1(e) order by e.entry_date nulls last, e.created_at)
                         from gt_private.finance_entries_v1 e where e.tournament_id = p_tournament), '[]'::jsonb),
    'linked', gt_private.finance_linked_v1(p_tournament));
end $$;

create or replace function public.gt_staff_finance_save_v1(p_id uuid, p_tournament uuid, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = public, gt_private as $$
declare v_uid uuid; v_t uuid := p_tournament; e gt_private.finance_entries_v1;
  v_qty numeric := nullif(p_data->>'qty', '')::numeric; v_unit numeric := nullif(p_data->>'unit_price', '')::numeric;
  v_amount numeric; v_cat text := p_data->>'category'; v_status text := coalesce(nullif(p_data->>'status', ''), 'pending');
  v_slip text := nullif(p_data->>'slip_path', '');
begin
  if p_id is not null then select tournament_id into v_t from gt_private.finance_entries_v1 where id = p_id; end if;
  v_uid := gt_private.finance_require_v1(v_t);
  if v_qty is not null and v_unit is not null then v_amount := round(v_qty * v_unit, 2);
  else v_amount := round(nullif(p_data->>'amount', '')::numeric, 2); v_qty := null; v_unit := null; end if;
  if v_amount is null or v_amount < 0 then return jsonb_build_object('ok', false, 'error', 'กรุณาใส่ยอดเงิน'); end if;
  if coalesce(btrim(p_data->>'title'), '') = '' then return jsonb_build_object('ok', false, 'error', 'กรุณาใส่ชื่อรายการ'); end if;
  if v_slip is not null and v_slip !~ ('^finance/' || v_t || '/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$') then
    return jsonb_build_object('ok', false, 'error', 'ไฟล์แนบไม่ถูกต้อง'); end if;
  if p_id is null then
    insert into gt_private.finance_entries_v1 (tournament_id, direction, category, title, qty, unit_price, amount, party, status,
      entry_date, paid_on, note, slip_path, created_by, updated_by)
    values (v_t, case when v_cat in ('entry_fee', 'sponsor', 'other_income') then 'income' else 'expense' end, v_cat,
      left(btrim(p_data->>'title'), 200), v_qty, v_unit, v_amount, left(nullif(btrim(p_data->>'party'), ''), 200), v_status,
      nullif(p_data->>'entry_date', '')::date, case when v_status = 'done' then nullif(p_data->>'paid_on', '')::date end,
      left(nullif(btrim(p_data->>'note'), ''), 1000), v_slip, v_uid, v_uid)
    returning * into e;
  else
    update gt_private.finance_entries_v1 set
      direction = case when v_cat in ('entry_fee', 'sponsor', 'other_income') then 'income' else 'expense' end, category = v_cat,
      title = left(btrim(p_data->>'title'), 200), qty = v_qty, unit_price = v_unit, amount = v_amount,
      party = left(nullif(btrim(p_data->>'party'), ''), 200), status = v_status,
      entry_date = nullif(p_data->>'entry_date', '')::date, paid_on = case when v_status = 'done' then nullif(p_data->>'paid_on', '')::date end,
      note = left(nullif(btrim(p_data->>'note'), ''), 1000), slip_path = v_slip, updated_by = v_uid, updated_at = now()
    where id = p_id returning * into e;
  end if;
  return jsonb_build_object('ok', true, 'entry', gt_private.finance_entry_json_v1(e));
exception when check_violation then return jsonb_build_object('ok', false, 'error', 'ข้อมูลไม่ถูกต้อง');
          when invalid_text_representation then return jsonb_build_object('ok', false, 'error', 'ตัวเลขหรือวันที่ไม่ถูกต้อง');
end $$;

create or replace function public.gt_staff_finance_delete_v1(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, gt_private as $$
declare v_t uuid;
begin
  select tournament_id into v_t from gt_private.finance_entries_v1 where id = p_id;
  if v_t is null then return jsonb_build_object('ok', false, 'error', 'ไม่พบรายการ'); end if;
  perform gt_private.finance_require_v1(v_t);
  delete from gt_private.finance_entries_v1 where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

-- ไฟล์สลิป/ใบเสร็จ: bucket ส่วนตัว gt-finance-slips · finance/{tournament}/{uuid}.ext
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('gt-finance-slips', 'gt-finance-slips', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

create or replace function public.gt_can_finance_file_v1(p_name text) returns boolean
language sql stable security definer set search_path = public, gt_private as $$
  select p_name ~ '^finance/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$'
     and gt_private.finance_can_v1(split_part(p_name, '/', 2)::uuid)
$$;
drop policy if exists gt_finance_file_read_v1 on storage.objects;
create policy gt_finance_file_read_v1 on storage.objects for select to authenticated
  using (bucket_id = 'gt-finance-slips' and public.gt_can_finance_file_v1(name));
drop policy if exists gt_finance_file_upload_v1 on storage.objects;
create policy gt_finance_file_upload_v1 on storage.objects for insert to authenticated
  with check (bucket_id = 'gt-finance-slips' and public.gt_can_finance_file_v1(name));

revoke all on function gt_private.finance_can_v1(uuid), gt_private.finance_require_v1(uuid), gt_private.finance_linked_v1(uuid) from public, anon, authenticated;
revoke all on function public.gt_staff_finance_v1(uuid), public.gt_staff_finance_save_v1(uuid, uuid, jsonb), public.gt_staff_finance_delete_v1(uuid),
  public.gt_can_finance_file_v1(text) from public, anon;
grant execute on function public.gt_staff_finance_v1(uuid), public.gt_staff_finance_save_v1(uuid, uuid, jsonb), public.gt_staff_finance_delete_v1(uuid),
  public.gt_can_finance_file_v1(text) to authenticated;

-- รายการตั้งต้น ZEER GO KYU WAR 2026: ค่าสต๊าฟ 5 คน × 700 บาท (รอจ่าย จนกว่าผู้จัดจะยืนยัน)
insert into gt_private.finance_entries_v1 (tournament_id, direction, category, title, qty, unit_price, amount, status, entry_date, note)
select t.id, 'expense', 'staff', 'ค่าสต๊าฟ', 5, 700, 3500, 'pending', t.event_date, 'รายการตั้งต้น · ยังไม่ได้ยืนยันการจ่าย'
from gt_tournaments t
where t.id = 'ce1382d9-1e1f-4697-8fe4-6a1a347d91eb'
  and not exists (select 1 from gt_private.finance_entries_v1 e where e.tournament_id = t.id and e.category = 'staff' and e.title = 'ค่าสต๊าฟ');
