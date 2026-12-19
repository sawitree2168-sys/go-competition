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

Verification uses real browser rendering at specified CSS viewports, not physical phones/tablets. Device Safari/LINE behaviour has not been verified in this session. The additional 360px and 1024px browser viewports were checked in the follow-up below. No new automated layout tests were added; existing scoring/pairing tests remain unchanged.

## Owner review and next action

- Open `/preview/responsive-ui-v2` on the branch Preview to inspect mobile, tablet and desktop, plus the separate Wallist view.
- Latest UI was verified on Preview only. No main merge, Production deployment, athlete edit or result write occurred.
- Browser export verification and 360px / 1024px viewport checks are complete in the follow-up below. Before release: obtain the owner's visual approval. Physical-device Safari/LINE checks remain untested. Keep any follow-up UI changes on this branch.

## Follow-up: exports and remaining widths — 18 December 2026

- Continued from branch HEAD `e1d44ee13fa77203fb74897ac5a14412b7c0cf21`; no restart.
- Added an explicit generated-file status and a retained “ดาวน์โหลดอีกครั้ง” link to CompetitionPanel. Same generated bytes can be downloaded again without recapturing a changed result; old object URLs are revoked when replaced/unmounted. Existing automatic save and LINE/Facebook save sheet remain in use.
- Added review widths 360px and 1024px.
- 360px real frame: client width 343px equals scroll width; one pairing column; both players aligned. Wallist has all 12 columns and 23 rows, fitted table width 311px equals available width.
- 1024px real frame: client width 1007px equals scroll width; two pairing columns. Wallist width 941px equals available width.
- Download obstacle resolved through the visible generated-file link and the browser's supported file-link download API. Actual PNG/PDF bytes were received and parsed, rather than inferring success from the busy button.
- Initial real downloads: Wallist PNG 2400×3878px (775494 bytes); Wallist PDF three landscape A4 pages (740873 bytes); pairings PNG 2400×5888px (3984771 bytes). All 23 ranking rows were visually present; no player row split between PDF pages. Pairings contains all 11 boards and the bye.
- Visual inspection found one unavailable remote photo becoming a blank square in the pairings export. Added the approved neutral portrait as export fallback; no athlete photo or identity data is changed. Screen-only zoom instructions are excluded from export.
- ESLint and TypeScript: passed for follow-up source. Existing competition tests: 23 passed.
- Follow-up UI code: `ba82e530c6f680a05c563fe9c66f73d378eb55c8`; Preview `dpl_6thcGaGoZwgpeTxvFqbZHDL1ehM8` READY. Final exported files rechecked successfully below.

### Final exported-file recheck (supersedes the earlier download limitation)

- The corrected pairings PNG was downloaded again: all 11 match boards and the bye remain present. The failed remote portrait now shows the approved neutral avatar instead of an empty square. Available original photographs remain unchanged.
- The corrected Wallist PDF was downloaded and all three pages rendered with Poppler and visually inspected: ranks 1–9 / 10–21 / 22–23, complete columns, readable Thai and English, no athlete row split across pages. On-screen zoom instructions no longer appear in the PDF.
- Final file evidence (QA intermediates only; not committed or published as athlete-data artifacts):

| File | Bytes | Shape | SHA-256 |
| --- | --- | --- | --- |
| `pairings-final.png` | 4119810 | 2400×5888px | `f937f4a0ebf52723ca29b2be8b0a54ff3224c5027902663b7434fdbad7a86c13` |
| `wallist-final.pdf` | 738841 | 3 A4 landscape pages | `930d0ef3fe1fab13ee9d7a73b03caf61268a8e42c6ed8abf3ee00212a8506760` |

Remaining acceptance: owner visual review of the Preview. No merge or Production action is authorized.

## Independent visual acceptance pass requested by the owner

Scope: the owner asked the assistant to act as reviewer, rather than asking the owner to perform QA. Continue on the same branch; Production remains prohibited.

Initial verdict: functional checks were passing, but visual hierarchy still needed work. On the actual 390 / 820 / 1440px review frames, the first pairing grid began at document Y 1389 / 1336 / 1459px. Banner artwork, aggregate metrics, status headings and repeated report tools stacked ahead of the primary content.

Changes made:
- Retain overall event metrics in a collapsed summary below the main workspace, so selected-round information remains primary.
- Keep round-specific sheet controls in a collapsed section after the pairing report. PNG/PDF and full-screen controls remain available at the report top.
- Use an optional compact LiveMatchStatus presentation only in CompetitionDashboard. Live messages, counts, percentage, byes, pending review, time, settings and polling are unchanged.
- Keep complete banner artwork beside event details on tablet/desktop, without distortion or empty side gutters. Mobile retains the stacked full artwork.
- Keep the search and round filter on one row where there is room.
- On the smallest phone container, give long names the full seat width beneath a larger square portrait; keep four standings cards per row.
- Shorten the visible photo-option label while retaining the full accessible label; reduce the mobile export toolbar height.

