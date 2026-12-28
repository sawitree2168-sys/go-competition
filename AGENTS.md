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

# Duplicate GO IDs

Before merging or splitting athlete GO IDs, read `docs/IDENTITY_MERGE.md`. Same name alone is never enough, and every merge must be reversible.

# Kyu level and exams

Before changing how a kyu level is worked out or shown, read `docs/KYU_LEVEL_AND_EXAMS.md`. Exam passes are never mixed with competition results.

# Public visit statistics

Before changing the public view counts, or which pages are counted in them, read `docs/PUBLIC_VISITS.md`.

# Admin by chat

When the owner asks in chat to change an institution or a teacher, read `docs/ADMIN_BY_CHAT.md`. The signed-in admin page stays as the second way.

# Yellow cards

Before changing warnings (ใบเหลือง), read `docs/YELLOW_CARDS.md`. Cards are records only: never change points or results from them.
