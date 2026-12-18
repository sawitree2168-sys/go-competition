<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Approved results presentation

The owner approved the shared results pattern on 6 December 2026. Read `docs/results-pattern.md` before changing competition results UI. Use `ResultsContent`/`EventResults` from `components/ResultsPattern.tsx` for athlete standings across news, live events, archives and organizer reports. Keep four card columns and the default fitted full wall list; do not implement page-specific alternatives.

# News workflow

Before adding, editing or checking site news, read `docs/NEWS_WORKFLOW_V2.md` (shared by ChatGPT and Claude). News lives in `public.gt_site_news_v1`; never hard-code news items in code.

# Live match status

Before changing the public live status, its messages or the LINE OpenChat button, read `docs/LIVE_MATCH_STATUS_V1.md` (shared by ChatGPT and Claude). Do not add another polling loop or a second results table.

# Online match center and ELO eligibility

Before touching online events, player-reported results, playing-site IDs or ELO badges, read `docs/ONLINE_CENTER_BACKEND_V1.md` (shared by ChatGPT and Claude). `gt_private.elo_status_v1` is the only place that decides whether an event counts for ELO.
