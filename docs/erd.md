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
```

Audit events are append-only, hash-chained snapshots of sensitive table changes. Background jobs are a separate idempotent outbox, not a notification delivery claim. Foreign keys deliberately retain education, decision and issuance history. Deletion requests are reviewed rather than executing a broad cascade from a client.

Compatibility analyses (PROVEN Fit) are private, owner-deletable reports. They hold the extracted posting, the requirement set, a Passport snapshot/fingerprint and the scoring policy version so a historical report stays reproducible; deleting a profile cascades to them.
