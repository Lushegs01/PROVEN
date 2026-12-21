# PROVEN

Professional identity, evidence, verification, assessment and recruitment in one Next.js application.

**Status: substantial pilot implementation, not release accepted.** The supplied master prompt is the requirements baseline; its referenced PDF was not attached. Supabase and external services are not configured in this workspace. The app deliberately exposes a labelled, read-only illustrative workspace until connected. It never persists demo records as real achievements.

## Run locally

Prerequisites: Node.js 22+ and npm. This checkout was built with Node 24.20.0. Dependencies are pinned by `package-lock.json`.

```powershell
npm ci
Copy-Item .env.example .env.local
npm run dev
```

Open http://127.0.0.1:3000. For another port, run `npm run dev -- --port 3108` and set `NEXT_PUBLIC_APP_URL=http://127.0.0.1:3108` before starting. Auth redirects and the canonical origin must match. Without Supabase configuration, pages remain explorable, but saving returns an explicit 503. Illustrative analytics use a dash rather than fabricated counts.

## Connect Supabase

1. Create an isolated development Supabase project. Put its URL and anon/publishable key in `.env.local`.
2. Apply every file in `supabase/migrations` in lexical order with the Supabase CLI or SQL editor. Then execute `supabase/seed.sql`. Do not apply `tests/database/bootstrap.sql` to Supabase: it supplies local test shims only.
3. Enable email confirmation in Supabase Auth. Set Site URL and allowlisted callback to `<origin>/auth/callback`. Configure SMTP, recovery templates, password policy and provider rate limits. Email confirmation is a provider workflow, not simulated by the app.
4. Restart Next.js. Register and follow the confirmation link: first-time users land on a four-step setup (`/workspace/welcome`: about you, education, first record, visibility), which they can skip; the overview reminds them until it is finished. Any institution can be entered; education entries start provisional and the holder can ask a verifier or institution administrator of a verified institution to confirm them (migration `0021_onboarding_education.sql`).
5. Provision the first platform administrator through a controlled database operator process. No browser-supplied role creates authority. Use Settings & privacy to enrol or challenge a Supabase TOTP authenticator; admin RPCs require an `aal2` JWT. The adapter requires live provider validation before release.
6. Register organisations, review their evidence and grant scoped memberships through the admin console. For issuers, explicitly authorise `ProfessionalAchievementCredential`. Never treat a subscription as verification evidence.

The migrations assume Supabase's standard `anon`, `authenticated`, `service_role`, `auth` and `storage` schemas and standard PostgREST table grants; `0006_table_privileges.sql` sets those grants explicitly for projects that no longer grant them by default. RLS is enabled on all application tables. Test the real project's grants and exposed-schema configuration before launch.

## Workflows implemented

- Email/password registration, sign-in, sign-out, contact confirmation callback, recovery and password update adapters.
- Private profiles, opt-in publication/discovery, historical provisional education, JSON professional passport export.
- Journey creation/edit/archive, revision history, connected external evidence and private file upload completion.
- Supporting evidence on every claim: several files (images, video, audio, PDF) and links per claim with descriptions and categories, upload progress, retry and cancel, camera capture on phones, three-stage content checks, SHA-256 integrity, malware scan and quarantine, configurable limits and quotas, private signed previews and downloads, withdrawal with history, per-item reviewer assessments, evidence snapshots on verification requests and reassessment when evidence changes.
- Assigned independent verification with organisation scope, method, rationale, revision and immutable decisions.
- ES256 signed credential adapter, independent signature/issuer/subject/validity/status checks, suspension/revocation history.
- Shared skill taxonomy, profile and journey skill relationships, versioned assessment creation, submissions, scoped assessor assignment, evaluation and disputes.
- Verified-employer opportunity publishing with drafts, editing, responsibilities, instructions, discipline, academic level and required documents. Listings disappear and stop taking applications while an organisation is suspended. Search by keyword, type, work mode, location, discipline and academic level with keyset paging; saved opportunities with a deadline reminder; alerts for new matches. Applications with an eligibility declaration, one checked evidence item per required document, selected-record consent and duplicate prevention; recruiters are notified and review each application with its documents. Recruitment transitions, shortlists and interview invitations.
- Expiring, hashed-token sharing and immediate subsequent link revocation; in-app notifications, email preferences, export and data-rights request submission.
- PROVEN Fit: paste a job posting link and get a deterministic, explainable 0–100 compatibility score against your own Passport, a separate Verified Evidence Coverage figure, eligibility conditions, requirement-by-requirement evidence, recommendations, saved private history, outdated detection, reanalysis and deletion.
- Append-only decision history, hash-chained audit events, central error handling, server origin checks, database rate limits and retryable background job outbox.

