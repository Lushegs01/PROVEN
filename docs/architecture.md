# PROVEN architecture and execution plan

Status: substantial integrated pilot implemented; release acceptance is incomplete. See `acceptance-report.md` for measured outcomes, external dependencies and remaining engineering work.

The workspace was empty. The PDF referenced by the supplied master prompt is unavailable. The supplied prompt is the current requirements baseline.

## Decisions

1. Next.js App Router, strict TypeScript and Supabase PostgreSQL/Auth/private Storage. Preserve the explicitly requested stack rather than substitute a static hosted preview.
2. Ordinary web database calls use the signed-in user's JWT. Credential issuance alone uses a privileged server adapter after issuer membership validation; its transactional registration RPC rechecks current authority and approval. RLS and transactional security-definer functions enforce tenant and workflow authority. Memberships are provisioned by administrators, never self-selected at registration.
3. Separate claim state, upload scanning state, verification decision and assessment result. Uploaded evidence is quarantined, never implicitly verified. Editing reviewed claims invalidates their current verification status while preserving history.
4. ES256 compact JWS securing a VC 2.0 payload. Issuance requires configured issuer keys and authority. A claim approval alone is not a cryptographically secured credential. No blockchain dependency.
5. Public visibility is opt-in. Profile sharing uses hashed bearer tokens, selected records, expiry and immediate revocation checks. Contacts stay in Auth rather than public profiles.
6. No fabricated partner data. The unconfigured app exposes clearly marked illustrative previews and disables server mutations with explicit setup errors.
7. Background outbox jobs are idempotent, claimed with SKIP LOCKED, bounded retries and a terminal failed state. Email success requires provider confirmation.

## Sequence

Foundation → identity/journey → evidence/verification/credentials → assessments → recruitment → operational validation. Cross-cutting SQL constraints, authorization and audit precede UI.

## Boundaries

`src/lib` contains domain validation and server integration; `src/app/api` supplies authenticated endpoints; `supabase/migrations` defines persistent entities and transactional workflows. All UI mutations call these boundaries. Integrations without credentials report unavailable. README and acceptance report distinguish automated local checks from live infrastructure verification.

## References checked

- Supabase SSR/client session guidance: https://supabase.com/docs/guides/auth/server-side/creating-a-client
- W3C VC Data Model 2.0 and securing-mechanism separation: https://www.w3.org/TR/vc-data-model-2.0/
- Installed Next.js 16.4.6 documentation under `node_modules/next/dist/docs`, including Proxy and authentication guidance.

## PROVEN Fit

Job compatibility analysis lives in `src/lib/fit/` behind small, separately tested modules:

| Module | Responsibility |
|---|---|
| `url.ts` (JobUrlValidator) | Syntax, http/https only, no credentials, ports 80/443, no internal host names or private/reserved IP literals; URL normalisation for history. |
| `fetcher.ts` (JobPostingFetcher) | Resolves DNS itself and pins the socket to the validated addresses (no DNS rebinding), re-validates each redirect, refuses https→http, enforces timeout, compressed and decompressed byte limits and HTML/JSON content types. Never uses a proxy. |
| `robots.ts` | RFC 9309 robots.txt for `PROVENFitBot`, cached 1 h. |
| `adapters.ts` | Public Greenhouse, Lever and Ashby posting APIs; optional rendering service (2 concurrent, 20 s). |
| `extract.ts` (JobContentExtractor) | Layer 1 schema.org `JobPosting` JSON-LD; layer 2 main-content HTML extraction that drops navigation, cookie banners, footers and scripts; detects login walls, bot blocks and JavaScript-only shells. |
| `retrieve.ts` | Orchestrates the layers with a 15-minute cache; returns a typed failure reason (never an empty page) so the UI can offer manual entry. |
| `ai.ts` (JobDescriptionParser) | Provider adapters: Anthropic structured output (default) or the Gemini API `generateContent` with a JSON Schema (`PROVEN_AI_PROVIDER=gemini`). Either way the output is re-validated with Zod. The posting is wrapped in a random delimiter and treated as data. Only posting text is sent. |
| `normalize.ts` (RequirementNormalizer) | Drops requirements whose quote is not found verbatim in the posting, canonicalises terms, merges duplicates at their highest priority, forces eligibility kinds out of the score. |
| `passport.ts` | Reads the person's Passport with their own session (RLS): non-archived records at their current revision, evidence metadata, approvals, credentials, affiliations, assessment results (disputed results excluded) and profile skills; classifies each as verified, evidence attached, self-reported, partial or expired/invalid. |
| `matcher.ts` (RequirementEvidenceMatcher) | Per requirement: fully (1), partially (½), not evidenced (0) or unassessable; AND/OR terms, years from merged date ranges, education level and completion, assessment score bands; eligibility evaluated separately. |
| `scoring.ts` + `policy.ts` (CompatibilityScoringEngine) | Versioned policy `fit-2026.12-v1`. Category weights 35/20/15/10/15/5 redistributed over categories the posting uses; priority multipliers 1.5/1/0.5; `score = round(100·Σwf/Σw)`; no score with fewer than 3 assessable requirements. Verified Evidence Coverage = verified-supported weight ÷ matched weight. |
| `report.ts`, `pipeline.ts` | Builds strengths, recommendations and eligibility notices; saves through `record_compatibility_analysis` (service role, one transaction); reanalysis rescoring of stored requirements. |

Progress is streamed as each stage actually begins; nothing is simulated. Reports store the requirement set, a Passport snapshot and fingerprint, so history is never rescored silently and is marked outdated when the Passport or policy changes.
