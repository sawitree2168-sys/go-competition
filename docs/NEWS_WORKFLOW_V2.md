# NEWS WORKFLOW V2 — คู่มือกลางสำหรับ ChatGPT และ Claude AI

อัปเดต 18 ธ.ค. 2569 · ใช้ขั้นตอนนี้ทุกครั้งที่เพิ่ม แก้ไข หรือตรวจข่าวบน GO TOURNAMENT

## 1. แหล่งข้อมูลหลัก (ใช้ที่นี่ที่เดียว)

| สิ่งที่เก็บ | ที่เก็บ |
|---|---|
| ข่าวทุกข่าวที่แอดมินเขียน | ตาราง `public.gt_site_news_v1` (Supabase project `bqyokjwuxyzyiripijbs`) |
| ภาพที่แสดงบนเว็บ | Supabase Storage `gt-site-assets/news/<ปี>/<id ข่าว>/` หรือไฟล์ใน repo `public/images/…` |
| สำเนาสำรองภาพ (อัตโนมัติ) | Google Drive **03 NEWS & ARTICLES** (`1cEyq1HzbjD3-AexJjMJbQRRj1tyQPqry`) → `<ปี>/<รหัสข่าว 8 ตัว> <หัวข้อ>/` |
| ภาพต้นฉบับที่ออกแบบ (ปกข่าว โปสเตอร์ บทความ ART-GO) | Google Drive **06_ปกข่าวและประกาศ** (`1cMA6j1PMaK4QMrHn8eUfvpdSeJSZ0KOO`) — คงไว้ตามเดิม ห้ามย้าย/เปลี่ยนชื่อไฟล์ (มีลิงก์ใช้งานอยู่) |
| สถานะการสำรองภาพ | `gt_private.news_drive_backup_v1` (อ่านผ่าน RPC `gt_admin_news_backup_v1`) |

ข่าวอัตโนมัติ (สรุปผลการแข่งขัน, รับสมัคร, ประกาศงาน, ดั้งใหม่) สร้างจากข้อมูลจริงเอง — **ไม่ต้อง** เพิ่มเป็นแถวในตารางนี้
ห้ามเขียนข่าวแบบตายตัวในโค้ด (เช่นข่าว ELO เดิม) — ใช้ตารางนี้เสมอ

## 2. ฟิลด์ของข่าว (`gt_site_news_v1`)

- `title` (3–200 ตัว) · `summary` (≤600, แสดงบนการ์ด) · `body` (ขึ้นบรรทัดใหม่ = ย่อหน้า)
- `sections` = `[{heading, text, image, image_alt}]` สูงสุด 20 — ภาพวางสลับซ้าย–ขวาอัตโนมัติ
- `category`: `announcement` | `results` | `registration` | `article` | `activity`
- `news_date` (date) · `link_url` (`https://…` หรือ `/path`) · `link_label`
- `cover_url` (`https://…` หรือ `/path`; ลิงก์ Drive ใช้รูป `https://drive.google.com/thumbnail?id=<FILE_ID>&sz=w1600`) · `cover_alt`
- `status`: `draft` | `published` | `hidden` · `pinned` (ปักหมุดขึ้นบนสุด)
- `legacy_key` (unique, ไม่บังคับ) — **ข่าวที่ AI เพิ่มต้องใส่** รูปแบบ `<หัวข้อสั้นภาษาอังกฤษ>-YYYYMMDD` เช่น `athlete-profile-update-20261218` เพื่อกันข่าวซ้ำ
- `deleted_at` = ลบ (ไม่ลบแถวจริง) · หน้าเว็บของข่าว: `/news/post-<id>`

## 3. วิธีเพิ่ม/แก้ข่าว

### ทาง A — หน้าแอดมิน (แนะนำ, ใช้ได้ทั้งคนและ AI ที่ใช้เบราว์เซอร์)
1. เปิด https://go-competition.vercel.app/organizer/news แล้วเข้าสู่ระบบด้วยบัญชีเจ้าของระบบ
2. “+ เพิ่มข่าวใหม่” → กรอก → อัปโหลดภาพ (ย่อเป็น WebP อัตโนมัติ) → “👁 ดูตัวอย่างก่อนเผยแพร่”
3. “บันทึกและเผยแพร่” หรือ “บันทึกฉบับร่าง” — หน้าเว็บอัปเดตภายใน ~1 นาที **ไม่ต้อง commit / deploy**

