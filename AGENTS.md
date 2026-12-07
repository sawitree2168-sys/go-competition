<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Approved results presentation

The owner approved the shared results pattern on 6 December 2026. Read `docs/results-pattern.md` before changing competition results UI. Use `ResultsContent`/`EventResults` from `components/ResultsPattern.tsx` for athlete standings across news, live events, archives and organizer reports. Keep four card columns and the default fitted full wall list; do not implement page-specific alternatives.

# Athlete profile and portfolio (structure approved, visual design pending)

Read `docs/athlete-profile-v1.md` before changing athlete profile, account or portfolio code. The owner approved the structure and functions on 7 December 2026 but will send a new visual design. Keep business logic (`lib/portfolio/*`, `lib/awards.ts`), database (`supabase-migrations/gt_athlete_portfolio_v1.sql`), API (`app/api/portfolio/*`) and UI (`components/athlete-profile/*`, `components/portfolio/*`) separate, keep the PNG slot names in `lib/profile-assets.ts`, and do not invent a new look without her design reference.
