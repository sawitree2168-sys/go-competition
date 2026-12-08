-- อัลบั้มภาพของงาน: ให้ทีมผู้จัดของงานนั้น (และผู้ดูแลระบบ) บันทึกลิงก์ Google Drive ของงานตัวเองได้ (8 Dec 2026)
-- เดิมเพิ่ม/แก้ได้เฉพาะผู้ดูแลระบบ (RLS gt_photo_albums_*) → ผู้จัดกดบันทึกที่เมนู "📸 อัลบั้มภาพ" ไม่ได้
-- • ชื่องาน + วันที่มาจากงานเสมอ (จับคู่หน้างานได้แน่นอน) · แก้ได้เฉพาะอัลบั้มที่ชื่อ+วันที่ตรงกับงานนั้น · ไม่มีลบ (ซ่อนได้)
-- • ภาพปก: ทีมผู้จัดอัปโหลดที่ gt-site-assets/photo-albums/{uuid}.ext ได้ (เดิมเฉพาะผู้ดูแลระบบ)

create or replace function public.gt_staff_save_event_album_v1(p_tournament uuid, p_drive_url text, p_cover_url text, p_published boolean) returns jsonb
 language plpgsql security definer set search_path = public, gt_private
as $$
declare t gt_tournaments; v_id uuid; v_drive text := btrim(coalesce(p_drive_url, '')); v_cover text := nullif(btrim(coalesce(p_cover_url, '')), '');
begin
  select * into t from gt_tournaments where id = p_tournament;
  if not found or not gt_private.can_manage_payouts_v1(p_tournament) then return jsonb_build_object('ok', false, 'error', 'NOT_ALLOWED'); end if;
  if v_drive !~ '^https://drive\.google\.com/\S+$' then return jsonb_build_object('ok', false, 'error', 'BAD_LINK'); end if;
  if v_cover is not null and v_cover !~ '^https://\S+$' then return jsonb_build_object('ok', false, 'error', 'BAD_COVER'); end if;
  select a.id into v_id from gt_photo_albums_v1 a
   where regexp_replace(lower(a.title), '\s+', '', 'g') = regexp_replace(lower(t.title), '\s+', '', 'g') and a.event_date is not distinct from t.event_date
   order by a.created_at desc limit 1;
  if v_id is null then
    insert into gt_photo_albums_v1 (title, event_date, cover_url, drive_url, published) values (t.title, t.event_date, v_cover, v_drive, coalesce(p_published, true)) returning id into v_id;
  else
    update gt_photo_albums_v1 set cover_url = v_cover, drive_url = v_drive, published = coalesce(p_published, true), updated_at = now() where id = v_id;
  end if;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;
revoke all on function public.gt_staff_save_event_album_v1(uuid, text, text, boolean) from public, anon;
grant execute on function public.gt_staff_save_event_album_v1(uuid, text, text, boolean) to authenticated;

drop policy if exists gt_photo_album_cover_upload_staff on storage.objects;
create policy gt_photo_album_cover_upload_staff on storage.objects for insert to authenticated
  with check (bucket_id = 'gt-site-assets' and name ~ '^photo-albums/[0-9a-f-]{36}\.(jpg|png|webp)$'
    and exists (select 1 from public.gt_organizer_members m where m.user_id = auth.uid() and m.active));
