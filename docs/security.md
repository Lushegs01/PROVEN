# Security and privacy implementation

## Implemented controls

- Verified Supabase user lookup per API call; proxy refreshes cookie sessions. Server authorization does not trust session objects or user metadata roles.
- All tables have RLS. Memberships and authority tables cannot be written by ordinary clients. Admin changes require an MFA `aal2` claim. Verifiers must be assigned, independent of the subject and members of the correct verified organisation. Issuers require an explicit credential-type grant.
- Self-reported claims, evidence presence, human verification, signed credentials and assessment results are distinct concepts. Current claim edits create historical revisions and invalidate approval.
- Write origin checks, strict schemas for authority-sensitive inputs, parameterized Supabase operations, React escaping, private file storage, size/type limits, bounded storage and rate limits.
- File completion confirms storage metadata. Worker independently recomputes hash and MIME signature before malware scanning. Unscanned/quarantined files cannot be downloaded through client storage policies.
- Audit/decision/history writes are append-only for ordinary clients. New audit events form a SHA-256 chain. Database owners and service-role operators remain privileged; export chain heads off-site to detect operator tampering.
- Share tokens are 256-bit random bearer values stored as SHA-256 hashes. Scope is selected records, expiry at most 30 days, checked at every read. Revocation is immediate for later page reads. Already downloaded data cannot be recalled; previously minted file URLs may work for up to 60 seconds. Restricted links currently return no files or private contacts.
- Application record access is explicitly selected on apply. Withdrawal removes that permission path. Other independently granted/public access may still exist.

## Credential trust

The configured platform issuer key signs on behalf of approved organisation workflows. This is a trust deployment decision, not a decentralized organisation key system. P-256 ES256 signatures use IEEE P1363 encoding and an allowlisted algorithm/key ID. The checker never resolves attacker-supplied key URLs. It checks the signed subject and record against current registry bindings and queries status without caching.

One configured public key is supported. Multi-issuer key discovery, key rotation, KMS, standard status-list publication and wallet conformance testing remain required before claiming broad VC interoperability. `ProvenOnlineStatus` is explicitly a platform-specific method. No cryptographic availability is claimed without keys.

## Data governance before launch

Complete an operator-specific Nigerian legal review, lawful-basis/consent assessment, processor agreements, transfer safeguards, retention schedule, incident plan and data-protection impact assessment where required. Do not interpret the implemented controls as certification of legal compliance.

Proposed operational baseline for review: abandoned failed uploads 7 days; expired token hashes 90 days; application data 12 months after closure unless renewed consent or justified retention; access logs 90 days; decision/credential history under a separately approved retention basis. These are proposals, not active automatic deletion jobs or legal deadlines. No legal deadline is asserted without counsel review.

Restrict operator access, enable Supabase MFA and database backups, rotate keys, redact logs and rehearse restore/deletion procedures. Do not use personal records in automated test fixtures. Permanent account deletion is intentionally an operator-reviewed action because retained issuance and decision records need explicit handling.

## Outstanding hardening

Independent penetration testing, CSP nonce integration, malware provider security review, monitoring/bounce webhooks, deployment secrets and key rotation, load/SLO testing, restore drill, automated retention, granular assessment-result sharing, richer consent receipts and formal WCAG audit are not completed. Upload retry currently creates a new attempt rather than resuming byte ranges; failed-attempt cleanup is outstanding.
