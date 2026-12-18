# ONLINE CENTER + ELO ELIGIBILITY — Backend V1 (รายงานส่งมอบ 17.3: Claude → ChatGPT)

18 ธ.ค. 2569 · branch `feat/online-center-backend-v1` แตกจาก main `df4b975` · Scope E/F/G/H
**สถานะ: ยังไม่ merge ยังไม่ deploy และยังไม่รัน SQL บนฐานข้อมูลจริง** → เรียกฟังก์ชันใหม่จาก Preview ตอนนี้จะได้ error "function not found" ให้ใช้ข้อมูลจำลองตาม type ใน `lib/online-center.ts`

## 1. มีอยู่แล้ว ใช้ต่อ ห้ามสร้างซ้ำ
| เรื่อง | ใช้ |
|---|---|
| คู่ ชื่อ รูป ระดับ ผล | `loadDivisionPage()` ใน `app/tournaments/[id]/_ui/data.ts` (`gt_division_board_v2`) |
| LIVE STATUS + OpenChat | `loadLiveStatus()`, `components/LiveMatchStatus.tsx`, `lib/live-match.mjs` (docs/LIVE_MATCH_STATUS_V1.md) |
| อัปเดตสด | `LiveRefresh` / `/api/live/fp` · **ห้ามเพิ่ม polling** |
| จับคู่ ยืนยันผล | `gt_staff_publish_round_v1`, `gt_staff_record_result_v1`, `gt_referee_record_result_v2` |
| H2H และประวัติ | อ่านจาก `gt_matches` ที่ยืนยันแล้วอัตโนมัติ ผลออนไลน์เข้า H2H เองเมื่อกรรมการยืนยัน |
| แจ้งเตือนในบัญชี | `gt_my_notifications_v1` (ชนิดใหม่ `elo_status_changed`) |

**ไม่มีอยู่จริงก่อนงานนี้** (Scope เขียนว่ามี): นักกีฬาแจ้งผลเอง, AI/ระบบตรวจผลจาก URL, หน้าสร้างรายการ (มีแต่หน้าตั้งค่า), ขั้นตอนนำงานใหม่เข้าคำนวณ ELO

## 2. ไฟล์
- ใหม่: `supabase-migrations/gt_online_center_v1.sql`, `…_rollback.sql`, `lib/online-center.ts` (types + ฟังก์ชันเรียก), `lib/event-policy.mjs` (ป้าย ELO, แยกออนไลน์), tests 2 ไฟล์, เอกสารนี้
- แก้: `lib/live-match.mjs` (ตัวเลือก `online`), `components/LiveMatchStatus.tsx` (type `pending_boards` เท่านั้น หน้าตาไม่เปลี่ยน), `AGENTS.md`

## 3. Schema (RLS เปิด ปิดการอ่านตรง เข้าผ่านฟังก์ชันเท่านั้น)
`gt_event_policy_v1` ประเภทงาน/Checkbox/การอนุมัติ · `gt_division_elo_v1` รุ่นที่ต่างจากงาน · `gt_event_handles_v1` ID ที่ใช้แข่ง · `gt_match_links_v1` ห้อง/บันทึกเกม · `gt_match_reports_v1` ผลที่นักกีฬาแจ้ง · `gt_private.elo_approvers_v1` ผู้ช่วยอนุมัติ · `gt_private.event_policy_log_v1` ประวัติ · `gt_private.history_event_policy_v1` ประเภทของรายการในประวัติกลาง
แก้ฟังก์ชันเดิมจุดละ 1 บรรทัด: `history_level_timeline_v1` (ออนไลน์ไม่มีผลต่อระดับ), `gt_division_live_v1` (ลิงก์ห้อง), `gt_public_live_status_v1` (`pending_boards`)

## 4. กติกา ELO (`gt_private.elo_status_v1` เป็นที่เดียว ป้ายและการคำนวณอ่านจากที่นี่)
| ประเภท | ผล |
|---|---|
| ออนไลน์ | `non_rated` เสมอ Checkbox ข้ามไม่ได้ |
| สถานที่จริง + Open | `rated` · ผู้จัดเลือกไม่นับได้ทั้งงานหรือรายรุ่น (รวม Friendship) |
| สถานที่จริง + club (คลับ/เล็ก/ไม่เปิดทั่วไป) | `non_rated` · ขอเป็นกรณีพิเศษ → `pending` → แอดมินระบบหรือผู้ช่วยที่แต่งตั้งอนุมัติ → `rated` |
| ยังไม่ระบุ | `unconfirmed` พักการคำนวณ |