Validation so far: TypeScript passed; targeted ESLint has zero errors and four existing unused-variable warnings. The cached page's deliberate post-hydration URL-tab synchronization is documented at its existing setState line. Competition/report/dashboard/live-message tests: 29 passed. No database, scoring, pairing or result changes.

Final visual recheck on UI commit `c50d0c2caf32800a60f641ba85a92d66ef4c1316`: Preview `dpl_4Rke495gEERsvYE7Rdem9WHqyvEC` READY. All seven changed UI files were checked against local Git blob hashes: no mismatches.

Reviewer verdict: passed within the tested Chrome browser scope, with physical Safari/LINE still unverified. Visual hierarchy and proportions were compared with the approved references; this is not a claim of pixel-identical reproduction.

| Final acceptance check | Observed result |
| --- | --- |
| Pairings at 390 / 820 / 1440px | First grid Y 938 / 928 / 949px; roughly one-third less scrolling than the baseline; 1 / 2 / 3 columns; no document overflow |
| Small phone 360px | No document overflow; 54px square portraits; long names use full seat width and remain complete |
| Landscape tablet 1024px | No document overflow; complete banner art and visible title beside event metadata |
| Wallist at 1024px | Table active by default; fit active; cards secondary; switch to cards and back works |
| Wallist at 360px | Client width 343px; no document overflow; table mounted and fit active |
| Secondary controls | Overall event summary expands with visible metrics; round-document section expands; round 5 sheet opens with 11 board rows and closes |
| Photo dialog | Actual athlete photo opens and closes at 360px |
| Data integrity | Presentation-only changes; no athlete/result/database writes; existing calculations and polling retained |

Export byte/appearance evidence is documented above. These final presentation changes preserve the export route and screen-only layout guards. No main merge or Production deployment was performed. The assistant completed browser QA; the owner's remaining decision is visual/release approval, not a request to repeat the QA work.


## Owner-authorized Production release — 18 December 2026

The owner explicitly authorized immediate website publication after the assistant's QA verdict. This supersedes the earlier Production prohibition for this reviewed UI release. No main merge is required or performed.

- Reviewed UI source: `c50d0c2caf32800a60f641ba85a92d66ef4c1316`.
- Production build: `dpl_8yGuYEGQJz1XiQZ1BtyPQbxB5MNv`, created from reviewed Preview `dpl_4Rke495gEERsvYE7Rdem9WHqyvEC` with target production. Vercel requires rebuilding the Preview with production environment settings before it can be promoted.
- Previous Production deployment retained for rollback: `dpl_BJWjBbHyad3NYLDzzE43jMs2f5a3`.
- Build READY; `go-competition.vercel.app` alias verified to resolve to `dpl_8yGuYEGQJz1XiQZ1BtyPQbxB5MNv`.
- Live Production browser check: new compact layout and summary present; Wallist active by default with 23 athlete rows; cards secondary; pairings separate with 11 boards and round-document controls; no document horizontal overflow at desktop viewport. Previous five-width Preview QA remains documented above.

## Homepage proportions follow-up — 18 December 2026

Owner asked to implement the review of the three homepage screenshots.
UI commit: `1f14eacf23731a07d9b05a62936ce48894267b71`.
Preview: `dpl_2paNcuFL4YDSRsBgTencSe4Lwmgh`, READY.
URL: https://go-competition-o5pw9bjd3-sawitree2168-sys.vercel.app/

- Consolidated HomeNews rules; three columns remain, news artwork 16:9, new-dan photos square with contain; three-line headlines and footer dates.
- Removed the inline TournamentList style block and conflicting desktop news overrides; section/control proportions live in scoped directory CSS.
- Event directory has one card frame, compact 12px padding, 18px mobile title, wrapped status controls and 44px controls; search/select retain 16px text.
- Archive album and results links share an outer card without nested anchors. Increased narrow-screen title/metadata legibility.
- Fixed mobile nav height and active-tab sizing; retained safe-area body spacing.
- Added home/directory and 430px options to the existing real-page review iframe.

Validation: ESLint and TypeScript passed; local Next production build passed; remote Preview READY; all seven source Git blob hashes match local bytes. Scoped connector fetch of Preview homepage returned HTTP 200.
No database or athlete/result writes. No Production deployment for this follow-up.

BLOCKED: browser redirects Preview requests to generic vercel.com authentication. Automatic approval review denied that origin because unrelated account information could be exposed. A scoped, temporary Preview alias link still redirected and was denied. Stop automatic browser/auth retries; user authorization for that sign-in scope is needed before further browser QA. Local Chromium is unavailable and official Playwright browser download returned 403; local dev server cannot be reached from the remote browser.
Do not claim the 360/390/430/820/1440px visual checks passed for this commit. Production stays on the previous reviewed release until those checks can be completed. Do not disable deployment protection.

## Completed browser QA after owner authorized Vercel sign-in

