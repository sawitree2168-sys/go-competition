# ศูนย์ควบคุม ELO Rating (แอดมิน) — ขั้นตอนที่ 8 (17 ธ.ค. 2569)

หน้า: `/organizer/elo` (ลิงก์จากหน้าผู้จัด และเมนู "แอดมิน") · เฉพาะ `gt_is_platform_admin_v1()` (owner/admin ใน gt_staff_members)

## ข้อมูล
- อ่านจาก schema `gt_elo_internal` ผ่านฟังก์ชัน `public.gt_admin_elo_*_v1` (security definer) เท่านั้น
- anon / authenticated ไม่มีสิทธิ์ schema `gt_elo_internal` → คะแนนร่างไม่ขึ้นหน้าสาธารณะ
- ฟังก์ชัน: overview, athletes(run), athlete(go_id, run), compare(a, b), recalculate(source, events, until, note), select(run, expected, reason)
- Migration: `supabase-migrations/gt_elo_admin_control_v1.sql` (รันแล้ว 17 ธ.ค. 2569) — เพิ่มคอลัมน์ที่เว้นว่างได้ + ฟังก์ชันใหม่ ไม่ลบอะไร

## กติกาคำนวณ (rules_version v1-pilot-frozen-event-seed-range-min)
- หน่วยในฐานข้อมูล = คะแนน × 4 (`*_q`) · หน้าเว็บแสดงเป็นคะแนนจริง
- คะแนนเริ่มต้น = ระดับอ่อนสุดของรุ่นที่สูงสุดในรายการแรก (seed ของรุ่น)
- คะแนนตรึงตอนเริ่มแต่ละรายการ · ต่างกันทุก 50 คะแนน = 1 ขั้น (สูงสุด 9) · ชนะ 10±ขั้น
- รุ่น seed < 70 (Friendship, 15–13 คิว) ×0.25 · 12–1 คิว ×1
- ฐานขั้นต่ำ: เคยถึง 10 คะแนนแล้วไม่ต่ำกว่า 10 (คิดหลังรวมทั้งรายการ)
- `gt_elo_internal.replay_build` คำนวณซ้ำได้ผลเท่าฉบับร่างเดิมทุกแถว (384/384 แถวรายรายการ, 292 คน)

## คำนวณย้อนหลัง / ย้อนคืน
- คำนวณย้อนหลัง = สร้างเวอร์ชันร่างใหม่ (ไม่ถูกเลือกอัตโนมัติ) · ชุดกระดานเดิมซ้ำ → ได้เวอร์ชันเดิม (fingerprint)
- เปลี่ยน/ย้อนคืน = `select_draft` เดิม (ตรวจความครบถ้วน + กันเปลี่ยนชนกัน) + เหตุผล ≥ 5 ตัวอักษร + บันทึกผู้ทำใน selection_history
- ไม่เปลี่ยนระดับนักกีฬา และไม่แตะการสมัคร / ล็อกรุ่น 10 วัน
