-- หน้า "รางวัล / โอนเงิน": แอดมิน/ผู้จัดเพิ่มหรือแก้บัญชีรับเงินของนักกีฬาแทนได้ (8 Dec 2026)
-- ใช้เมื่อนักกีฬาส่งเอกสารครบแต่ไม่ได้กรอกเลขบัญชี (ส่งมาทางไลน์)
-- • เขียนลงบัญชีรับเงินของนักกีฬา (gt_private.athlete_payout_v1) — ที่เดียวกับที่นักกีฬากรอกเองในโปรไฟล์ จึงใช้ได้กับงานต่อไปด้วย
-- • ทำได้เฉพาะนักกีฬาที่ได้เงินรางวัลในงานนั้น · สิทธิ์ = ทีมผู้จัดของงาน + แอดมินระบบ (เหมือนเอกสารการรับเงิน)
-- • QR อัปโหลดที่ gt-payment-slips/prize-slip/{uuid}.ext (นโยบายอัปโหลด/เปิดดูเดิมรองรับแล้ว)
-- • เอกสารการรับเงิน (เงินรางวัล) ของนักกีฬาคนนี้ในงานนี้ที่ยังไม่มีเลขบัญชีและยังไม่มีใบรับเงินที่แนบ → เติมบัญชีให้ด้วย (ไม่ทับข้อมูลที่ผู้รับกรอกไว้)

alter table gt_private.athlete_payout_v1 add column if not exists updated_by uuid;

create or replace function public.gt_staff_set_athlete_payout_v1(p_tournament uuid, p_athlete uuid, p_bank text, p_account_name text, p_account_no text,
  p_promptpay text default null, p_qr_path text default null) returns jsonb
 language plpgsql security definer set search_path = public, gt_private
as $$
declare v_bank text := left(nullif(btrim(coalesce(p_bank, '')), ''), 80); v_name text := left(nullif(btrim(coalesce(p_account_name, '')), ''), 120);
  v_no text := left(nullif(regexp_replace(coalesce(p_account_no, ''), '[^0-9-]', '', 'g'), ''), 30);
  v_pp text := left(nullif(regexp_replace(coalesce(p_promptpay, ''), '[^0-9]', '', 'g'), ''), 20); v_qr text := nullif(p_qr_path, ''); v_docs int := 0;
begin
  if not gt_private.can_manage_payouts_v1(p_tournament) then return jsonb_build_object('ok', false, 'error', 'NOT_ALLOWED'); end if;
  if not exists (select 1 from gt_private.prize_winners_v2(p_tournament) w where w.athlete_id = p_athlete and w.cash > 0) then
    return jsonb_build_object('ok', false, 'error', 'NOT_WINNER'); end if;
  if v_qr is not null and v_qr !~ '^prize-slip/[0-9a-f-]{36}\.(jpg|png|webp)$' then return jsonb_build_object('ok', false, 'error', 'BAD_FILE'); end if;
  if v_no is not null and length(regexp_replace(v_no, '\D', '', 'g')) < 10 then return jsonb_build_object('ok', false, 'error', 'ACCOUNT_NO'); end if;
  if v_no is not null and (v_bank is null or v_name is null) then return jsonb_build_object('ok', false, 'error', 'NEED_BANK'); end if;
  if v_no is null and v_pp is null and v_qr is null and not exists (select 1 from gt_private.athlete_payout_v1 p where p.athlete_id = p_athlete and p.qr_path is not null) then
    return jsonb_build_object('ok', false, 'error', 'EMPTY'); end if;

  insert into gt_private.athlete_payout_v1(athlete_id, bank_name, account_name, account_no, promptpay, qr_path, updated_at, updated_by)
  values (p_athlete, v_bank, v_name, v_no, v_pp, v_qr, now(), auth.uid())
  on conflict (athlete_id) do update set bank_name = excluded.bank_name, account_name = excluded.account_name, account_no = excluded.account_no,
    promptpay = excluded.promptpay, qr_path = coalesce(excluded.qr_path, athlete_payout_v1.qr_path), updated_at = now(), updated_by = auth.uid();

  if v_no is not null then
    update gt_private.payout_items_v1 i set method = 'transfer', bank_name = v_bank, account_name = v_name, account_no = v_no, updated_at = now()
    where i.tournament_id = p_tournament and i.kind = 'prize' and i.athlete_id = p_athlete and i.cancelled_at is null
      and i.doc_status <> 'approved' and i.receipt_status <> 'approved' and i.signed_receipt_path is null
      and i.account_no is null and (i.method is null or i.method = 'transfer');
    get diagnostics v_docs = row_count;
  end if;
  return jsonb_build_object('ok', true, 'docs_updated', v_docs);
end $$;

revoke all on function public.gt_staff_set_athlete_payout_v1(uuid, uuid, text, text, text, text, text) from public, anon;
grant execute on function public.gt_staff_set_athlete_payout_v1(uuid, uuid, text, text, text, text, text) to authenticated;
