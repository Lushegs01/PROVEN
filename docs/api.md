# API contracts

JSON request/response bodies. All write requests require a matching `Origin`, a provider-validated session unless an Auth endpoint, Zod input validation and database authorization. Browser-supplied IDs identify targets; they never confer authority. Supabase RLS applies to ordinary web requests. Credential signing uses a narrowly scoped privileged server adapter and a transactional authority recheck.

| Endpoint | Method | Input / behavior |
|---|---|---|
| `/api/auth` | POST | `action`: register/login/recover/password/logout; email, password, full_name as needed. Confirmation and recovery use Supabase. |
| `/auth/callback` | GET | Exchanges one-time PKCE code. Only fixed internal redirect targets are accepted. |
| `/api/profile` | PATCH | full_name, headline, bio, location, visibility, discoverable, academic_status. Rejects authority fields. |
| `/api/mfa` | GET / POST | List owned TOTP factors; enrol or verify a factor for an elevated session. Requires live Supabase provider. |
| `/api/records` | POST | title, category, description, contribution, start_date, end_date, organisation_name, visibility. Starts self-reported. |
| `/api/records/:id` | PATCH | Same validated record fields. Revisions invalidate current approval. |
| `/api/records/:id/skills` | POST | skill_id; owner only. |
| `/api/evidence` | POST | record_id, filename, mime_type, size_bytes, sha256, description, category. The database checks ownership, format, size, per-claim limit, quota and duplicates; returns `{id, upload_url}` (a private signed upload URL for a server-chosen path), or `{id, resumed, stored:true}` when an interrupted upload of the same file already reached storage. 413 too large, 415 type refused, 409 duplicate/limit/quota. |
| `/api/evidence?record_id=UUID` | GET | The claim's evidence as row-level security allows (owner, assigned verifier, authorised viewers). No-store. |
| `/api/evidence/complete` | POST | id. Idempotent. Reads the stored object's first bytes with the service role, records the upload against storage metadata (size and type), rejects content that does not match its type, and queues the integrity check and malware scan. 409 if the object has not reached storage yet. |
| `/api/evidence/:id?mode=preview\|download` | GET | Clean, non-withdrawn files only, re-authorised by `authorize_evidence_access` on every request (non-owner access is logged); 303 to a 60-second signed URL with `no-store`, `no-referrer`. 404 otherwise, including quarantined, pending and other users' files. |
| `/api/evidence/:id` | PATCH | description, category. Owner only; identity, file and hash cannot change. |
| `/api/evidence/:id` | DELETE | reason (optional). Withdraws: the row and its review history stay; files no reviewer saw are purged by the worker. Withdrawing evidence under a decision flags the claim for reassessment. |
| `/api/evidence/:id/retry` | POST | Owner only. Requeues a failed security check, or issues a fresh upload URL for an unfinished upload. |
| `/api/evidence/:id/review` | POST | outcome (`reviewed`, `insufficient`, `inconsistent`, `clarification_requested`), note. Assigned verifier on an open request only. Never changes the claim's verification status. |
| `/api/evidence/link` | POST | record_id, label, external_url (HTTPS, no embedded credentials), description, category. |
| `/api/workflow` | POST | Discriminated action; see below. |
| `/api/organisation` | POST | Registration, opportunity management, shortlists, assessments, assessor assignment and privileged admin actions. |
| `/api/credentials/issue` | POST | record_id, organisation_id, valid_until. Requires issuer scope, approved current revision, signing keys and server registration key. |
| `/api/credentials/check?id=UUID` | GET | No-store online signature/schema/issuer/binding/validity/status check. Fails closed if integrations unavailable. |
| `/api/compatibility/analyze` | POST | `url` (job posting link) or `reanalyse_of` (an owned analysis ID); optional `description` (≥200 chars, manual fallback), `title`, `organisation`. Strict schema: scores, statuses or owner fields are rejected. Streams `application/x-ndjson` events: `stage`, `retrieval_failed` (reason, message; offer manual entry), `error` (code, message) or `complete` (id, status). Rate limited (5/min, 40/day), one in-flight analysis per link. `503` when the report store or AI extraction is unconfigured. |
| `/api/compatibility/history` | GET | Owner's saved analyses with `outdated` flag. |
| `/api/compatibility/:id` | GET / DELETE | Owner's saved report and staleness reasons; delete removes the report and its requirement rows. `404` for any report the caller does not own. |
| `/api/export` | GET | Owner's JSON professional passport download. |
| `/p/:slug` | GET | Opt-in public introduction and public active records only. |
| `/share/:token` | GET | Hashed bearer token; selected records, expiry and revocation checked on every server render. |

Workflow actions: `affiliation` / `affiliation_update` (aid; institution_name, programme, start_date, end_date), `affiliation_delete` (aid; refused while a confirmation request is open), `affiliation_verify` (aid, org, verifier), `affiliation_cancel` (aid), `affiliation_decide` (aid, verdict `Verified` or `Not confirmed`, note — required for `Not confirmed`), `onboarding_profile` (full_name, headline, location, academic_status), `onboarding_finish` (visibility, discoverable), `onboarding_dismiss`, `verify` (rid, org, verifier), `decide` (request, verdict, reason, review_method), `apply` (oid, note, records, eligibility_confirmed, document_names with one evidence id per document as doc_0…doc_9; sent to `apply_to_opportunity` as `documents`), `save_opportunity` / `unsave_opportunity` (oid), `alert_create` (query, type, work_mode, location, discipline, academic_level), `alert_delete` (id), `stage` (aid, next_stage, reason), `share` (selected, expires), `revoke_share` (sid), `credential_status` (cid, next_status, reason), `evaluate` (sid, result_score, result_feedback), `interview` (aid, at_time, place, invitation), `evidence_url` (record_id, label, external_url; prefer `/api/evidence/link`), `data_request` (kind, details), `submission` (version_id, submission_url, notes), `affiliation` (institution_name, programme, start_date), `skill` (skill_id), `read_notification` (id), `archive` (id), `email_preferences` (enabled).

Organisation actions: `register`, `opportunity` (create, as a draft or published; required documents one per line), `opportunity_update` (edit every posting field and the status; required documents are fixed once anyone has applied), `opportunity_status`, `shortlist`, `assessment`, `assign_assessor`, `review_organisation`, `grant_membership`. Exact shapes are in the Zod discriminated union in `src/app/api/organisation/route.ts`.

Responses: `201` for created resources where applicable, `200` for confirmed operations, `400` for invalid input or rejected workflows, `401` for missing session, `404` for evidence the caller may not open (including quarantined or unscanned files), `409` for state conflicts (duplicate evidence, attachments not ready for a verification request), `413`/`415` for refused files, `503` for missing infrastructure. Public cryptographic check failures use `422`. Database errors are not echoed to clients. Further error-code granularity is an outstanding operational improvement.

Lists currently have fixed server-side limits of 30–50 records. Cursor pagination, API versioning and public API credentials are not yet implemented.
