# Merging duplicate GO IDs (reversible) — 19 December 2026

Owner rule: same first and last name is not enough (siblings, twins, namesakes). Compare events, divisions, places and opponents; merge only with evidence, keep the old data, and be able to split again.

- `gt_private.identity_merge_v1(keep, drop, evidence)` — database owner only. Refuses different names, both IDs in one division, a dropped ID with an account, or ELO on both.
- `gt_private.identity_merges_v1` — full copy of the affected rows before the merge (`snapshot`) and exactly what moved (`moved`). Never delete rows here.
- Undo: `/organizer/platform#identity-merges` → "แยกกลับ" (`gt_admin_identity_merge_undo_v1`). Results added after the merge stay with the kept ID.
- Old profile links redirect through `gt_merged_go_id_v1`.
- Do not merge IDs by editing matches directly; that cannot be undone.
