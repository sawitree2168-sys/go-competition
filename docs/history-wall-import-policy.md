# Wall lists and athlete statistics

A published wall snapshot and central match statistics are separate records. Publishing a snapshot alone does not populate athlete profiles or head-to-head results.

For each event and division:

1. Keep the original snapshot, source URL, and contributor credit.
2. Resolve every round token to a player in the same division. Validate reciprocal opponents, opposite outcomes, and walkover flags. Separate byes from played games.
3. Reuse a unique, confirmed GO identity. Keep ambiguous names in identity review; never auto-merge a fuzzy match.
4. Import a pair once into central matches and retain the source placing observation. Skip existing divisions to avoid duplicate statistics. Refresh central standings after the import.
5. Verify the public wall, athlete round history, placing, and head-to-head record before marking the intake imported.

Association data is a reference for the applicable facts. It must not erase independently verified round results from an organizer wall list or parent photo. Conflicting facts require review with both sources retained.

## Repair verified on 2026-12-09

The Best of Gen: 15 divisions, 124 played matches, 13 byes, 3 walkovers.
The Best of Rank: 15 divisions, 373 played matches, 36 byes.
Buddy Go x Piyachat: 9 divisions, 382 played matches, 18 byes, 3 walkovers.

Total: 39 previously empty divisions, 952 match entries (879 played, 67 byes, 6 walkovers). Existing divisions were skipped. Import batches use `published-wall-20261209-*`; each batch records its source snapshot. Thirteen distinct unresolved identities remain in review. Rank 15 Kyu A was initially held because round-two credits conflict. The owner subsequently authorized using the official summary: imported 44 reciprocal played pairs and two independent walkover credits, preserving the source scores and ranks without inferring a head-to-head winner for that round. This adds one division and 46 entries to the repair totals above. Walkovers and byes remain visible but are excluded from played-game statistics and opponent meeting counts.

The public updates summary must count distinct matches in linked imported divisions, regardless of the batch that originally supplied them. Joining both players must not double the match count.
