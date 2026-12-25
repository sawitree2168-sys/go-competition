-- ครูเล็กอนุมัติ 25 ธ.ค. 2569
-- 1) รุ่นชื่อ 9x9 / 13x13 เฉย ๆ นับระดับเหมือนรุ่น Friendship (9×9 = 15 คิว, 13×13 = 13 คิว)
select gt_private.patch_function_v1('gt_private.history_division_strength_v1(text)', array[
  ['s ~* ''(friendship|เฟรนชิพ|เฟรนด์ชิพ|ฟรีนชิพ)'' and s ~ ''13', 's ~ ''13'],
  ['s ~* ''(friendship|เฟรนชิพ|เฟรนด์ชิพ|ฟรีนชิพ)'' and s ~ ''9', 's ~ ''9']]);
-- 2) Mingle 9–12 คิว รอบ 1: เคน สามจ้อย มาสาย ถูกลงชื่อซ้ำ (P057) · กันต์ณวัฒน์ยังได้ชนะผ่าน · ผลจริงของเคน (GO550280826) ชนะ 3 แพ้ 1 ไม่เปลี่ยน
--    ย้อนคืน: set player_b = 'local:mingle2026-absent-P057'
update public.gt_history_matches set player_b = null
where id = 'association:160569:backup:M1778888018974_1_0' and player_b = 'local:mingle2026-absent-P057';
select gt_private.refresh_history_standings_v1();
