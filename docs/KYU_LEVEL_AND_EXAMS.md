# ระดับคิวและผลสอบวัดระดับฝีมือ (กติกาของครู 19 ธ.ค. 2569)

1. ระดับคิว = รุ่นคิวล่าสุดที่ลงแข่ง **ไม่ใช่** รุ่นสูงสุดที่เคยลง (บางคนลงรุ่นสูงกว่าเพราะรุ่นตัวเองเต็ม)
2. ระดับต้องไม่ต่ำกว่าคิวที่ **สอบผ่าน** แล้ว เช่น สอบผ่าน 5 คิว ป้ายจะไม่กลับไปเป็น 7–8 คิว
3. ลงแข่งรุ่นไหนไม่ได้แปลว่าสอบผ่านระดับนั้น และห้ามเติมขั้นที่ไม่มีผลสอบจริง
4. ผลสอบแยกจากผลแข่ง: แท็บ “สอบผ่าน” ในโปรไฟล์ (`components/ExamPasses.tsx`) ส่วน `KyuPlacings` แสดงเฉพาะผลแข่ง
5. คนที่ไม่มีผลสอบ ไม่แสดงป้าย และไม่ขึ้นว่าสอบไม่ผ่าน
6. ELO ยังไม่ใช้ตัดสินรุ่น

- Data: `gt_private.kyu_directory_v1.results` (ทำเนียบคิวสมาคม). One rule in two places, change both: `gt_private.kyu_exam_passes_v1` and `lib/kyu-exams.mjs` (tests beside it).
- Level everywhere comes from `gt_private.kyu_levels_v1` (former rules: `kyu_levels_base_v1`) and `gt_private.elo_current_level_v1`; `source = 'exam'` means the exam set the level.
- SQL: `supabase-migrations/gt_kyu_exam_passes_v1.sql`.
