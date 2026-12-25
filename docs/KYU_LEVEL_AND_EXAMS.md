# ระดับคิวและผลสอบวัดระดับฝีมือ (กติกาของครู 19 ธ.ค. 2569)

1. ระดับคิว = รุ่นคิวล่าสุดที่ลงแข่ง **ไม่ใช่** รุ่นสูงสุดที่เคยลง (บางคนลงรุ่นสูงกว่าเพราะรุ่นตัวเองเต็ม)
2. ระดับต้องไม่ต่ำกว่าคิวที่ **สอบผ่าน** แล้ว เช่น สอบผ่าน 5 คิว ป้ายจะไม่กลับไปเป็น 7–8 คิว
3. ลงแข่งรุ่นไหนไม่ได้แปลว่าสอบผ่านระดับนั้น และห้ามเติมขั้นที่ไม่มีผลสอบจริง
4. ผลสอบแยกจากผลแข่ง: แท็บ “สอบผ่าน” ในโปรไฟล์ (`components/ExamPasses.tsx`) ส่วน `KyuPlacings` แสดงเฉพาะผลแข่ง
5. คนที่ไม่มีผลสอบ ไม่แสดงป้าย และไม่ขึ้นว่าสอบไม่ผ่าน
6. RATING POINT ยังไม่ใช้ตัดสินรุ่น
7. **1 ดั้ง = สอบผ่าน 3 รอบ** (Qualifier 1, Qualifier 2, Verifier) แสดงเป็นขั้นสุดท้ายในแท็บ “สอบผ่าน” พร้อมชื่อผู้สอบ (`lib/dan-exam.ts`, RPC `gt_dan_exam_by_go_v1`, จากประกาศรายชื่อดั้งของสมาคม)
   - ไม่มีประกาศ = เขียนว่า “ได้รับการรับรอง N ดั้ง” ห้ามเขียนว่าผ่าน 3 รอบ
   - ประกาศรายชื่อดั้งใหม่ = สอบผ่าน **1 ดั้ง** เสมอ (ทั้ง 81 คนเริ่มที่คะแนน 1,100 ของ 1 ดั้ง) · ถ้าทำเนียบเป็น 2 ดั้งขึ้นไป แสดงเป็น “ระดับปัจจุบัน” แยกอีกขั้น ไม่เขียนว่าสอบผ่านดั้งนั้นเพราะไม่มีรายละเอียด
   - ถ้าครูยืนยันวันที่สอบเลื่อนดั้ง ให้เพิ่มใน `gt_private.dan_promotions_v1` แล้วจะแสดงเป็น “สอบผ่าน N ดั้ง” พร้อมวันที่ (ตัวอย่าง เลขดั้ง 1195: 1 ดั้งเพชร 15/11, 2 ดั้งเพชร 24/11, 3 ดั้งเพชร 29/11/2569) · ห้ามเดาวันจากคะแนนเอง
   - งานที่แข่งก่อนวันสอบผ่านดั้ง ใช้ระดับคิวในตอนนั้น
   - เลขดั้งที่ประมูลแต่ยังไม่สอบผ่าน ไม่แสดง

- Data: `gt_private.kyu_directory_v1.results` (ทำเนียบคิวสมาคม). One rule in two places, change both: `gt_private.kyu_exam_passes_v1` and `lib/kyu-exams.mjs` (tests beside it).
- Divisions named only `9x9` or `13x13` count like Friendship: 15 kyu and 13 kyu (owner, 25 Dec 2026).
- Web events count too: `gt_private.web_results_v1` (refreshed three times an hour by the `gt-rating-refresh` job, which also stores the RATING POINT ranking) feeds `history_level_timeline_v1`.
- Level everywhere comes from `gt_private.kyu_levels_v1` (former rules: `kyu_levels_base_v1`) and `gt_private.elo_current_level_v1`; `source = 'exam'` means the exam set the level.
- Speed (`gt_kyu_levels_speed_v1.sql`): keep `in (select unnest(p_go_ids))`, not `= any(p_go_ids)`, in these functions. Grade buttons in `AthleteLevelFilter` load on touch/hover only; never prefetch all 15 levels at once.
- SQL: `supabase-migrations/gt_kyu_exam_passes_v1.sql`.
- หน้าแรก “ดั้งใหม่”: กดชื่อ 1 ครั้ง เปิดรายชื่อผู้สอบ 3 รอบใต้แถวของการ์ด (`components/DanExaminers.tsx`, เปิดทีละคน) กดรูป = ดูรูปใหญ่. Photos of new dans come from the daily sync (`gt_dan_announce_photo_v1.sql`).

## อันดับคะแนน ELO ระดับคิว (19 ธ.ค. 2569)

- อยู่ในหน้า `/dan?tab=rank&board=kyu` สลับกับระดับดั้ง (GAT POINT) ด้วยปุ่ม 2 ช่อง ใช้แพทเทิร์นเดียวกัน: ลิสต์ / การ์ด 4 ช่อง / ตารางบนคอม (`app/dan/EloRankBoard.tsx`)
- `/elo-rating/ranking` ส่งต่อมาที่นี่ ห้ามเพิ่มปุ่ม ELO นอก `directory-nav` อีก
- แสดงเฉพาะคะแนนที่เผยแพร่แล้ว (`gt_public_elo_ranking_v1`) คนที่เป็นดั้งแล้วไม่อยู่ในอันดับคิว
- รูปในหน้า ELO ทุกหน้าใช้ `gt_private.elo_photo_v1` (รูปโปรไฟล์ → รูปในประกาศดั้งใหม่) ไม่มีรูป = ภาพตัวแทน (`gt_elo_photos_v1.sql`)
- กล่อง “ต้องทำ” ในหน้า `/organizer/elo` อ่านสถานะจริง (ชุดใหม่ที่ยังไม่เลือก → ชุดที่เลือกแล้วแต่ยังไม่เผยแพร่ → ไม่ต้องทำอะไร)

## RATING POINT และการนับชนะ–แพ้ (ครูเล็ก 25 ธ.ค. 2569)

- ชื่อที่แสดงคือ **RATING POINT** (คะแนนเรตติ้ง) ห้ามเขียน ELO ให้ผู้ใช้เห็น เพราะเข้าใจผิดว่าเป็น Elo ของยุโรป · ชื่อไฟล์ ลิงก์ `/elo-rating` และชื่อ RPC เดิมไม่เปลี่ยน
- ระดับดั้งใช้ GAT POINT ของสมาคม งานที่สมาคมไม่คิดคะแนนก็เป็นไปตามนั้น เว็บไม่คิดเพิ่มเอง
- `/stats` เรียงตามคะแนน ไม่เรียงตาม % ชนะ · แข่งไม่ถึง 5 เกม = มีคะแนนแต่ไม่มีเลขอันดับ · ไม่มีคะแนน = อยู่ท้าย
- ชนะ–แพ้ทุกหน้าต้องตรงวอลล์ลิสต์: บายและชนะผ่าน = ชนะ, แพ้ผ่าน = แพ้ (`isCountedGame` ใน `lib/results-statistics.ts`, SQL `gt_wins_follow_walllist_v1.sql`) · สถิติการเจอกันนับเฉพาะกระดานที่แข่งกันจริง
- คะแนนคิวคำนวณจาก `gt_elo_internal.rating_source_matches_v1` (รุ่นที่บอกระดับคิว, 9×9, 13×13) ด้วย `rating_build_v1` ได้เป็นฉบับร่างเสมอ เจ้าของเว็บเผยแพร่เองที่ `/organizer/elo` · บายไม่มีคู่แข่งจึงไม่มีคะแนน