- trigger กันที่ตารางคำนวณและตอนเผยแพร่ ELO → error `ELO_NOT_ELIGIBLE` · ไม่แตะสูตร (รวม ×0.25 ของ Friendship) · ไม่คำนวณย้อนหลังเอง
- 5 รายการที่อยู่ในคะแนนที่เผยแพร่แล้วยังนับเหมือนเดิม รายการอื่นในประวัติเป็น `unconfirmed` จนแอดมินระบุด้วย `gt_admin_set_history_event_policy_v1`
- เปลี่ยนสถานะหลังมีผู้สมัคร: ตอบ `CONFIRM_REQUIRED` + `applicants, before, after` → ส่งซ้ำพร้อม `confirm: true` → แจ้งเตือนคนที่มี GO ID/บัญชี และบันทึกประวัติ

## 5. Data Interface — `import { … } from "@/lib/online-center"`
`db` = `publicDb()` (หน้าสาธารณะ) หรือ `staffDb()` (ล็อกอิน) · อ่านไม่ได้ = throw · เขียน = `{ok:true,…}` หรือ `{ok:false,error}` → ข้อความไทย `onlineErrorText(error)`

| ฟังก์ชัน | ใคร | คืนค่า |
|---|---|---|
| `getEventPolicies(db, ids)` | ทุกคน | `Record<tournamentId, EventPolicy>` (สูงสุด 200 งาน) |
| `getOnlineMatches(db, divisionId)` | ทุกคน | `Record<matchId, OnlineMatchInfo>` |
| `getOnlineEvents(db)` | ทุกคน | ใช้กับ `splitOnline()` แยกสถิติ |
| `getMyHandle` / `setMyHandle` | นักกีฬา | ตั้งได้ครั้งเดียวต่อรายการ |
| `getMyOnlineMatches(db, tournamentId)` | นักกีฬา | คู่ของฉัน + `can_report` |
| `reportMyResult(db, matchId, iWon, gameUrl?)` | ผู้เล่นคู่นั้น | `waiting_review` |
| `setMyRoom(db, matchId, url)` | ผู้เล่นคู่นั้น | ลิงก์ OGS เท่านั้น |
| `getMatchReports`, `returnReport`, `setMatchLinks`, `setAthleteHandle` | ผู้จัด/ผู้จับคู่ | |
| `getRefereeReports(db, token, code, divisionId)` | กรรมการ (ลิงก์+รหัส) | |
| `getStaffPolicy`, `saveEventPolicy` | ผู้จัดที่ปลดล็อกส่วนผู้จัด | |
| `getEloRequests`, `decideEloRequest` | แอดมินระบบ / ผู้ช่วยอนุมัติ | ผู้ช่วยอนุมัติงานที่ตัวเองจัดหรือยื่นขอไม่ได้ (`OWN_REQUEST`) |
| `getEloApprovers`, `setEloApprover(db, userId, on)` | แอดมินระบบเท่านั้น | รายชื่อผู้ช่วย · ค้นบัญชีด้วย `gt_staff_people_search_v1` เดิม (คืน `user_id`) |

```jsonc
// getEventPolicies
{"<tournament>": {"venue_type":"online","platform":"ogs","elo":{"event":{"status":"non_rated","reason":"online"},"<division>":{"status":"non_rated","reason":"online"}}}}
// getOnlineMatches — record_url มีเมื่อยืนยันผลแล้วเท่านั้น
{"<match>": {"platform":"ogs","black_handle":"player_a","white_handle":null,"room_url":"https://online-go.com/game/55","record_url":null}}
// getMyOnlineMatches
[{"match_id":"…","division_id":"…","round":3,"board":7,"state":"pending","my_colour":"black","opponent":{"athlete_id":"…","name":"…","handle":"player_b"},"platform":"ogs","room_url":null,"can_report":true,"my_report":null}]
// getMatchReports (ภายใน ห้ามแสดงสาธารณะ)
[{"match_id":"…","round":3,"pool":null,"board":7,"agreement":"conflict","claim":null,"reports":[{"side":"black","claim":"black_win","game_url":null,"at":"…"}]}]
// saveEventPolicy input
{"venue_type":"onsite","entry_type":"club","elo_requested":true,"divisions":{"<division>":false},"reason":"เหตุผลที่ขอ","confirm":false}
```