These are code and database capabilities, not a claim that configured external end-to-end workflows have passed. See `docs/acceptance-report.md` for exact validation and gaps.

## Optional integrations

**Worker:** on Supabase the worker runs as the `worker` Edge Function (`supabase/functions/worker`), called every minute by pg_cron through `public.invoke_worker()` (migration `0019_worker_schedule.sql`); see docs/deployment.md for the one-time setup. Elsewhere, run `npm run worker` using `.env.local`, or `node scripts/worker.mjs` with an injected environment, every minute from your scheduler, with the service-role key only in the worker's secret store. Both run the same code (`scripts/worker-core.mjs`). A worker only claims job kinds it is configured for: scan jobs wait, without using attempts, until a scanner is configured, and email jobs until the email sender is. Jobs claim through `FOR UPDATE SKIP LOCKED`, retry up to five attempts with exponential backoff and preserve terminal failures. Requeue failed jobs only after diagnosing the integration. Each run also sends due deadline reminders for saved opportunities (`send_deadline_reminders`).

**Scanning:** set `MALWARE_SCAN_URL` and `MALWARE_SCAN_API_KEY`. Adapter contract: POST raw bytes over HTTPS, `Authorization: Bearer …`, `Idempotency-Key: <job-id>`; return JSON `{ "verdict": "clean" }` or `{ "verdict": "infected" }`. The scanner receives sensitive files; configure a trusted processor before enabling. A scanner is optional: without one, the worker releases a file once its size, SHA-256 and leading bytes match what was uploaded (shown to people as "Checked for file type and integrity. Not scanned by an antivirus service."), and still rejects mismatched or tampered files.

**Opportunities from other sites:** set `JOOBLE_API_KEY` (an Edge Function secret on Supabase) to show Jooble listings under "From other sites". A Jooble key only covers the country of the Jooble site it was issued on, so request it from Jooble's site for Nigeria. Optional: `JOOBLE_API_URL` (the API address of the Jooble site that issued the key, with or without the trailing slash, e.g. `https://ng.jooble.org/api` for Nigeria; default `https://jooble.org/api/`, which serves US jobs; an address that is not plain https is reported as a sync error), `JOOBLE_KEYWORDS` (comma-separated, at most five; default internship, SIWES, industrial training, graduate trainee, entry level) and `JOOBLE_LOCATION` (default Nigeria). The worker refreshes listings four times a day, five searches each, within Jooble's free limit of 100 requests a day.

**Email:** set `RESEND_API_KEY` and `EMAIL_FROM` with a verified sender domain. The worker checks recipient preferences and provider acceptance. Provider acceptance is not final inbox delivery; delivery/bounce webhook handling remains outstanding. Authentication email is separately configured in Supabase.

**Credentials:** configure `CREDENTIAL_PRIVATE_KEY` (PKCS8 P-256 PEM), `CREDENTIAL_PUBLIC_KEY` (SPKI PEM), `CREDENTIAL_ISSUER_URL` (HTTPS URI) and the server service-role key. Keep signing keys in your secret manager; a managed KMS and key-rotation adapter are required before production. The app signs actual compact ES256 JWS; it does not fake verification. Public checker trusts one configured issuer key. The online credential status method is platform-specific. VC 2.0 wallet interoperability and JOSE conformance require further tests; do not advertise certified conformance.

**Social sign-in:** enable Google and/or Apple in Supabase Auth (provider credentials, and `<origin>/auth/callback` as an allowed redirect), then set `AUTH_OAUTH_PROVIDERS=google,apple` (or just one). The sign-in and sign-up pages show a button only for providers listed there, and `/api/auth` refuses any other.

