# Engineering and acceptance report

Date: 15 November 2026, Africa/Lagos.

**Release decision: NOT ACCEPTED FOR PRODUCTION.** This is a substantial integrated pilot implementation. It is not the complete production platform described by the master prompt. Missing integrations and unfinished requirements are explicit below. The referenced PRD PDF was not supplied; no claim of PDF compliance is made.

## Observed checks

| Check | Observed result | Limits |
|---|---|---|
| Strict TypeScript | Passed | Does not establish live service correctness. |
| Production build | Passed using Next.js 16.4.6 Webpack | Turbopack later failed compiler subprocess startup; package scripts use supported Webpack instead. |
| Vitest | 22 tests passed | Input integrity, competency distinctions, stage transitions and actual ES256 cryptography. |
| PostgreSQL migrations | All five ordered migrations and reference seed passed on PostgreSQL 18 | Isolated workspace cluster, with local Auth/Storage schema shims. |
| SQL acceptance suite | Passed | Actual RLS, function privileges, scoped verification, revision retention, sharing, revocation status, recruitment and rights submission. |
| SQL extended suite | Passed | Assessment identity/version/rubric, immutable results, interrupted upload rejection, unscanned file isolation, duplicate job prevention, audit hashes and exact revoked bearer token. |
| Playwright | 10 tests passed, desktop Chrome and mobile Chromium viewport | Preview/unconfigured behavior, navigation, form preservation, unavailable cryptography, FAQ, no horizontal page overflow across core pages. Not live signed-in product acceptance. |
| Browser visual review | Landing and student workspace inspected | No full formal accessibility audit. Responsive screenshots retained in `.local/screenshots`. |
| Worker/seed syntax | Node syntax checks passed | No external provider calls configured or tested. |

The first Playwright run failed four checks: a real origin mismatch under Next's request host normalization, an ambiguous alert locator and a FAQ exact-text locator including a nested plus sign. Origin handling and selectors were fixed; the final rerun passed all ten tests. Unit test temporary-cache permission errors were resolved by using a checkout-local temp directory.

## Mandatory acceptance scenarios

None of these is labelled a full release pass without the complete configured browser journey.

| # | Journey | Evidence obtained | Remaining acceptance work |
|---|---|---|---|
| 1 | Registration and affiliation | SQL Auth-user trigger produces private profile; non-partner affiliation is provisional; Auth routes built | Real signup, email delivery, contact confirmation, profile and institution onboarding against Supabase. |
| 2 | Professional journey | SQL create/revise/evidence relationship; client validation and failed-save preservation | Signed-in create/upload/skill-link/publish browser journey. |
| 3 | Verification | SQL assigned verifier approval, attribution/rationale/method, isolation and history passed | Two real organisation memberships, real evidence inspection and rejection/more-information paths in browser. |
| 4 | Credential issuance/check | Real ES256 unit signatures and tamper/wrong-key tests; SQL authorised registration | Configure issuer keys and complete a signed live issuance through API and checker. SQL fixture uses an explicitly test-only envelope and is rolled back. |
| 5 | Revocation | SQL status checker returns revoked and retains issuance history | Live issuance → revocation → independent HTTP cryptographic check. |
| 6 | Assessment | SQL create/version/assign/submit/evaluate retains identified assessor, rubric, score, date, feedback; result mutation denied | Complete assessor/student browser paths and dispute resolution. |
| 7 | Employer recruitment | SQL application transaction, consent scope, notification and duplicate prevention | Verified live employer publishing and eligible student's full browser application. |
| 8 | Recruiter workflow | SQL shortlisted → interview invited → completed → offered → hired, histories retained | Live talent search, candidate evidence access, shortlist and notifications; richer required search filters remain unimplemented. |
| 9 | Privacy/sharing | SQL exact scope and exact revoked-token denial passed | Real shared link browser validation and privacy settings changes. Previously minted signed file URLs last up to 60 seconds; link pages expose no files. |
| 10 | Institutional isolation | SQL other-organisation claim/request reads denied | Repeat against real Supabase JWTs, PostgREST and Storage. |
| 11 | Role escalation | SQL client membership insertion and status-field edits denied | Adversarial real client requests and external security review. |
| 12 | Failed uploads/retries | SQL missing upload never confirms; duplicate completion gives one scan job; unscanned object read denied | Real interrupted Storage upload, scanner verdicts, MIME/hash attacks and file cleanup. Current retry creates a fresh upload attempt. |
| 13 | Multi-role accounts | SQL verifier+issuer identity cannot inherit unrelated recruiter tenant rights | Real browser session with two authorised memberships and negative cross-scope cases. |
| 14 | Data-subject rights | SQL request persists; UI access/correction/deletion/dispute submissions and export adapter implemented | Live staff review/resolution, legally reviewed deletion/retention execution and complete export scope. |