### ทาง B — SQL ผ่าน Supabase connector ของเจ้าของระบบ (สำหรับ AI)
สิทธิ์ของ connector เจ้าของระบบข้าม RLS ได้ จึงใช้เฉพาะเมื่อเจ้าของสั่ง และต้องตรวจข่าวซ้ำก่อนเสมอ:
```sql
-- 1) ตรวจซ้ำก่อน
select id, title, status, legacy_key from public.gt_site_news_v1
where deleted_at is null and (legacy_key = 'my-news-20261218' or title ilike '%คำสำคัญ%');
-- 2) เพิ่ม (on conflict กันซ้ำด้วย legacy_key)
insert into public.gt_site_news_v1 (legacy_key, title, summary, body, category, news_date, cover_url, cover_alt, link_url, link_label, status, pinned)
values ('my-news-20261218', 'หัวข้อ', 'สรุป', 'รายละเอียด', 'announcement', '2026-12-18', '/images/my-cover.png', 'คำอธิบายภาพ', null, null, 'published', false)
on conflict (legacy_key) do nothing returning id;
-- 3) แก้ไข (ต้องมี WHERE เสมอ)
update public.gt_site_news_v1 set status = 'hidden' where id = '<uuid>';
```
- ภาพ: วางไฟล์ใน `public/images/` (ต้อง commit) **หรือ** ใช้ลิงก์ Drive (แชร์ “ทุกคนที่มีลิงก์”) **หรือ** ให้เจ้าของอัปโหลดผ่านหน้าแอดมิน
- ห้ามแก้ RLS / ห้ามเปิดสิทธิ์เขียนให้ `anon` หรือผู้ใช้ทั่วไป

## 4. การสำรองภาพเข้า Google Drive (อัตโนมัติ)
- บันทึกข่าว → trigger `gt_site_news_drive_enqueue_v1` ใส่ภาพปก + ภาพหัวข้อย่อยลงคิว (ลิงก์ Drive อยู่ใน Drive อยู่แล้ว = ข้าม)
- ตัวสำรอง = Apps Script `scripts/apps-script/intake-drive-worker.gs` ฟังก์ชัน `backupNewsImages` (ทำงานทุก 5 นาที) เรียก RPC `gt_news_drive_queue_v1` / `gt_news_drive_report_v1` ด้วยโทเคน
- โทเคน: ฐานข้อมูลเก็บแค่ sha256 ใน `gt_private.sync_tokens_v1` (name `news-drive`) · โทเคนจริงอยู่ในไฟล์ลับบน Drive ของเจ้าของ (`1QkDwtJKmBZAQg3mF3O3xx-BQTMKkgaKe`) ห้ามแชร์/ห้ามใส่ใน repo
- ติดตั้งครั้งเดียว (เจ้าของระบบ): script.google.com → New project → วางไฟล์ `intake-drive-worker.gs` ทั้งไฟล์ → เลือกฟังก์ชัน `setupNews` → Run → อนุญาตสิทธิ์
- สำรองไม่สำเร็จ: หน้าแอดมินขึ้นป้ายแดง + ปุ่ม “↻ ลองสำรองใหม่” (RPC `gt_admin_news_backup_retry_v1`) · ระบบลองเองอีก 2 ครั้ง ห่างกัน 30 นาที · **ข่าวบนเว็บแสดงตามปกติเสมอ** ไม่ว่าสำรองสำเร็จหรือไม่

## 5. วิธีตรวจสอบหลังเพิ่มข่าว
1. หน้าแรก https://go-competition.vercel.app/ — ข่าวปักหมุดอยู่บนสุด
2. https://go-competition.vercel.app/news — การ์ด/ลิสต์ ครั้งละ 12 ข่าว + “ดูเพิ่มเติม”
3. หน้าข่าว `/news/post-<id>` — ภาพปก ภาพประกอบ ปุ่มลิงก์
4. หน้าแอดมิน — ป้าย “Drive: สำรองครบ ✓” และไม่มีป้าย “⚠️ อาจซ้ำ”
5. ตรวจทั้งจอมือถือ (390px) และคอมพิวเตอร์ (1440px)

## 6. แก้ปัญหาที่พบบ่อย
| อาการ | สาเหตุ / วิธีแก้ |
|---|---|
| ข่าวไม่ขึ้นหน้าเว็บ | ตรวจ `status='published'` และ `deleted_at is null` · รอ ~1 นาที (cache) |
| ข่าวซ้ำ | หน้าแอดมินขึ้นป้าย “⚠️ อาจซ้ำ” → เก็บรายการที่สมบูรณ์ที่สุด ลบ (soft delete) อีกรายการ |
| ภาพไม่ขึ้น | URL ต้องขึ้นต้น `https://` หรือ `/` · ลิงก์ Drive ต้องแชร์ “ทุกคนที่มีลิงก์” |
| “Drive: รอสำรอง” ค้างนาน | ตัวสำรองยังไม่ติดตั้ง/หยุด → รัน `setupNews` ใน Apps Script อีกครั้ง |
| “Drive: สำรองไม่สำเร็จ” | ดูข้อความ error (ชี้เมาส์ที่ป้าย) → กด “↻ ลองสำรองใหม่” |
| อัปเดต/ลบผ่าน PostgREST แล้ว error `DELETE/UPDATE requires a WHERE clause` | ทุกคำสั่งต้องมี WHERE |

## 7. สิ่งที่ห้ามแตะ
ระบบข่าวดั้งใหม่ (`gt_dan_board_v1`), ข่าว ELO (`legacy_key='elo-rating-launch'`), หน้า `/elo-rating` และระบบคำนวณคะแนน, รูปแบบผลการแข่งขันที่อนุมัติแล้ว (`docs/results-pattern.md`)