**PROVEN Fit:** requires `SUPABASE_SERVICE_ROLE_KEY` (reports are written only by the server so scores cannot be forged) and `PROVEN_AI_API_KEY` for requirement extraction. The default provider is Anthropic (`PROVEN_AI_MODEL` defaults to `claude-opus-5-5`). For a free option set `PROVEN_AI_PROVIDER=gemini` with a Google AI Studio key (default model `gemini-3.6-flash`); on Google's free tier, submitted content may be used to improve Google's products, and the Fit page says so. The model only structures the posting's requirements; it never sees Passport data and never sets the score, which comes from the versioned policy in `src/lib/fit/policy.ts`. Reanalysis reuses the stored requirements and needs no AI call. Job pages are fetched by a hardened server-side fetcher (public addresses only, DNS pinned per connection, every redirect re-validated, size/time/content-type limits, robots.txt honoured as `PROVENFitBot`), with public Greenhouse, Lever and Ashby posting APIs used where they apply. Sites that need sign-in, block automated access or only render with JavaScript fall back to pasting the description; set `PROVEN_RENDER_URL`/`PROVEN_RENDER_API_KEY` to add a rendering service for JavaScript-only pages. See `docs/architecture.md#proven-fit`.

**Monitoring:** structured error/job event logs are implemented. `ERROR_MONITORING_DSN` reserves an integration setting; no monitoring provider has been connected.

## Demonstration accounts

The unconfigured workspace does not require a login and cannot save. To create accounts in an explicitly disposable development Supabase project:

```powershell
$env:ALLOW_DEMO_SEED='development-only'
$env:DEMO_PASSWORD='<unique development password of at least 16 characters>'
npm run seed:demo
```

Creates `student@proven.example`, `verifier@proven.example`, `recruiter@proven.example`, `assessor@proven.example`. It does not create fake verified organisations or grant authority. Seed reference skills separately and explicitly provision test memberships. Demo seed accounts bypass email confirmation only in the guarded development script; therefore they do not validate real contact verification. Never run against a production project.

## Tests

```powershell
npm test
npm run typecheck
npm run build
npm run start -- --port 3108
# In another terminal, with Chrome installed:
npm run test:e2e
```

The test wrapper places Vitest's cache inside `.local/temp`, avoiding restricted Windows temporary-path rename errors. Playwright uses installed Chrome and tests desktop/mobile viewports. The default target is port 3108; override with `PLAYWRIGHT_BASE_URL`.

SQL tests use a new, disposable PostgreSQL database. Never run the bootstrap against an existing application database. With `psql` pointing at that isolated database, apply `tests/database/bootstrap.sql`, all migrations, `supabase/seed.sql`, `tests/database/acceptance.sql`, `tests/database/extended.sql`, `tests/database/evidence.sql`, `tests/database/compatibility.sql`, `tests/database/directory.sql`, `tests/database/revision.sql`, `tests/database/interviews.sql`, `tests/database/avatars.sql`, `tests/database/opportunities.sql`, `tests/database/worker.sql` and `tests/database/external.sql`. The acceptance scripts roll back their fixtures. They exercise real PostgreSQL RLS and transactions while substituting small Auth/Storage schema shims; they do not test Supabase services.

## Deploy

Deploy the full Node.js Next.js server to a supported host (for example a private staging environment on a Next.js hosting provider or your own Node service). Run `npm ci`, `npm run build`, then `npm start`. Configure HTTPS, canonical origin, Supabase redirects, private secrets, migrations, worker scheduling and backups before traffic. Do not use a static export: server APIs and server authorization are required. Sites' Worker/static deployment format is not the runtime selected for this explicitly requested Next.js server architecture; no hosted deployment has been published.

Follow `docs/deployment.md`. Release is gated on the fourteen live acceptance journeys and the outstanding engineering items in the acceptance report. Do not treat the preview or passing isolated tests as release acceptance.

## Documentation

- `docs/architecture.md` — architecture decisions and boundaries.
- `docs/erd.md` — relational model.
- `docs/api.md` — endpoint contracts.
- `docs/security.md` — permission model, operational privacy and security limitations.
- `docs/deployment.md` — operational rollout and recovery.
- `docs/acceptance-report.md` — measured test outcomes and incomplete requirements.

