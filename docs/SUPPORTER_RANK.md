# Supporter Rank (ระดับผู้สนับสนุน)

Owner approved the look on 26 December 2026. Separate from company sponsors (`/sponsors`).

- Pages: `/supporters` (public), `/supporters/give` (signed in), `/organizer/supporters` (platform admin). Badge on `/athletes/[id]`.
- 1 baht = 1 XP, never expires. Only money an admin has confirmed counts. Levels are in `lib/supporters.mjs` and `gt_private.supporter_level_v1`; change both together.
- Never affects Rating Point, kyu/dan level, pairing or results. Never show amounts or slips publicly.
- Starts closed. Opening needs a QR and the admin's button. Every review can be undone and is logged.
- SQL: `supabase-migrations/gt_supporters_v1.sql`. Without it the pages show "ยังไม่เปิดรับ".
- Tests: `node --test lib/supporters.test.mjs` and `node tests/supporters-database.mjs`.
- Not built yet: thank-you certificate (LV.3), news thank-you (LV.6), home page name (LV.7), hall of fame (LV.8).
