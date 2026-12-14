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
| `/api/evidence` | POST | record_id, label, mime_type, size_bytes. Returns evidence ID and private signed upload URL. |
| `/api/evidence/complete` | POST | id, sha256. Confirms stored object size and creates one scan job. |
| `/api/evidence/:id` | GET | Clean, permitted files only; redirects to 60-second signed download. |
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

Workflow actions: `verify` (rid, org, verifier), `decide` (request, verdict, reason, review_method), `apply` (oid, note, records), `stage` (aid, next_stage, reason), `share` (selected, expires), `revoke_share` (sid), `credential_status` (cid, next_status, reason), `evaluate` (sid, result_score, result_feedback), `interview` (aid, at_time, place, invitation), `evidence_url` (record_id, label, external_url), `data_request` (kind, details), `submission` (version_id, submission_url, notes), `affiliation` (institution_name, programme, start_date), `skill` (skill_id), `read_notification` (id), `archive` (id), `email_preferences` (enabled).

Organisation actions: `register`, `opportunity`, `opportunity_status`, `shortlist`, `assessment`, `assign_assessor`, `review_organisation`, `grant_membership`. Exact shapes are in the Zod discriminated union in `src/app/api/organisation/route.ts`.

Responses: `201` for created resources where applicable, `200` for confirmed operations, `400` for invalid input or rejected workflows, `401` for missing session, `403` for quarantined evidence, `503` for missing infrastructure. Public cryptographic check failures use `422`. Database errors are not echoed to clients. Further error-code granularity is an outstanding operational improvement.

Lists currently have fixed server-side limits of 30–50 records. Cursor pagination, API versioning and public API credentials are not yet implemented.
