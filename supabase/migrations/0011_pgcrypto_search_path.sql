-- Supabase installs pgcrypto in the "extensions" schema. These security-definer functions call digest()
-- but were pinned to search_path=public, so on a Supabase project every audited write (journey records,
-- evidence, verification, credentials, applications, organisations, memberships, share links, data
-- requests) and every share link failed with "function digest(text, unknown) does not exist".
-- public stays first, so table and function resolution is unchanged; extensions only supplies digest().
alter function public.chain_audit() set search_path=public,extensions;
alter function public.create_share(uuid[],timestamptz) set search_path=public,extensions;
alter function public.read_share(text) set search_path=public,extensions;
