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
