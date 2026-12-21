# Relational model

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : owns
  PROFILES ||--o{ MEMBERSHIPS : has
  ORGANISATIONS ||--o{ MEMBERSHIPS : scopes
  ROLES ||--o{ MEMBERSHIPS : assigns
  ROLES ||--o{ ROLE_PERMISSIONS : grants
  PERMISSIONS ||--o{ ROLE_PERMISSIONS : names
  ORGANISATIONS ||--o{ ORGANISATION_REVIEWS : reviewed
  ORGANISATIONS ||--o| INSTITUTIONS : represents
  INSTITUTIONS ||--o{ DEPARTMENTS : contains
  DEPARTMENTS ||--o{ PROGRAMMES : contains
  PROFILES ||--o{ AFFILIATIONS : retains
  INSTITUTIONS ||--o{ AFFILIATIONS : identifies
  ORGANISATIONS ||--o{ AFFILIATIONS : confirms
  PROFILES ||--o{ AFFILIATIONS : reviews
  PROFILES ||--o{ JOURNEY_RECORDS : creates
  JOURNEY_RECORDS ||--o{ RECORD_REVISIONS : retains
  JOURNEY_RECORDS ||--o{ EVIDENCE : supports
  JOURNEY_RECORDS ||--o{ RECORD_SKILLS : demonstrates
  SKILLS ||--o{ RECORD_SKILLS : links
  SKILL_CATEGORIES ||--o{ SKILLS : classifies
  PROFILES ||--o{ PROFILE_SKILLS : claims
  JOURNEY_RECORDS ||--o{ VERIFICATION_REQUESTS : requests
  ORGANISATIONS ||--o{ VERIFICATION_REQUESTS : reviews
  VERIFICATION_REQUESTS ||--o{ VERIFICATION_DECISIONS : records
  JOURNEY_RECORDS ||--o{ CREDENTIALS : substantiates
  ORGANISATIONS ||--o{ CREDENTIALS : issues
  CREDENTIAL_TYPES ||--o{ CREDENTIALS : defines
  CREDENTIALS ||--o{ CREDENTIAL_STATUS_HISTORY : preserves
  ORGANISATIONS ||--o{ ASSESSMENTS : defines
  ASSESSMENTS ||--o{ ASSESSMENT_VERSIONS : versions
  ASSESSMENT_VERSIONS ||--o{ ASSESSMENT_SUBMISSIONS : receives
  ASSESSMENT_SUBMISSIONS ||--o| ASSESSMENT_RESULTS : evaluates
  ORGANISATIONS ||--o{ OPPORTUNITIES : publishes
  OPPORTUNITIES ||--o{ APPLICATIONS : receives
  PROFILES ||--o{ SAVED_OPPORTUNITIES : saves
  OPPORTUNITIES ||--o{ SAVED_OPPORTUNITIES : saved_as
  PROFILES ||--o{ OPPORTUNITY_ALERTS : subscribes
  EXTERNAL_SOURCES ||--o{ EXTERNAL_OPPORTUNITIES : supplies
  PROFILES ||--o{ APPLICATIONS : submits
  APPLICATIONS ||--o{ APPLICATION_HISTORY : records
  APPLICATIONS ||--o{ INTERVIEWS : schedules
  ORGANISATIONS ||--o{ SHORTLISTS : owns
  PROFILES ||--o{ SHARE_LINKS : controls
  PROFILES ||--o{ SHARING_PERMISSIONS : grants
  PROFILES ||--o{ NOTIFICATIONS : receives
  PROFILES ||--|| PRIVACY_PREFERENCES : controls
  PROFILES ||--o{ DATA_REQUESTS : submits
  PROFILES ||--o{ REPORTS : submits
  ORGANISATIONS ||--o| ORGANISATION_SUBSCRIPTIONS : configures
  ORGANISATIONS ||--o{ SAVED_SEARCHES : scopes
  PROFILES ||--o{ COMPATIBILITY_ANALYSES : owns
  COMPATIBILITY_ANALYSES ||--o{ COMPATIBILITY_REQUIREMENTS : explains
  COMPATIBILITY_ANALYSES |o--o{ COMPATIBILITY_ANALYSES : reanalysed_as
  JOURNEY_RECORDS ||--o{ EVIDENCE : supported_by
  EVIDENCE ||--o{ EVIDENCE_REVIEWS : assessed_in
  VERIFICATION_REQUESTS ||--o{ EVIDENCE_REVIEWS : scopes
  EVIDENCE ||--o{ EVIDENCE_ACCESS_LOG : records_access
  EVIDENCE_FORMATS ||--o{ EVIDENCE : permits
```

Opportunities are visible to candidates only while published by a verified organisation; applicants keep seeing what they applied to. An application stores the applicant's eligibility declaration and, for each required document, the evidence item they chose; the journey record holding it is added to the shared records. Saved opportunities carry a one-time deadline reminder; opportunity alerts notify on a posting's first publication (migration 0018). Listings from other sites (`external_opportunities`, migration 0020) are stored by the worker, readable by signed-in people, link out to the source to apply, and never trigger alerts; `external_sources` records each source's last refresh.

Audit events are append-only, hash-chained snapshots of sensitive table changes. Background jobs are a separate idempotent outbox, not a notification delivery claim. Foreign keys deliberately retain education, decision and issuance history. Deletion requests are reviewed rather than executing a broad cascade from a client.

Compatibility analyses (PROVEN Fit) are private, owner-deletable reports. They hold the extracted posting, the requirement set, a Passport snapshot/fingerprint and the scoring policy version so a historical report stays reproducible; deleting a profile cascades to them.


Evidence (migration 0010) belongs to exactly one owner and one claim (`journey_records`); the server sets `user_id`, `record_id`, `storage_path` (`<owner>/<claim>/<evidence id>`), `sha256`, size and type, and a trigger makes them immutable afterwards. Only the description and category can be edited. Upload state (`pending`, `uploaded`, `failed`, `abandoned`), security state (`pending`, `clean`, `quarantined`, `rejected`, `scan_failed`, `not_required` for links), per-item review state and withdrawal are separate columns; none of them is a verification status. `verification_requests.evidence_ids` and `verification_decisions.evidence_ids` snapshot the evidence each request and decision covered, so later additions or withdrawals never silently extend an earlier decision; `journey_records.reassessment_required` marks a decided claim whose evidence changed. `evidence_reviews` (immutable) holds a verifier's per-item outcome and note against the request and claim revision. `evidence_access_log` records non-owner opens. Operator configuration lives in `evidence_formats` (allowed types and per-type size), `evidence_settings` (items per claim, per-user quota, minimum items for a verification request, abandoned-upload window) and `evidence_requirements` (minimum items per claim category).
