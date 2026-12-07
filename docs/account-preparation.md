# Athlete account preparation

Athlete profiles, results and certificates already exist before the first sign-in. Account preparation creates an Auth user and links the existing athlete without creating a session or modifying existing credentials.

Platform owners/admins can paste up to 100 GO IDs into the event overview, inspect account readiness, and prepare unlinked athletes in batches of ten. Every target must already be registered in that event. Existing linked accounts are inspected and skipped; ambiguous or inconsistent records require review. Passwords stay server-side and are loaded from the existing athlete default configuration. Preparation does not count as a first sign-in.

`prepare-athlete-accounts` validates the calling JWT through Auth and checks active platform staff records. It does not trust user metadata for authority. `preview` is read-only; `prepare` accepts at most ten targets. No sessions or credentials are returned.

Trusted maintenance connections can instead create an exact-target job using service-only `gt_create_account_preparation_job_v1`. Its random 256-bit capability expires after 15 minutes, is stored only as a hash, and atomically transitions from pending to running on first use. `run_job` cannot change the preauthorized targets. Results and completion time remain in the private job table. Interrupted jobs must be investigated before issuing another job; a new job safely skips already-linked accounts. Never commit job tokens or include them in reports.

The existing identity validation, advisory lock, linking, easy-account registration and preparation audit commit in one database transaction. On failure the worker removes only its own new, provably unlinked Auth user. An uncertain response never triggers deletion of an account linked to an athlete.

Deployment: apply `supabase-migrations/gt_account_preparation_v1.sql`, then deploy `supabase/functions/prepare-athlete-accounts/index.ts`. The function validates JWTs itself for staff actions and a single-use job capability for maintenance actions. Database helpers are executable only by `service_role`; the job table is private, with RLS enabled and no anonymous/authenticated grants.

Validation: `node tests/account-preparation.mjs`, `npx tsc --noEmit`, targeted ESLint, and `npm run build`. Live anonymous preview and invalid/replayed job requests must fail without creating accounts. Inspect `auth.users.last_sign_in_at` separately from preparation audit entries.

7 December 2026: backend deployed and privileges checked. The owner explicitly approved publishing to GitHub/Vercel and creating/linking the remaining 79 accounts. Provisioning results must be verified against both athlete links and Auth records before reporting completion. The initial browser-assisted account for GO003011226 was completed separately before this change.