## Unconfigured external dependencies

- Supabase project URL/public key, live Auth/SMTP and private Storage service.
- Supabase service-role adapter for signing registration and background work.
- Real organisations, reviewed authority sources and staff memberships.
- Scanner endpoint and processor approval. Without one, files are released after integrity and type checks only, and labelled as not antivirus-scanned.
- Transactional sender credentials/domain and delivery/bounce processing.
- Signing/public keys, trusted issuer URI, managed key custody and rotation.
- Production host, canonical HTTPS origin, monitoring, backup/PITR and scheduled workers.

## Unfinished product/operational work

These are engineering gaps, not features silently excluded from the requested initial scope:

1. Done (migration 0021): a four-step first-time setup at `/workspace/welcome`, reached after the first confirmed sign-in and from an overview reminder. Still open: richer independently editable profile sections, photo management and professional link editing. Education entries can be added with end dates, edited (which drops any confirmation), deleted, sent to a verifier or institution administrator of a verified institution for confirmation, withdrawn, and confirmed or refused with a reason from the verification console; transfer workflows are still open.
2. Institution/department/programme directory administration and documented affiliation verification UI. No authoritative recognition data has been invented. The SQL reference model exists; operational data is not populated.
3. Organisation supporting-document collection, team email invitations, membership removal and a fully separate institution analytics/admin workflow. Current scoped staff grants and organisation review use operator-provided IDs. The organisation metrics RPC exists but comprehensive role-specific analytics screens do not.
4. Competency classification derived across every evidence/assessment/credential relationship. Current skills UI correctly labels selected skills self-reported; assessment results stay separate. Assessment-to-credential mapping and fine-grained result sharing require completion.
5. Full talent filters by skills, discipline, institution, location, experience, credentials and shared assessment results. Current keyword discovery searches opted-in professional headlines; no ranking or matching claim is made. Saved-search and subscription schema exists without commercial entitlement enforcement/UI.
6. Recruitment note collaboration between recruiters. (Opportunity editing, drafts, required-document collection, eligibility declarations and the recruiter's application view with documents were completed in December 2026; see "Opportunities" below. Eligibility is declared by the applicant and checked by the employer: PROVEN makes no automated eligibility or hiring decision.)
7. Cursor pagination beyond current bounded list queries (the opportunities listing now pages by keyset), fuller notification coverage (profile completion; deadline reminders now exist for saved opportunities), provider webhooks, admin failed-job tooling and retry/resume cleanup.
8. Standard VC context/schema/status publication, multi-issuer keys, KMS integration, key rotation and independent wallet conformance. Current ES256/JWS checker is real but platform-specific; W3C interoperability is a target, not certified functionality.
9. Complete data-rights operator interface/execution, retention jobs, formal consent receipts and approved legal/operator contact notices. SQL resolution function is available; UI request submission alone is not full rights fulfilment.
10. Full PWA offline route/service-worker behavior. A web manifest, responsive layout, connection indicator and retained-on-failure forms exist; sensitive records are not cached offline.
11. Formal WCAG 2.2 AA audit, penetration test, CSP integration, load testing against an agreed pilot workload, availability monitoring and backup/restore drill. No p95/SLO or compliance claims are made.

## Next execution order

1. Supply the missing PRD and reconcile any additional acceptance criteria.
2. Connect an isolated Supabase staging project; apply migrations and reference seed; configure Auth redirects/email and provision reviewed test authority.
3. Complete the unfinished workflows above while running the corresponding live acceptance journeys; maintain explicit tenant negative tests.
4. Configure scanner/email/signing adapters and repeat failure/retry, cryptographic lifecycle and privacy tests through actual HTTP/Storage paths.
5. Complete legal, accessibility, security, load and recovery reviews; record every full acceptance outcome.
6. Deploy private staging first. Authorise production release only after all critical journeys pass. No platform has been published from this workspace.

## PROVEN Fit (December 2026)

Validated in an isolated container:

| Check | Result |
|---|---|
| `npm test` (Vitest) | 13 files, 117 tests passed. Fit suites: URL validation 6, fetcher/SSRF 11, retrieval/extraction/robots/adapters 14, scoring/matching/normalisation 23, AI adapter and prompt injection 7, pipeline 8; workspace nav 4. |
| `npm run typecheck` | Passed. |
| `npm run build` | Passed (Next.js 16.4.6); `/workspace/fit`, `/workspace/fit/[id]` and three `/api/compatibility/*` routes built. |
| SQL (`bootstrap` + migrations 0001–0009 + seed on PostgreSQL 16) | `acceptance.sql` 24, `extended.sql` 8 and `compatibility.sql` 16 assertions passed: owner-only read, cross-user read/delete denied, client insert/update/RPC denied, score range enforced, reanalysis parent ownership, burst throttle, cascade delete, anon denied. |
| Playwright, desktop and mobile Chromium, unconfigured server | 43 passed, 1 skipped (phone-only tab bar test on desktop). Fit: sidebar and mobile-drawer navigation, honest unconfigured failure, cross-origin/forged-score/unauthenticated API rejection, real-stage progress with retrieval-failure fallback to a pasted description, completion redirect. |
| Report page rendering | Checked visually on desktop and mobile against a stand-in Supabase endpoint serving a report produced by the real scoring engine (no console errors, no horizontal overflow). Not a live Supabase test. |

Not yet validated: a live Supabase project (session, RLS through PostgREST, service-role report saving), the Anthropic API with a real key, retrieval of real job sites from a network that allows direct outbound connections (this container only allows traffic through a proxy, which the fetcher deliberately does not use), and any rendering service. Retrieval is covered by local fixture servers through the real network code.

### Gemini provider (December 2026)

`PROVEN_AI_PROVIDER=gemini` adds a Gemini API adapter. 16 unit tests run the real adapter against a local stand-in for the Gemini API: request shape (key in `x-goog-api-key`, system instruction, JSON Schema output), thought parts ignored, and honest failures for 401/403/429/5xx, blocked prompts, safety stops, truncated output, non-JSON and schema-invalid output, and an unreachable host. Not validated against the live Gemini API (no key in this environment); the request format follows Google's published `generateContent` reference.

## Evidence attachments (December 2026)

Root causes found in the audit: the claim form had no evidence step (one PDF or image at a time, only on the saved record page); the database and bucket capped files at 10 MB and four types; there were no descriptions, categories, withdrawal, video or audio; reviewers saw the owner's forms instead of an inspection view; files on public claims were readable by any signed-in user; nothing linked a decision to the evidence it covered; and scanner failures were not surfaced.

Implemented in migration `0010_evidence_attachments.sql`, the `/api/evidence*` routes, `src/lib/evidence/*`, `src/components/evidence.tsx`, the record, review, verification and evidence pages, and `scripts/worker.mjs`.

Observed checks (local container):
- SQL: `tests/database/evidence.sql` 72 checks, plus the updated acceptance (24), extended (8) and compatibility (16) suites — 120 passed on PostgreSQL 16 with the local auth/storage shims.
- Unit: 198 passed (40 new: file signatures for all twelve types, format registry matched against the migration's seed, bucket list and category constraint, state mapping, error responses).
- Browser: `tests/e2e/evidence.spec.ts` passed on desktop and mobile against the in-memory Supabase stand-in (create a claim with three files and a link, refusal of a renamed web page and an executable, gating on the security check, verifier denied before assignment, signed preview and download, verification request, per-item review, decision, student feedback). The standard suite (43) passed against an unconfigured build.
- `npm run typecheck` and `npm run build` passed. The repository has no lint script, so no lint check was run.

Not tested: real Supabase Storage (signed upload PUT, bucket limits and policies, CORS, the range read at finalisation), the worker against a real malware scanner, notifications delivery, and real phone browsers (camera capture was only checked for markup). Not implemented: resumable uploads for files above about 50 MB, HEIC preview conversion, EXIF stripping, thumbnails generated on the server.

## Opportunities (December 2026)

Gaps found in review: a suspended or rejected organisation's postings stayed visible and kept accepting applications (neither the read policy nor `apply_to_opportunity` checked the organisation), and its recruiters, locked out by `is_member`, could not close them; the employer page listed every published posting as if it were the recruiter's own; postings had no responsibilities, instructions, discipline, academic level or required documents, could not be saved as drafts or edited; deadlines showed only month and year; search covered titles and work mode only, with no paging, saving, reminders or alerts; recruiters had no single view of an application with its documents; and the unconfigured preview showed nothing.

Implemented in migration `0018_opportunities.sql`, `src/lib/opportunities.ts`, the opportunities, applications and employer pages (`/workspace/employer/opportunities/[id]`, `/workspace/employer/applications/[id]`), `/api/workflow` and `/api/organisation`, and the worker (`send_deadline_reminders`). Saved opportunities and alerts are included in the data export.

Observed checks (local container):
- SQL: `tests/database/opportunities.sql` 42 checks, plus the acceptance (updated for the new `apply_to_opportunity` signature), extended, evidence, compatibility, directory, revision, interviews and avatars suites, all passed on PostgreSQL 16 with the local auth/storage shims.
- Unit: 238 passed (24 new: document parsing, posting validation and publishing rule, filter sanitising, keyset cursors, deadline wording, and the apply, save, alert, create and edit API paths, and the employer back link).
- Browser: `tests/e2e/opportunities.spec.ts` passed on desktop and mobile Chromium against the in-memory Supabase stand-in (listing with organisation names and time left, type and keyword filters, alert, save, saved-only view, eligibility declaration enforced, application with a required document, suspended organisation's posting unreachable, recruiter's application view with the document and shared record, editing with documents locked, a new draft hidden from candidates). The standard suite against an unconfigured build: 49 passed, 5 skipped (the four stand-in journeys and a phone-only check on desktop). `tests/e2e/evidence.spec.ts` passed on desktop and mobile after it was updated to choose the verifier from the picker that replaced the ID fields on 17 December (the stand-in now serves `verifier_directory`); the credential-checker test now matches "Not confirmed valid" regardless of case.
- `npm run typecheck` and `npm run build` passed.

Not tested: a live Supabase project (PostgREST embedding and `or` filters, real row-level security through the API), notification email delivery, and the worker's reminder run on a schedule. Not implemented: recruiter note collaboration and alert digests (one notification is sent per matching posting).

## Background worker (December 2026)

Implemented in migration `0019_worker_schedule.sql`, `scripts/worker-core.mjs` (shared by `scripts/worker.mjs` and the `supabase/functions/worker` Edge Function). `claim_jobs` takes the job kinds a worker can finish, so scan and email jobs no longer use up their five attempts while their provider is unconfigured. pg_cron calls the Edge Function every minute through `public.invoke_worker()`, authenticated with a secret held in Vault and the function's secrets.

Observed checks (local container): `tests/database/worker.sql` 12 checks and all other SQL suites passed; `tests/unit/worker.test.ts` 5 tests (kind selection, clean scan, integrity rejection without calling the scanner, retry backoff and the final `scan_failed`, purge and email opt-out), 243 unit tests in all; typecheck passed.

Live project (21 Dec 2026): migration 0019 applied, the `worker` Edge Function deployed, and the `proven-worker` cron job runs every minute. Verified: calls without the secret or with a wrong one get 401; the scheduled call returns 200 with a run summary (uploads reconciled, reminders checked); the waiting scan job stays pending with no attempt used. No malware scanner or email sender is configured, so scan and email jobs wait in the queue.

## Opportunities from other sites (December 2026)

Implemented in migration `0020_external_opportunities.sql`, `src/lib/external/jooble.js`, the worker (`syncExternalOpportunities` in `scripts/worker-core.mjs`) and the opportunities page ("On PROVEN" and "From other sites" views, and a preview of the newest outside listings under PROVEN results). Source: Jooble's REST API, only when `JOOBLE_API_KEY` is set. Listings are labelled with their source, carry a warning that PROVEN has not verified the employer, and open the original site in a new tab; they cannot be saved, applied to in PROVEN, or trigger alerts. The type (internship, SIWES and so on) is guessed from each listing's wording.

Observed checks (local container): `tests/database/external.sql` 28 checks (sync claims and retry spacing, storing, merging, rejecting unsafe links and unknown types, refresh and expiry, access for signed-in and signed-out people) and all other SQL suites passed; 255 unit tests passed (12 new: Jooble mapping, type guessing, request format, daily-limit and bad-key handling, sync bookkeeping, paging helpers); typecheck and builds passed; `tests/e2e/opportunities.spec.ts` passed on desktop and mobile against the stand-in, including the new outside-listings journey; the full browser suite against an unconfigured build: 49 passed, 0 failed.

Not tested: the real Jooble API (no key yet), whether a Jooble key for Nigeria exists and which API address it uses, and a scheduled refresh on the live project.


## Onboarding, education confirmation and uploads without a scanner (21 Dec 2026)

- **Uploads without a scanner:** the worker now always handles scan jobs. With no scanner configured, a file whose size, SHA-256 and leading bytes match the upload is released (`scan_status = 'clean'`, `scan_detail = 'basic_checks'`); a mismatch is still rejected. The evidence badge says which checks a file passed. Migration `0022_basic_checks_scan_detail.sql` allows that `scan_detail` value; without it the first live run failed on the `evidence_scan_detail_check` constraint, which no test had exercised. `tests/database/evidence.sql` now covers it, and the worker records a database error's code and message instead of `[object Object]`.
- **Education:** migration `0021_onboarding_education.sql` adds statuses `Provisional`, `Pending`, `Verified` and `Not confirmed`; only the holder can add, edit or delete their entries, and only through named columns; confirmation goes through security-definer functions to an active verifier or institution administrator of a verified institution, who decides from the verification console. Editing a confirmed entry drops the confirmation; every change is audited.
- **First-time setup:** `/workspace/welcome`, reached after the first confirmed sign-in, and an overview reminder until the person finishes or chooses "Not now" (`profiles.onboarded_at`).

Observed checks (local container): `tests/database/education.sql` 32 checks and every other SQL suite passed; 269 unit tests passed (12 new); `tests/e2e/onboarding.spec.ts` (setup, education request, verifier confirmation) passed on desktop and phone with the rest of the browser suite (57 passed, 1 skipped).
