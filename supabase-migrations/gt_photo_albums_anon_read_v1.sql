-- แก้: หน้าสาธารณะไม่เห็นอัลบั้มภาพ (8 Dec 2026)
-- นโยบายอ่านเดิม "published or gt_is_platform_admin_v1()" ใช้กับ anon ด้วย แต่ anon ไม่มีสิทธิ์เรียก gt_is_platform_admin_v1
-- → ผู้ชมที่ไม่ได้ล็อกอิน (และหน้าเว็บฝั่งเซิร์ฟเวอร์) อ่านตารางไม่ได้เลย จึงขึ้น "ยังไม่มีอัลบั้มรูปของงานนี้"
-- แยกนโยบาย: anon เห็นเฉพาะที่แสดงอยู่ · ผู้ล็อกอินเห็นที่แสดงอยู่ + ผู้ดูแลระบบเห็นที่ซ่อนด้วย (เหมือนเดิม)
drop policy if exists gt_photo_albums_read on public.gt_photo_albums_v1;
drop policy if exists gt_photo_albums_read_anon on public.gt_photo_albums_v1;
drop policy if exists gt_photo_albums_read_auth on public.gt_photo_albums_v1;
create policy gt_photo_albums_read_anon on public.gt_photo_albums_v1 for select to anon using (published);
create policy gt_photo_albums_read_auth on public.gt_photo_albums_v1 for select to authenticated using (published or public.gt_is_platform_admin_v1());