The owner explicitly authorized Vercel browser sign-in, then completed email and authenticator verification through browserAuth. Preview is now accessible; the earlier blocked visual QA limitation is resolved.
- Actual home page iframe reviewed at 360 / 390 / 430 / 820 / 1024 / 1440 CSS widths. Document client and scroll widths match at all sizes. News and archive retain three columns.
- Mobile event title 18px; event has one 1px border, event grid has no outer border/padding. Mobile nav measured 64px.
- Archive search ZEER shows three matching archived entries; card/list toggle works. News category new-dan and month/year filtering work. News list/card toggle works.
- New-dan image measured 100×100px at 390 frame, object-fit contain; photo dialog opens with correct athlete title and closes.
- Directory search and list/card toggle work; no result/scoring writes.
- Found legacy theme forcing search min-height to 56px. Final UI commit `259caf5defea1e48116f0fa220984dbe6e084669` applies scoped 44px minimum with precedence. Final Preview `dpl_BvSAikv1E3iboXRshogG9RPf6EUR` built and was browser checked: search exactly 44px high, 16px font; document 373px client/scroll at 390px iframe.
- Prior seven published files were verified by Git blob SHA. Final stylesheet blob matches local bytes: `69f355c5e79fb7502a1e4cbec393e4e4e30acbeb`.
- Physical phone Safari/LINE remains untested; these are Chrome iframe checks.
- Production build requested from final reviewed Preview under the owner's existing publish-after-QA authorization: `dpl_Fvix51PTLLroUBZvuev8uU58WV9e`. Previous production `dpl_8yGuYEGQJz1XiQZ1BtyPQbxB5MNv` remains rollback candidate. Production alias and live post-release checks are pending.

### Homepage proportions Production release verified
- Production `dpl_Fvix51PTLLroUBZvuev8uU58WV9e` READY; Vercel confirms alias `go-competition.vercel.app` assigned, no alias error.
- Browser opened https://go-competition.vercel.app/preview/responsive-ui-v2 and selected the actual homepage at 390px. Live measurements: document client/scroll 373/373px, search height 44px, nav height 64px, event border 1px; news and archive each three columns. Screenshot visually confirms compact cards and square new-dan photographs.
- No changes to main branch, database, scores or athlete records. All application changes remain on the existing responsive UI branch, published through the reviewed Vercel deployment.

## Athlete profile fixes by Claude — 19 December 2026

Branch `fix/athlete-profile-v2`, on top of `d97a0b2`. Presentation only; no database writes.

- `.gt-light-zone` (theme.css): profile content and `/account` keep light colours when the site is in dark mode. The profile is designed on white cards; text inherited the dark-mode ink and vanished. Use it for any page built the same way.
- ELO card: chart and score history are collapsed behind one button, so the results tabs move up about 1,400px on phones. Divisions of one event are all named.
- Results table: round results open as a full-width row (was inside a 23% column). No table when there are no results. Award and division words do not break mid-word.
- Kyu level pill in the profile header: `lib/profile-level.ts` (ELO card level first, else the latest kyu division).
- Profile banner is 240px high on wide screens (`AthleteHomeBanner compact`); other pages unchanged.
- `/account`: statistics say "ทุกปี"; history opens the rounds tab (`#rounds`); Portfolio is shown as "เร็ว ๆ นี้" until its page exists.
- Checked in Chrome at 320 / 360 / 390 / 820 / 1440px, light and dark, with a snapshot of real data. Safari and LINE on real phones not checked.

## Acceptance of four follow-up branches by Claude — 19 December 2026

Branches: `feat/homepage-responsive-audit-v2`, `feat/dan-responsive-audit-v2`, `feat/account-responsive-audit-v2`, `feat/submit-results-responsive-v2`. Merge and Production release authorized by the owner after acceptance. UI only; no database, ELO, GAT POINT or payment changes.

Checked at 320 / 360 / 390 / 430 / 768 / 1024 / 1366 / 1920px in Chrome (Playwright), before and after, against a local mock server with a read-only snapshot of public data. `/account` used a mock account. Safari and LINE on real phones not checked.

Fixed during acceptance:
- Home: banner no longer shows navy slivers; banner and content share the same edges from 768px up; the stray arrow under the mobile shortcuts is hidden.
- New dan (`/dan?tab=new`): the month filter ran off the screen on narrow phones.
- Directory cards on phones (two per row): text 12px or larger, 44px buttons, star beside the main button.
- Submit results: all text inputs stay at 16px (smaller makes iPhones zoom in on focus); collapsed sections have 44px headers.

## Athlete directory cards — 19 December 2026 (evening)

- The owner found two per row too few and liked the card layout on thailandgo-superseries.ai.studio. `AthleteCards` (`components/AthleteDirectory.tsx`, `components/AthleteCards.css`): level and wins on top, 4:5 photo, name, GO ID, losses and events, then links. 3 per row on phones, 4 from 600px, 5 from 1000px, 6 from 1440px. Do not go back to two.
- Name and surname stay on one line in cards and table (`SingleLineName` shrinks long names); the GO ID is on its own line. Four per row on a phone would shrink names to about 8px.
- ELO ranking cards are four per row again, as in `docs/KYU_LEVEL_AND_EXAMS.md`.

- The directory table shows every column on a phone without sideways sliding (`.ath-table`): photo with name and GO ID, level, wins, losses, links. Athletes without results show "–", not 0.
