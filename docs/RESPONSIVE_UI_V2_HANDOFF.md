# GO TOURNAMENT — Responsive UI V2.0

## Authorized scope — 18 December 2026 (Asia/Bangkok)

- Repository: `sawitree2168-sys/go-competition`
- Branch: `feat/tournament-responsive-ui-v2`
- Starting commit: `b4dffd71245a2cbd22e7e8fe44012e1c0f47fee3`
- Push and Vercel Preview authorized. **Do not merge to main or deploy/promote to Production without the owner's approval.**
- Presentation only: preserve athlete data, pairing, historical results, standings, points and rules.

## References recovered from the approved design conversation

| Device | Library source |
| --- | --- |
| Mobile | `หน้าการแข่งขัน ZEER GO KYU WAR 2026.png` — `libfile_f430a58351908191b362d4ae377b6cd7` |
| Tablet | `หน้าจอจับคู่แข่งขันหมากล้อม ZEER GO.png` — `libfile_b4ad2c4b6b748191a66858377e8e3b7c` |
| Desktop | `หน้าจอจับคู่การแข่งขันโกะ ZEER GO KYU WAR.png` — `libfile_d426be29148c8191860ff6ffc96845ec` |
| Review notes | `รีวิว UI GO TOURNAMENT ภาษาไทย.png` — `libfile_1216acbe1c648191b6d0e1010400c89f` |

Spacing reference: https://thailandgo-superseries.ai.studio/ — inspected live. Use the images for composition, not their illustrative names, scores or sample results.

## Implementation

- Continued the existing MatchReport / StandingsReport / ResultsContent implementation.
- Pairings: compact square portraits beside athlete identity, one match per row on narrow containers, two on tablets and three on wide desktop containers. Header identifies table, round and existing recorded result. Explicit result colours distinguish the winning side without changing results.
- Screen-only card rules do not replace the existing fixed-width export layout.
- Compact event metrics, filters, banner metadata, report toolbar and file buttons; preserve 44px control targets and 16px form text.
- StandingsReport now defaults to table even when a caller omits the view. ResultsContent stays the single wall-list/card renderer, four athlete cards per row. Pairings remain a separate report.
- `/preview/responsive-ui-v2` embeds the actual competition page at 390 / 820 / 1440 CSS pixels, with pairings and standings choices. It does not duplicate reports or seed any data.

## Verification checkpoint

- ESLint on changed TypeScript component: passed.
- `npx tsc --noEmit`: passed.
- Existing competition-day, competition-dashboard and competition-report tests: 23 passed.
- Local production build: passed (Next.js compile, TypeScript and all 69 static pages).
- Preview `c41008611894b83915871e683591fef7988809f3`: READY. Browser inspected the actual ZEER event in 390 / 820 / 1440px iframes. No document horizontal overflow; match grids are 1 / 2 / 3 columns. Real Thai / English long names exposed uneven vertical player alignment and a 24px heading override; follow-up screen CSS aligns both seats at the top and sets report headings to 18px (16px on phones).
- Final UI code Preview: `fe17185eefc5d69a6e18f1c64a8ecd516419248a`, deployment `dpl_4DPDxS4v9v9Ppb1tu6pUj7DkGdtL`, READY. See the completed browser checks below. User visual acceptance is still pending.
- No database mutations, migrations, score edits or Production actions.

## Continue from here

1. Read `AGENTS.md`, `docs/results-pattern.md` and this file.
2. Verify current branch HEAD; preserve newer changes, never reset to the starting commit.
3. Inspect Preview at all three review sizes, also 360px and tablet portrait/landscape.
4. Verify Wallist default, second card view, search and round/pool filters, photo zoom/hide, full-screen close, zoom reset, PNG/PDF and real ZEER / Buddy / archive results.
5. Record actual checks and limitations below. Fix issues on this branch, update Preview, then send the owner the Preview URL for review.

## Deployment notes

- The first Preview failed because the tool transport truncated a long stylesheet; corrected in `c410086`. All seven published files were checked by Git blob SHA against the locally tested bytes.
- Preview target uses Vercel API default (omit `target`); never set `target: production`. API literal `preview` is rejected.
- Branch alias: `go-competition-git-feat-tournament-resp-4887f8-sawitree2168-sys.vercel.app`.
- The preview is protected by Vercel Authentication. Use the connected account or a short-lived share link; do not disable protection. No access secrets are stored in source.

## Browser QA — final UI code `fe17185`

| Check | Observed result |
| --- | --- |
| Actual page in 390px frame | 1 match column; document client/scroll widths equal; heading 16px; both player seats start at the same Y coordinate |
| Actual page in 820px frame | 2 match columns; heading 18px; seats align |
| Actual page in 1440px frame | 3 match columns; no document horizontal overflow; seats align |
| Real names | Long Thai and English names wrap without clipping; square portraits preserve the full image |
| Search and round | Select round 1, search Piyachinda: exactly one real board, both opponents and the recorded result shown; clear search and latest round restore the list |
| ZEER Wallist default | Table active, card button second; 23 athletes and 12 columns |
| Mobile fitted Wallist | Rendered table width 341px equals available width; all 12 columns visible; + increases scale, fit restores it |
| Full-screen | Report expands to available iframe viewport; close returns to the original view |
| Round popup | Names the real opponent and result; closes without closing the report |
| Photo popup | Actual loaded photograph uses object-fit contain; closes correctly |
| Hide photos | Direct-page pointer checkbox works; keyboard also hides photos in the review iframe; results remain mounted |
| Standings cards | 4 columns on narrow screen, 23 ZEER cards; separate from match boards |
| Shared imported results | Buddy source: default Wallist, 32 athletes, 12 columns; cards remain 4 columns. Switching to ZEER returns to Wallist |
| PNG / PDF generation | On the direct event page both buttons entered busy state, then returned idle with no error alert. **Downloaded bytes and exported page appearance remain unverified**: browser download-event waits timed out; the environment blocks the browser download-manager URL. Do not label export acceptance passed |

Verification uses real browser rendering at specified CSS viewports, not physical phones/tablets. Device Safari/LINE behaviour and 360px / rotated 1024px views have not been verified in this session. No new automated layout tests were added; existing scoring/pairing tests remain unchanged.

## Owner review and next action

- Open `/preview/responsive-ui-v2` on the branch Preview to inspect mobile, tablet and desktop, plus the separate Wallist view.
- Latest UI was verified on Preview only. No main merge, Production deployment, athlete edit or result write occurred.
- Before release: verify actual PNG/PDF files in an allowed browser/download-capable environment, inspect 360px and tablet rotation, and obtain the owner's visual approval. Keep any follow-up UI changes on this branch.
