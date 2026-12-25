# Supporter Rank (ระดับผู้สนับสนุน)

Owner approved the look on 26 December 2026. Separate from company sponsors (`/sponsors`).

- Pages: `/supporters` (public), `/supporters/give` (signed in), `/organizer/supporters` (platform admin). Badge on `/athletes/[id]`.
- 1 baht = 1 XP, never expires. Only money an admin has confirmed counts. Levels are in `lib/supporters.mjs` and `gt_private.supporter_level_v1`; change both together.
- Never affects Rating Point, kyu/dan level, pairing or results. Never show amounts or slips publicly.
- Starts closed. Opening needs a QR and the admin's button. Every review can be undone and is logged.
- SQL: `supabase-migrations/gt_supporters_v1.sql`. Applied 26 Dec 2026.
- Tests: `node --test lib/supporters.test.mjs` and `node tests/supporters-database.mjs`.
- Built perks: badge (1), name list (2), thank-you certificate drawn in the browser (3), larger name (5), gold frame (7), hall of fame on `/supporters` (8). Done by the owner by hand: activities (4), news thank-you (6).
- Text rule from the owner: running costs are examples, never a promise of how each baht is spent.
- Slip privacy (`gt_supporters_v2.sql`, applied 26 Dec 2026): a slip is opened only by its signed-in owner (`/account/supporter`) and platform admins. Accounts on the shared default password, admins included, are locked out until they set their own. The badge is public on `/athletes/[id]` and `/athletes/history/[goId]`; amounts and slips never are.
