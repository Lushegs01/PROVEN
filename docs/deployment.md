# Deployment and recovery

Release status: blocked pending live Supabase/service validation and outstanding functionality in the acceptance report. No deployment has been published.

1. Provision separate development, staging and production Supabase projects and Node.js web/worker environments. Keep production service-role and signing secrets out of browser builds, source control, logs and demo seeds.
2. Apply ordered migrations to staging first, seed reference taxonomy and run the SQL suites against disposable environments. Do not use the local bootstrap shims on Supabase.
3. Set canonical HTTPS origin, Supabase URL/public key, callback allowlist, SMTP, confirmation policy and MFA. Provision an initial administrator by reviewed database operator action, then grant scoped organisation staff authority. Maintain a break-glass access procedure.
4. Configure scanner, email sender and credential keys with processor/security approval. Inject secrets at runtime. Use a managed key service before production credential issuance. Test infected, interrupted and repeated uploads; evidence must stay inaccessible before a clean verdict.
5. Run `npm ci`, `npm test`, `npm run typecheck`, `npm run build`. Start with `npm start` on the platform's port. Place a TLS reverse proxy in front and preserve trusted Host/Origin routing. Set `NEXT_PUBLIC_APP_URL` explicitly.
6. Schedule the worker every minute. Monitor pending/running/failed jobs, scan latency, provider outcomes and failed retries. Export audit chain heads to a separately controlled store daily.
7. Run all fourteen complete browser journeys with confirmed accounts and two isolated organisations. Include direct PostgREST mutation attacks, real Storage policies, revoked shares and expired credentials. Record evidence in the acceptance report. Complete accessibility, network-failure and load tests.
8. Configure encrypted backups and point-in-time recovery on a plan that supports it. Back up private objects separately; database backups alone do not contain Storage object bytes. Protect signing keys separately and verify a restore into a new isolated project before launch.
9. Monitor error rate, API/search p95, availability, security events, queue age and delivery failures. The prompt's latency/availability figures are targets, not measured achievements. Define pilot load before benchmarking.

## Rollback

Keep immutable application builds and database backup points. Prefer forward corrective migrations; do not drop decision/history tables to reverse an application deployment. Roll back the Node build first if schema remains compatible. Pause worker claims while investigating unsafe scan/issuance behavior. Suspend affected credentials through attributable status changes rather than deleting issuance records.

## Recovery drill

Restore database and object storage into a separate project, inject new environment secrets, verify RLS and membership grants, validate audit hash continuity against external anchors, test login/recovery and selected-record sharing, and verify previously revoked credentials remain revoked. Record restore duration and data loss. No recovery drill was performed in this workspace.
