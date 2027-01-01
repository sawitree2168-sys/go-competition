-- ลายเซ็นผู้รับเงินของงาน (1 Jan 2027, ครูเล็ก). Run on production 1 Jan 2027.
-- The picture itself is private data: saved straight into the database, never in this repository.
alter table gt_private.payout_event_v2 add column if not exists signature_data text, add column if not exists signature_at timestamptz, add column if not exists signature_by uuid;

-- Receipts the system issues by itself (web entries) carry the receiver's saved signature. Receipts made by hand are signed one by one as before.
create or replace function gt_private.fee_receipt_auto_sign_v1() returns trigger
language plpgsql security definer set search_path = public, gt_private as $$
declare s gt_private.payout_event_v2%rowtype;
begin
  if new.signature_data is null and (new.application_id is not null or new.batch_id is not null) then
    select * into s from gt_private.payout_event_v2 where tournament_id = new.tournament_id;
    if s.signature_data is not null and new.receiver_name is not distinct from s.payer_signer then
      new.signature_data := s.signature_data;
      new.signed_on := coalesce(new.issue_date, (now() at time zone 'Asia/Bangkok')::date);
    end if;
  end if;
  return new;
end $$;
revoke all on function gt_private.fee_receipt_auto_sign_v1() from public, anon, authenticated;
create trigger fee_receipt_auto_sign before insert on gt_private.fee_receipts_v1 for each row execute function gt_private.fee_receipt_auto_sign_v1();

create or replace function public.gt_staff_event_signature_v1(p_tournament uuid) returns jsonb
language plpgsql security definer set search_path = public, gt_private as $$
declare s gt_private.payout_event_v2%rowtype;
begin perform gt_private.organizer_area_require_v1();
  if not gt_private.can_manage_payouts_v1(p_tournament) then return jsonb_build_object('ok', false, 'error', 'NOT_ALLOWED'); end if;
  select * into s from gt_private.payout_event_v2 where tournament_id = p_tournament;
  return jsonb_build_object('ok', true, 'name', s.payer_signer, 'signature', s.signature_data, 'at', s.signature_at);
end $$;

-- p_signature null = take it off future receipts. Saving one also signs the automatic receipts that still have none. (No page uses these two yet.)
create or replace function public.gt_staff_set_event_signature_v1(p_tournament uuid, p_signature text) returns jsonb
language plpgsql security definer set search_path = public, gt_private as $$
declare s gt_private.payout_event_v2%rowtype; n int := 0;
begin perform gt_private.organizer_area_require_v1();
  if not gt_private.can_manage_payouts_v1(p_tournament) then return jsonb_build_object('ok', false, 'error', 'NOT_ALLOWED'); end if;
  if p_signature is not null and (p_signature !~ '^data:image/png;base64,[A-Za-z0-9+/=]+$' or length(p_signature) > 400000) then return jsonb_build_object('ok', false, 'error', 'BAD_SIGNATURE'); end if;
  update gt_private.payout_event_v2 set signature_data = p_signature, signature_at = case when p_signature is null then null else now() end, signature_by = auth.uid()
    where tournament_id = p_tournament and coalesce(btrim(payer_signer), '') <> '' returning * into s;
  if s.tournament_id is null then return jsonb_build_object('ok', false, 'error', 'NO_SIGNER'); end if;
  if p_signature is not null then
    update gt_private.fee_receipts_v1 set signature_data = p_signature, signed_on = (now() at time zone 'Asia/Bangkok')::date, updated_at = now()
      where tournament_id = p_tournament and cancelled_at is null and signature_data is null and signed_file_path is null
        and (application_id is not null or batch_id is not null) and receiver_name is not distinct from s.payer_signer;
    get diagnostics n = row_count;
  end if;
  return jsonb_build_object('ok', true, 'signed', n);
end $$;
revoke all on function public.gt_staff_event_signature_v1(uuid), public.gt_staff_set_event_signature_v1(uuid, text) from public, anon;
grant execute on function public.gt_staff_event_signature_v1(uuid), public.gt_staff_set_event_signature_v1(uuid, text) to authenticated;
