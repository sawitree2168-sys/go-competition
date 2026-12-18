# LIVE MATCH STATUS & NOTIFICATION V1

คู่มือกลางสำหรับ ChatGPT และ Claude (18 ธ.ค. 2569) — อ่านก่อนแก้สถานะการแข่งขันสดหรือปุ่ม LINE OpenChat ห้ามสร้างระบบซ้ำ

## ข้อมูลมาจากไหน
- ผลการแข่งขัน: `gt_matches` ที่เดียว (pending = ยังไม่แจ้งผล · submitted = ส่งแล้วรอตรวจ · verified = บันทึกผลแล้ว · void = ยกเลิก ไม่นับ)
- บาย: `gt_byes` แสดงแยก ไม่นับเป็นคู่ · คู่ที่ถอนตัว/ไม่มา นับเป็นแจ้งผลแล้วเมื่อกรรมการลงชนะบาย
- ใช้เฉพาะรอบล่าสุด แยกตามรุ่นและสาย · จำนวนรอบ = `pool_total_rounds[สาย]` → `total_rounds` → 5

## สถานะและข้อความ (`lib/live-match.mjs` เป็นที่เดียวที่กำหนดข้อความ ไม่ใช้ AI)
not_started → new_round (15 นาที หรือจนกรรมการเริ่มนาฬิกา/มีผลแรก) → playing → left_3 / left_2 / left_1 → all_reported → confirmed → finished
- all_reported = ผลครบ · confirmed = ผู้จับคู่กด "ผลถูกต้องแล้ว — จับคู่รอบที่ N" (`gt_round_confirm_v1`) ถ้ากดปิดร่างหรือมีการแก้ผลหลังจากนั้น จะกลับเป็น all_reported เอง
- รอบสุดท้ายผลครบและไม่มีผลรอตรวจ = finished

## ไฟล์
- `components/LiveMatchStatus.tsx` + `.module.css` (มี `OpenChatButton`) — ใช้ที่หน้ารุ่น หน้าแข่งขันรวม หน้ารายละเอียดงาน (เฉพาะปุ่ม) และตัวอย่างในหน้าตั้งค่า
- `app/organizer/[id]/LiveStatusSettings.tsx` — /organizer/[id]/settings#live-status
- `supabase-migrations/gt_live_match_status_v1.sql`

## ฐานข้อมูล
- ตาราง `gt_live_status_settings_v1` (ไม่มีแถว = ค่าเริ่มต้น: เปิดสถานะ ไม่มี OpenChat), `gt_round_confirm_v1` · RLS เปิด ไม่มี policy เข้าถึงผ่านฟังก์ชันเท่านั้น
- `gt_public_live_status_v1(tournament)` anon อ่านได้: จำนวนและเลขโต๊ะเท่านั้น ไม่มีชื่อ ผล หรือข้อมูลภายใน · งานไม่เผยแพร่/โหมดทดลอง = null
- `gt_staff_live_settings_v1`, `gt_staff_set_live_settings_v1` ผู้จัดของงาน + ปลดล็อกส่วนผู้จัด · `gt_staff_confirm_round_v1` ผู้จัด/ผู้จับคู่ของงาน
- `gt_division_live_v1` (ลายนิ้วมือเดิม) เพิ่มการยืนยันผล นาฬิการอบ และการตั้งค่า

## อัปเดตอัตโนมัติ
ใช้ `/api/live/fp` + `lib/adaptive-poll.ts` เดิม ไม่มีคำขอเพิ่มต่อผู้ชม (ดูเหตุผลใน `lib/adaptive-poll.ts`) ห้ามเพิ่ม polling ใหม่

## ข้อจำกัด ณ V1
- ยังไม่มีระบบ AI อ่านผลจาก URL และระบบนักกีฬาแจ้งผลเองที่บันทึกเข้า `gt_matches` ถ้าสร้างภายหลัง ให้บันทึกเป็น `submitted` แล้วสถานะ "รอตรวจสอบ" จะทำงานทันที และค่อยเปลี่ยน `DEFAULT_REMINDER` เป็น "กรุณาแจ้งผลการแข่งขันผ่านเว็บไซต์"
- ถ้าจะใช้ `submitted` ต้องตรวจ `gt_division_board_v2` ด้วย เพราะคืนผู้ชนะของทุกสถานะ ห้ามให้ผลที่ยังไม่ตรวจหลุดสู่สาธารณะ

## ทดสอบ
`node --test lib/live-match.test.mjs` · `node tests/live-match-database.mjs`
