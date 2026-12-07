# Athlete Profile UI V1 — approved design system (7 December 2026)

Owner approval: Sawitree approved the structure and design direction of Athlete Profile V1 on 7 Dec 2026 and asked
that it become the shared standard. Do not redesign it. Source of truth for layout: the owner's Google Doc
"GO TOURNAMENT — Athlete Profile UI V1" and the components below.

## Components (single implementation)
- `components/athlete-profile/AthleteProfileV1.tsx` — the profile page used by `/athletes/[id]` and
  `/athletes/history/[goId]` (public and owner see the same design).
- `components/athlete-profile/athlete-profile.css` — tokens and layout (classes `ap-*`).
- `components/athlete-profile/ProfileIcons.tsx` — SVG icons / cups; swapped for delivered PNGs automatically.
- `components/HistoryProfileMobile.tsx` — shared history views (events, rounds, rivals, development) reused inside V1.
- `lib/profile-assets.ts` — decorative PNG slots. **Keep every file name and slot.** Copy the delivered file to
  `/public/profile-ui/<name>` and set `ready: true`; no layout change is needed.
- `lib/athlete-profile-extras.ts` — public extras (certificates, institution, national ranking, posters).

## Tokens
Font Prompt · navy `#102C69` · blue `#0754B8` · gold `#EFBF35` · background `#F4F6FA` · cards white,
border `#B8C7DF` 2px, radius 12px, soft shadow · spacing 16px desktop / 12px mobile.

## Structure
1. Banner header: portrait (gold frame, tap to enlarge), chip "นักกีฬา", name, GO ID, institution, edit (owner),
   rank frame (Kyu/Dan, dan number, national ranking only when real).
2. Year selector — every year on record (default ทุกปี).
3. Stats: เข้าร่วม · ชนะ · แพ้ · อัตราชนะ · ได้รับรางวัล.
4. Athlete Portfolio slot under the stats (owner only).
5. Tabs: ภาพรวม · ประวัติการแข่งขัน · ใบประกาศ · เงินรางวัล (owner) · สังกัด / บทบาท (owner).
   Selected tab = navy, 3px gold border, white text, gold icon. Only the selected tab's content is shown,
   under a navy/gold section-header bar.

## Rules
- Real data only; no invented ranks, awards or photos. Unknown level shows "ยังไม่ระบุ".
- Bank account, receipts, prize money and roles are read in the browser by the signed-in owner only
  (`gt_my_*` RPCs check `auth.uid()` on the server). Public visitors see three tabs.
- Responsive: no sideways page scroll at 360 / 390 / 430 / 1440 px; tap targets ≥ 44px; content clears the
  fixed bottom menu.
- New athlete-facing pages reuse these components and tokens.
