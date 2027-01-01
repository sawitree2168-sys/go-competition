-- ใบเสร็จค่าสมัครออกเองเมื่อผู้จัดอนุมัติใบสมัครที่มีสลิป · ยกเลิกเองเมื่อคืนเงินครบ หรือออกรวมในใบเสร็จใหม่
-- Applied to production 1 Jan 2027. Patches live function definitions; each anchor must match exactly once.
-- (The 2027 event's receiver details were copied from the 2026 event in payout_event_v2 as data, not repeated here.)
alter table gt_private.fee_receipts_v1 add column if not exists application_id uuid unique references public.gt_web_applications(id) on delete set null;

create or replace function gt_private.issue_entry_receipt_v1(p_app uuid, p_reg uuid, p_actor uuid) returns void
language plpgsql security definer set search_path = public, gt_private as $$
declare a gt_web_applications%rowtype; w gt_private.web_application_details_v1%rowtype; v_div text; v_signer text;
begin
  select * into a from gt_web_applications where id = p_app;
  select * into w from gt_private.web_application_details_v1 where application_id = p_app;
  if a.id is null or w.slip_path is null or coalesce(w.fee_thb, 0) <= 0
     or exists (select 1 from gt_private.fee_receipts_v1 r where r.application_id = p_app) then return; end if;
  select name into v_div from gt_divisions where id = a.division_id;
  select payer_signer into v_signer from gt_private.payout_event_v2 where tournament_id = a.tournament_id;
  insert into gt_private.fee_receipts_v1 (tournament_id, receipt_no, issued_to, payer_name, lines, total, paid_on, method, note, receiver_name, created_by, application_id)
  values (a.tournament_id, gt_private.next_fee_receipt_no_v1(), 'other', a.full_name,
          jsonb_build_array(jsonb_build_object('registration_id', p_reg, 'name', a.full_name, 'division', v_div, 'amount', w.fee_thb)), w.fee_thb,
          (a.created_at at time zone 'Asia/Bangkok')::date, 'transfer',
          'อ้างอิงใบสมัคร ' || upper(left(replace(a.id::text, '-', ''), 6)) || ' · วันที่รับเงินคือวันที่ส่งสลิป', v_signer, p_actor, p_app);
end $$;
create or replace function gt_private.entry_receipt_json_v1(p_app uuid) returns jsonb
language sql stable security definer set search_path = public, gt_private as $$
  select jsonb_build_object('no', r.receipt_no, 'code', r.share_code) from gt_private.fee_receipts_v1 r where r.application_id = p_app and r.cancelled_at is null
$$;
revoke all on function gt_private.issue_entry_receipt_v1(uuid, uuid, uuid), gt_private.entry_receipt_json_v1(uuid) from public, anon, authenticated;

do $mig$
declare x record; v_def text;
begin
  for x in select * from (values
    (1, 'public.gt_staff_decide_application_v1(uuid,boolean)', $a$  insert into gt_match_audit_v1 (division_id, action, after, actor) values (a.division_id, 'approve_application',$a$,
     $b$  perform gt_private.issue_entry_receipt_v1(p_id, v_reg, v_actor);
  insert into gt_match_audit_v1 (division_id, action, after, actor) values (a.division_id, 'approve_application',$b$),
    (2, 'gt_private.application_json_v1(uuid)', $a$'reserve', application_reserve_v1(a.id),$a$, $b$'reserve', application_reserve_v1(a.id), 'receipt', entry_receipt_json_v1(a.id),$b$),
    (3, 'public.gt_staff_refund_done_v1(uuid,text)', $a$  return 'refunded';$a$,
     $b$  update gt_private.fee_receipts_v1 set cancelled_at = now(), cancel_reason = 'คืนเงินค่าสมัครแล้ว', updated_at = now()
   where application_id = q.application_id and cancelled_at is null and q.refund_amount >= total;
  return 'refunded';$b$),
    (4, 'public.gt_staff_fee_receipt_save_v1(uuid,uuid,jsonb)', $a$    return jsonb_build_object('ok', true, 'id', v_id, 'receipt_no', v_no);$a$,
     $b$    update gt_private.fee_receipts_v1 o set cancelled_at = now(), cancel_reason = 'ออกรวมในใบเสร็จ ' || v_no, updated_at = now()
     where o.application_id is not null and o.cancelled_at is null and o.tournament_id = v_t
       and o.lines->0->>'registration_id' in (select l->>'registration_id' from jsonb_array_elements(v_lines) l);
    return jsonb_build_object('ok', true, 'id', v_id, 'receipt_no', v_no);$b$),
    (5, 'public.gt_staff_decide_request_v1(uuid,boolean,text)', $a$    update gt_web_applications set division_id = q.new_division where id = a.id;
$a$, $b$    update gt_web_applications set division_id = q.new_division where id = a.id;
    update gt_private.fee_receipts_v1 set lines = jsonb_set(lines, '{0,division}', to_jsonb((select name from gt_divisions where id = q.new_division))), signature_data = null, signed_file_path = null, signed_on = null, updated_at = now()
     where application_id = a.id and cancelled_at is null;
$b$),
    (6, 'public.gt_my_applications_v1()', $a$at.claimed_by = auth.uid() or ra.claimed_by = auth.uid())$a$,
     $b$at.claimed_by = auth.uid() or ra.claimed_by = auth.uid()
          or exists (select 1 from web_application_details_v1 w join gt_athletes me on me.go_id = w.go_id and me.claimed_by = auth.uid() where w.application_id = a.id))$b$),
    (7, 'gt_private.application_for_v1(text,text,uuid)', $a$at.claimed_by = v_uid or ra.claimed_by = v_uid)$a$,
     $b$at.claimed_by = v_uid or ra.claimed_by = v_uid
          or exists (select 1 from web_application_details_v1 w join gt_athletes me on me.go_id = w.go_id and me.claimed_by = v_uid where w.application_id = a.id))$b$),
    (8, 'public.gt_academy_applications_v1(uuid)', $a$    where w.academy_id = p_academy)$a$,
     $b$    where w.academy_id = p_academy
       or exists (select 1 from gt_academies ac where ac.id = p_academy and ac.workspace_type = 'academy' and (
            norm_inst(ac.name) = any (institution_keys_v2(w.club))
            or exists (select 1 from web_application_details_v1 wd, unnest(wd.academies) n where wd.application_id = w.id and wd.show_in_academy and norm_inst(n) = norm_inst(ac.name)))))$b$),
    (9, 'public.gt_academy_applications_v1(uuid)', $a$'status', w.status,$a$,
     $b$'self', w.academy_id is distinct from p_academy, 'receipt', case when w.academy_id = p_academy then entry_receipt_json_v1(w.id) end, 'status', w.status,$b$)
  ) v(n, fn, old, new) order by n
  loop
    v_def := pg_get_functiondef(x.fn::regprocedure);
    if (length(v_def) - length(replace(v_def, x.old, ''))) <> length(x.old) then
      raise exception 'entry receipts step %: anchor not found exactly once in %', x.n, x.fn;
    end if;
    execute replace(v_def, x.old, x.new);
  end loop;
end $mig$;
