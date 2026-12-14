create or replace function public.gt_staff_replace_prize_slip_v1(
 p_division uuid, p_athlete uuid, p_previous text, p_slip text, p_paid_at timestamptz
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_t uuid;
begin
 perform gt_private.organizer_area_require_v1();
 select tournament_id into strict v_t from public.gt_divisions where id=p_division;
 perform public.gt_require_tournament_staff_v1(v_t);
 if p_slip is null or p_slip !~ '^prize-slip/[0-9a-f-]{36}[.](jpg|png|webp|pdf)$'
 or not exists (select 1 from storage.objects where bucket_id='gt-payment-slips'
 and name=p_slip and owner_id=auth.uid()::text) then
   raise exception 'ไม่พบไฟล์สลิปที่อัปโหลด';
 end if;
 update public.gt_prize_status_v1 set slip_path=p_slip, updated_by=auth.uid()
 where division_id=p_division and athlete_id=p_athlete and paid_at=p_paid_at
 and slip_path is not distinct from p_previous;
 if not found then raise exception 'รายการเปลี่ยนแล้ว กรุณาโหลดหน้าใหม่'; end if;
 return jsonb_build_object('ok',true);
end $$;
revoke all on function public.gt_staff_replace_prize_slip_v1(uuid,uuid,text,text,timestamptz) from public, anon;
grant execute on function public.gt_staff_replace_prize_slip_v1(uuid,uuid,text,text,timestamptz) to authenticated;
