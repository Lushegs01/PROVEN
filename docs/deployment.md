# Deployment and recovery

Release status: blocked pending live Supabase/service validation and outstanding functionality in the acceptance report. No deployment has been published.

1. Provision separate development, staging and production Supabase projects and Node.js web/worker environments. Keep production service-role and signing secrets out of browser builds, source control, logs and demo seeds.
2. Apply ordered migrations to staging first, seed reference taxonomy and run the SQL suites against disposable environments. Do not use the local bootstrap shims on Supabase.
3. Set canonical HTTPS origin, Supabase URL/public key, callback allowlist, SMTP, confirmation policy and MFA. Provision an initial administrator by reviewed database operator action, then grant scoped organisation staff authority. Maintain a break-glass access procedure.
4. Configure scanner, email sender and credential keys with processor/security approval. Inject secrets at runtime. Use a managed key service before production credential issuance. Test infected, interrupted and repeated uploads; evidence must stay inaccessible before a clean verdict.
5. Run `npm ci`, `npm test`, `npm run typecheck`, `npm run build`. Start with `npm start` on the platform's port. Place a TLS reverse proxy in front and preserve trusted Host/Origin routing. Set `NEXT_PUBLIC_APP_URL` explicitly.
6. Schedule the worker every minute (see "Background worker" below). Monitor pending/running/failed jobs, scan latency, provider outcomes and failed retries. Export audit chain heads to a separately controlled store daily.
7. Run all fourteen complete browser journeys with confirmed accounts and two isolated organisations. Include direct PostgREST mutation attacks, real Storage policies, revoked shares and expired credentials. Record evidence in the acceptance report. Complete accessibility, network-failure and load tests.
8. Configure encrypted backups and point-in-time recovery on a plan that supports it. Back up private objects separately; database backups alone do not contain Storage object bytes. Protect signing keys separately and verify a restore into a new isolated project before launch.
9. Monitor error rate, API/search p95, availability, security events, queue age and delivery failures. The prompt's latency/availability figures are targets, not measured achievements. Define pilot load before benchmarking.

## Background worker

Migration `0019_worker_schedule.sql` enables `pg_net` and schedules the pg_cron job `proven-worker` every minute. It calls `public.invoke_worker()`, which POSTs to the `worker` Edge Function with a shared secret. One-time setup per project:

1. Deploy the function without JWT verification (it checks its own secret): `supabase functions deploy worker --no-verify-jwt`.
2. Generate a random secret. Save it as the Edge Function secret `WORKER_SECRET` (`supabase secrets set WORKER_SECRET=…`) and in Vault, with the function URL:
   `select vault.create_secret('https://<ref>.supabase.co/functions/v1/worker','worker_url');`
   `select vault.create_secret('<secret>','worker_secret');`
   Until both Vault entries exist, each scheduled call is skipped with a warning.
3. Optional providers, as Edge Function secrets: `MALWARE_SCAN_URL` and `MALWARE_SCAN_API_KEY` (evidence scanning), `RESEND_API_KEY` and `EMAIL_FROM` (email), `JOOBLE_API_KEY` with optional `JOOBLE_API_URL`, `JOOBLE_KEYWORDS` and `JOOBLE_LOCATION` (opportunities from other sites, migration `0020_external_opportunities.sql`; see README). The function gets `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` from Supabase automatically.

Each run reconciles evidence uploads, sends deadline reminders and processes up to five jobs. Check runs with `select * from cron.job_run_details order by start_time desc limit 20`, the HTTP results with `select * from net._http_response order by created desc limit 20`, and the queue with `select kind,status,attempts,last_error from background_jobs where status<>'done'`. To pause the worker: `select cron.unschedule('proven-worker')`. Outside listings: `select * from external_sources` shows the last refresh, count and last error; to force a refresh, `update external_sources set claimed_at=null`.

## Evidence uploads

- Apply migration `0010_evidence_attachments.sql`. It makes the `evidence` bucket private with a 50 MB per-file limit and the twelve accepted types. Supabase's project-wide upload limit (Storage settings) must be at least as large as any per-type limit you set.
- The web server needs `SUPABASE_SERVICE_ROLE_KEY` for the upload content check at finalisation; without it the check is skipped and the worker's full check still applies.
- The worker (the Edge Function or `npm run worker`, every minute) needs `SUPABASE_SERVICE_ROLE_KEY`; `MALWARE_SCAN_URL` and `MALWARE_SCAN_API_KEY` are optional. With a scanner, a file is released only on a clean verdict. Without one, the worker still recomputes each file's size, SHA-256 and leading bytes, rejects a mismatch, and otherwise releases the file with `scan_detail = 'basic_checks'`, which the app labels as not antivirus-scanned. Add a scanner before handling untrusted files at scale. Each run first sweeps unfinished uploads, then processes scan and purge jobs.
- Change limits without a release by updating, as a database operator, `evidence_formats` (`enabled`, `max_bytes` per type), `evidence_settings` (`max_items_per_record`, `user_quota_bytes`, `verification_min_items`, `stale_upload_hours`) and `evidence_requirements` (minimum items per claim category). Raising a size above 50 MB also needs the bucket's `file_size_limit` and the project upload limit raised; files above about 50 MB need resumable uploads, which are not implemented.
- Storage CORS must allow PUT from the app origin (Supabase allows this by default).

### Testing evidence uploads

`tests/database/evidence.sql` tests the rules against PostgreSQL. `tests/e2e/evidence.spec.ts` drives the full student-to-verifier journey in a browser against an in-memory Supabase stand-in:

```bash
node tests/e2e/support/supabase-standin.mjs 54330
```

```bash
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54330 NEXT_PUBLIC_SUPABASE_ANON_KEY=anon-standin SUPABASE_SERVICE_ROLE_KEY=service-role-standin NEXT_PUBLIC_APP_URL=http://127.0.0.1:3108 npm run build && npm start -- --port 3108
```

```bash
E2E_SUPABASE_STANDIN=http://127.0.0.1:54330 npm run test:e2e -- tests/e2e/evidence.spec.ts
```

The same stand-in serves `tests/e2e/opportunities.spec.ts` (find, filter, save, alert, apply with a required document; the recruiter's application view, editing and drafts). Its rules are tested against PostgreSQL in `tests/database/opportunities.sql`:

```bash
E2E_SUPABASE_STANDIN=http://127.0.0.1:54330 npm run test:e2e -- tests/e2e/opportunities.spec.ts
```

Neither replaces a staging run against real Supabase Storage and a real scanner.

## Rollback

Keep immutable application builds and database backup points. Prefer forward corrective migrations; do not drop decision/history tables to reverse an application deployment. Roll back the Node build first if schema remains compatible. Pause worker claims while investigating unsafe scan/issuance behavior. Suspend affected credentials through attributable status changes rather than deleting issuance records.

## Recovery drill

Restore database and object storage into a separate project, inject new environment secrets, verify RLS and membership grants, validate audit hash continuity against external anchors, test login/recovery and selected-record sharing, and verify previously revoked credentials remain revoked. Record restore duration and data loss. No recovery drill was performed in this workspace.
