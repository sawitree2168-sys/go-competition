# Public visit statistics

Owner approved on 19 December 2026. SQL: `supabase-migrations/gt_public_visits_v1.sql`.

- `public.gt_public_visits_v1()` is the only public source. It is cached in the database for 5 minutes; the browser keeps it 10 minutes per tab. Do not add other queries or polling.
- Shown: the row under the site bar (`PageStrip`: back, home, and the count of this section, or of this event from 100 views), footer total (`FooterVisits`), `/stats/visits`, and news articles with 100+ views (`PageVisits`).
- `visitSection()` in `lib/public-visits.ts` mirrors the SQL groups; change both together.
- Say "ครั้ง", never "คน": openings are counted, not people.
- Never public: account, login, registration, applications, result submission, prize money and payouts, the menu, staff pages, per-athlete views, per-day views. Full figures stay on `/organizer/usage`.
- A new public page counts as `view_other` and is not in the total until it is added to `gt_private.public_visit_group_v1`.
