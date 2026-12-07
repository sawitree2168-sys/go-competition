<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Approved results presentation

The owner approved the shared results pattern on 6 December 2026. Read `docs/results-pattern.md` before changing competition results UI. Use `ResultsContent`/`EventResults` from `components/ResultsPattern.tsx` for athlete standings across news, live events, archives and organizer reports. Keep four card columns and the default fitted full wall list; do not implement page-specific alternatives.

# Approved athlete profile design system

Athlete Profile UI V1 was approved on 7 December 2026 as the shared standard. Read `docs/athlete-profile-v1.md` before changing athlete profile, account or portfolio UI. Reuse `components/athlete-profile/*`, keep the PNG slot names in `lib/profile-assets.ts`, and do not redesign.