## 6. สถานะที่ UI ต้องรองรับ
- การ์ดคู่: `pending` = รอแจ้งผล (ส้ม) · `submitted` = ส่งแล้ว รอกรรมการตรวจ (**ห้ามแสดงผู้ชนะ**) · `verified` = ยืนยันผลแล้ว (เขียว)
- ปุ่มแจ้งผล: แสดงเฉพาะคู่ใน `getMyOnlineMatches` ที่ `can_report` · มี `my_report.returned` = กรรมการส่งกลับ ให้แจ้งใหม่พร้อม `return_note`
- ปุ่มเข้าห้อง: `room_url` มี → เปิดลิงก์ · ไม่มี → แสดง platform + ID คู่แข่ง · ไม่มี ID → "รอ ID ของคู่แข่ง"
- loading: โครงการ์ด ไม่กระพริบตอนอัปเดต · empty: "ยังไม่ประกาศคู่แข่งขัน" · error: ข้อความไทย + ปุ่มลองใหม่ ข้อมูลเดิมค้างไว้
- `MyHandle`: `signed_in=false` → ปุ่มเข้าสู่ระบบ · `has_profile=false` → เชื่อมโปรไฟล์ · `handle` มีแล้ว → 🔒 · `suggested` = ID ที่ใช้ครั้งก่อน
- ป้าย ELO: `eloBadge(policy, divisionId?)` ใน `lib/event-policy.mjs` · `mixed` = แสดงรายรุ่น
- LIVE STATUS ออนไลน์: `liveMessage(row, settings, { now, eventDate, online: true })` ได้ "ขณะนี้รอแจ้งผลโต๊ะที่ 3 และ 7"

## 7. Frontend ต้องเชื่อม
1. หน้าจับคู่ออนไลน์ตามภาพ Scope H เมื่อ `venue_type === "online"` (หน้า On-site คงเดิม)
2. ป้าย ELO: การ์ดรายการ หน้ารวม หน้ารายละเอียด ก่อนยืนยันสมัคร
3. ช่อง OGS ID หลังสมัครสำเร็จ (`setMyHandle` ต้องสมัครก่อน) + หน้าตรวจทาน "เปลี่ยนไม่ได้" · ก่อนสมัครงานออนไลน์ต้องล็อกอิน ไม่งั้นฐานข้อมูลตอบ `LOGIN_REQUIRED` / `OWN_PROFILE_REQUIRED`
4. หน้าตั้งค่างาน: ประเภทงาน, Checkbox "นับคะแนน ELO Rating", เหตุผล, กล่องยืนยัน · หน้าแอดมิน: คำขออนุมัติ + ตั้ง/ถอนผู้ช่วยอนุมัติ
5. โต๊ะกรรมการ: รายการรอตรวจ แล้วกดยืนยันด้วยปุ่มเดิม
6. โปรไฟล์/H2H: แยกหมวด "ออนไลน์ — ไม่นับคะแนน ELO" ด้วย `splitOnline()` (ตอนนี้ยังรวมกับสถิติหลัก ต้องทำก่อนเปิดงานออนไลน์จริง)

## 8. ทดสอบ
`node tests/online-center-database.mjs` (สิทธิ์ ELO แจ้งผล ID ย้อนกลับ) · `node tests/live-match-database.mjs` · `node --test lib/*.test.mjs` (`public-history.test.mjs` ไม่ผ่านอยู่ก่อนแล้ว)

## 9. ข้อจำกัดและเรื่องที่เจ้าของยืนยันแล้ว
- ทดสอบบนฐานข้อมูลจำลองในเครื่องเท่านั้น
- ลิงก์เกมตรวจแค่รูปแบบ OGS ยังไม่ดึงผลจาก OGS มาเทียบ
- แจ้งผลเองใช้กับงานออนไลน์เท่านั้น งานสถานที่จริงยังให้กรรมการลงผล
- เจ้าของยืนยัน 18 ธ.ค. 2569: (1) กรรมการยืนยันผลที่นักกีฬาแจ้งทุกคู่ (2) แอดมินระบบอนุมัติกรณีพิเศษ และตั้งผู้ช่วยได้เมื่อดูแลไม่ทัน (3) ออนไลน์ไม่มีผลต่อระดับ แต่นับสถิติการเจอกัน (H2H) (4) ผู้จัดแก้ ID ที่พิมพ์ผิดได้ก่อนประกาศคู่แรก

## 10. ลำดับขึ้นจริงหลังอนุมัติ
รัน `gt_online_center_v1.sql` → merge backend → รวม UI → ตรวจ Preview → deploy → ระบุประเภทงานเดิม (ZEER) · ย้อนกลับด้วยไฟล์ rollback
