# Results and athlete statistics V3

Approved by the owner on 10 December 2026 after the read-only audit. Original results remain the evidence; this release does not guess identities or repair uncertain historical matches.

## Behavior

- Count distinct canonical Event IDs, distinct divisions within events, and actual played games independently. Byes, walkovers and double forfeits remain visible and are excluded from played W/L/D and win percentage.
- Public profile, account summary, athlete directory and head-to-head share the same merger and statistics functions. Read all years; the profile offers a year filter.
- Group an athlete's divisions under one event. Show every verified placing, including places outside awards. Awards count only when event-specific rules or administrator-supplied evidence have been confirmed; absent rules remain unknown.
- Existing live/history Event aliases, division/pool aliases and approved game aliases are explicit database identities, never inferred from titles, dates or similar names.
- Source scores, SOS/SOSOS, institutions and ranks supplied through the new review flow are retained separately and projected into public walls and refreshed standings. Missing source ranks stay unknown. Source tokens follow the known original opponent ranks.
- Historical unresolved identities appear in `/organizer/results-audit`. Linking requires an administrator's explicit GO ID selection and evidence; it reuses the person/account, retains an audit trail, and refreshes the affected divisions atomically.
- The 12 pre-existing name-based account/history links are frozen for review. A new name match cannot silently create another link.

## Photo review

`gt_photo_review_v3` takes the existing submission, explicitly selected Event ID and GO IDs, selected original rounds and optional original standings. Reuses an existing event; live-event supplements use a `site:` source alias to the original `web:` Event. Pools have a source label and share a division identity for totals.

The submission is locked and its update timestamp checked before approval. Identical payload retries do nothing; an existing identical game is reused; conflicting outcomes/opponents are rejected. Game identities do not depend on upload batch or source row order. No new GO ID or login account is created.

A failed identity check, duplicate conflict or standings refresh rolls the transaction back. The `imported` workflow status requires the administrator to confirm complete transcription, all draft rounds selected and all declared divisions covered. Partial work stays in processing. Credit consent fields are retained. Existing `approved` submissions are labelled approved rather than claimed to have completed statistical import.

## Migrations and rollback

Apply the three `results_*_v3` migrations before deploying the application. Existing tables and results are not rewritten by these migrations. Only the historical link resolver, public athlete GO ID resolver, all-year live-history adapter and scoped standings refresh are replaced; original definitions are captured in `tests/results-v3-rollback.sql`.

Private pre-change result-table snapshots were saved outside Git. All cells in six result tables were restored and verified in isolated PostgreSQL. This is a targeted result-data backup and function rollback, not a claim of a full-project/PITR backup.

The rollback script refuses to drop V3 audit/schema data after an import or identity decision. In that situation roll back the application only and retain the additive schema; review data restoration separately. Never delete newly approved evidence to reverse a UI release.

## Verification

- `node tests/profile-merge.mjs`
- `node tests/head-to-head.mjs`
- `node tests/site-history-identity.mjs`
- `node --test lib/athlete-profile.test.mjs lib/history-wall-identities.test.mjs lib/athlete-match-history.test.mjs`
- `node tests/results-v3-database.mjs` (isolated PostgreSQL through pinned PGlite)
- `node tests/results-v3-backup-restore.mjs DATA_SNAPSHOT SCHEMA_SNAPSHOT` (private snapshots, not committed)
- `npx tsc --noEmit`, scoped ESLint, `npm run build`, and post-deployment public profile/wall checks.

The database tests cover retry, stale edits, outcome conflicts, original rank 19 and scores, missing ranks, draw/bye, identity decisions without new accounts, source-rank cache projection, atomic refresh failure rollback, live Event aliases, and anonymous/admin permissions.

## Browser checks

The protected preview was checked with real public athlete data in 360, 390 and 1440 pixel frames. The athlete with two Friendship divisions displayed one Event and 11 played games, with one shared event cell in table mode. The original places 19 and 27 remained visible. All three frame documents had equal scroll/client widths. Opponent profile and head-to-head links opened in the round dialog; wall zoom and fit reset worked. The responsive test-only route is removed from the production commit.

## Evidence still required

The audit found 69 summary rows flagged as awaiting rounds across two events, 294 historical people used in games without a GO ID, and 18 candidate duplicate groups. These remain review work, not automatically corrected facts. The new admin report reads current counts. Original images and identity evidence are required before changing any uncertain record; no matches or winners were invented in this release.
