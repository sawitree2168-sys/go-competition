# Merging duplicate GO IDs (reversible) — 19 December 2026

Owner rule: same first and last name is not enough (siblings, twins, namesakes). Compare events, divisions, places and opponents; merge only with evidence, keep the old data, and be able to split again.

- `gt_private.identity_merge_v1(keep, drop, evidence)` — database owner only. Refuses different names, both IDs in one division, a dropped ID with an account, or ELO on both.
- `gt_private.identity_merges_v1` — full copy of the affected rows before the merge (`snapshot`) and exactly what moved (`moved`). Never delete rows here.
- Undo: `/organizer/platform#identity-merges` → "แยกกลับ" (`gt_admin_identity_merge_undo_v1`). Results added after the merge stay with the kept ID.
- Old profile links redirect through `gt_merged_go_id_v1`.
- Do not merge IDs by editing matches directly; that cannot be undone.

## ถามเจ้าของบัญชี (19 ธ.ค. 2569)

Design approved by the owner. When results under the same name *may* belong to an athlete who has an account, do not merge: ask.

- Add a question: `select gt_private.identity_ask_v1(keep_go_id, other_go_id, review_only)`. `review_only = true` when both IDs have accounts.
- The card shows on `/account` (`app/account/IdentityAsk.tsx`), one event per screen. RPCs: `gt_my_identity_question_v1`, `gt_answer_identity_question_v1`.
- All "ใช่" → merged at once through `identity_merge_v1` (reversible). All "ไม่เคยไป" → kept apart, never asked again. Mixed or unsure, or a merge the database refuses → the owner decides at `/organizer/platform#identity-answers` (`gt_admin_identity_decide_v1`).
- Changing an answer after a merge splits the IDs again. Every answer is logged in `gt_private.identity_answer_log_v1`.
- Keep the wording gentle: no blame, "ไม่แน่ใจ" always allowed, never ask for a password or money.
- SQL: `supabase-migrations/gt_identity_questions_v1.sql`.

เลขดั้งประมูล: the number sits on a separate “(ชื่อ)” GO ID until the buyer passes. After the association announces the pass, merge it into the athlete’s own GO ID with `identity_merge_v1(own, bracketed, evidence)`; the dan number moves too and comes back on undo. SQL: `supabase-migrations/gt_dan_exam_v1.sql`.

## สะกดชื่อต่างกัน แต่ครูยืนยันว่าเป็นคนเดียวกัน (19 ธ.ค. 2569)

`select set_config('gt.merge_owner_confirmed','yes',true)` in the same statement/transaction, then `identity_merge_v1`. Only after the owner says so. Keep the ID that has an account.

- Both IDs with ELO: the games are replayed as one person in a new draft run (`moved.elo_run`); only this athlete's published score changes. Opponents move by a few points once the owner publishes that draft at the ELO admin page.
- The dropped ID's kyu registry number (K…) is linked to the kept ID. Undo restores the IDs, both scores and the registry link.
- Example: ภัทรดนัย จิระโชติตระกูล GO243260826 → จิรโชติตระกูล GO313260826 (merge 20).
- SQL: `supabase-migrations/gt_dan_promotions_v1.sql`.

## ผลที่ยังไม่มี GO ID และชื่อใกล้เคียง (25 ธ.ค. 2569)

Owner rule: sure there is no duplicate → a new ID; not sure (spelling, siblings, twins, English spelling) → ask, never decide by name.

- `gt_name_similar_v1(name)`: spelling (≤2 letters), swapped name, or Thai/English sound. Used only to ask. UI: `components/NameNotFound.tsx` (one card for every page).
- `gt_new_person_v1(name, foreign, not_me)`: sign-up issues an ID only after "ไม่ใช่" to every similar name. "ไม่แน่ใจ" → `gt_name_help_v1` → `/organizer/platform#name-help`.
- Results without an ID (`local:…`): `select gt_private.identity_ask_local_v1(local_id)` prepares questions (`kind = 'link'`); holders without an account are asked at first sign-in. ใช่ → joined; ไม่ใช่/พี่น้อง from everyone asked → new ID; anything else → owner decides. Undo log: `gt_private.local_person_moves_v1`.
- Thai athletes: `full_name` is Thai and used for pairing. English names live in `gt_private.athlete_names_en_v1`; only foreign players have an English main name.
- Test: `node tests/name-check.mjs`. SQL: `gt_athlete_names_en_v1.sql`, `gt_name_check_v1.sql`, `gt_identity_local_v1.sql` (run in this order, before merging the web change).

## ผลแข่งที่มีแต่ชื่อต้น ไม่มีนามสกุล (26 ธ.ค. 2569)

SQL: `supabase-migrations/gt_first_name_confirm_v1.sql`. Wording: `components/FirstNameOnly.tsx` (owner's text).

- After importing such a sheet, note every row: `select gt_private.first_name_result_v1(event, division, sheet_name, go_id, guess, evidence)`.
  - `guess = false`: nobody known; the ID holds only this result. Anyone with that first name is asked at sign-up, or on `/account` once they have an account (trigger on `gt_athletes`).
  - `guess = true`: matched from nearby divisions; the ID's holder is asked. "ไม่เคยไป" takes the result back out automatically and it gets its own ID.
- A later sheet with a full name whose first name equals a first-name-only person goes to review instead of getting a second ID.

## งานเดียวกันถูกนำเข้าสองครั้ง (26 ธ.ค. 2569)

The association may post an event in its sheet that we already have from the organizer (TGS SUPER FINAL, 164 games counted twice).

- The nightly sync now skips an event when 90% of its games (4+) are already in the history: `gt_private.sync_duplicate_events_v1`. Skipped IDs are in `association_sync_log_v1.summary.duplicate_event_ids`.
- Take out a duplicate: `select gt_private.history_event_dedupe_v1(event_id, array['event that stays', …], reason)`. It refuses unless every game exists in the events that stay. Undo: `gt_private.history_event_restore_v1(event_id)`.
- SQL: `supabase-migrations/gt_history_duplicate_events_v1.sql`.
