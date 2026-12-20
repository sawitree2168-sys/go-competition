# Approved results presentation — 6 December 2026

Owner approval: Sawitree approved `/preview/results-pattern` and requested this pattern across the entire website. That route remains the saved reference, not a separate prototype implementation.

## Single implementation

- `components/ResultsPattern.tsx`: `ResultsContent` is the shared card/table renderer. `EventResults` supplies a CompetitionPanel when there is no surrounding one. The default export is the saved demonstration.
- `components/ResultsPattern.module.css`: shared presentation. Exactly four athlete cards per row on mobile and desktop. Portraits, compact rank/win badges, name, institution and scores follow the approved reference.
- Wall lists start shrunk to the available width with every column visible. Use `FitZoom` (initial factor 1), retain zoom out / fit / zoom in and fullscreen. Never substitute a sideways-only scrolling table or responsive row cards.
- News, public results, archive wall lists, live StandingsReport, legacy CrossTable (including organizer reports), and PhotoCards results mode all use this renderer. Preserve search, pools, exports, photos and source-specific awards in adapters.

## View order (owner request, 18 December 2026)

Every competition result opens on the wall list. Button order is always `☷ ตารางวอลิส` first, `▦ แบบการ์ด` second, on every results page (competition page, division, news, GO FAN, institution, archive). People know the wall list; the cards are new to them and are the optional second view. Pairing boards (one card per table) are not results and keep their own default.

## Institution tracking (owner request, 20 December 2026)

`/institution?v=tracking` opens on the shared wall list with ONLY the institution's own athletes, every division in one table (`TrackingWall.tsx`, `division_label` replaces the institution line). Places and opponent numbers stay those of the whole division. Whole-division lists belong to the results page.

The institution results page (`InstitutionEventResults`, scope "mine") uses the same one-table-per-event rule, opens on the institution's own students and lists the 5 newest events first ("ดูเพิ่ม" loads more). The legend is shown once per page (`hints={false}` on each table). How-to texts for teachers: `InstitutionGuide.tsx` — when a button or menu in the portal is renamed, update the guide too.

## Data invariants

Do not change pairing, sorting, scores or tie-break calculations as a presentation change. Use existing live wallCell/crossTable results and exact imported history tokens. Keep opponent numbering stable when searching, distinguish pools, preserve walkover markers, explicit missing source ranks, byes, withdrawals and unknown values. Do not manufacture statistics, ranks or photos. Pair-by-pair match reports are a different data format and must not be converted to invented standings.

## Verification

Verify four columns at narrow widths, complete fitted wall columns before zoom, fullscreen and zoom reset, image toggle, PNG/PDF export, and actual data from Buddy Go, ZEER and archive sources. The saved example must use the production component, so a future local fix cannot leave other pages with a separate template.
