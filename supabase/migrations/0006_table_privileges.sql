-- Newer Supabase projects do not grant table privileges to the API roles by default,
-- which made every client query fail with "permission denied for table ..." (42501).
-- Grant them explicitly (signed-out visitors read only). Row-level security remains the access
-- control: every table in public has RLS enabled.
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant select on all tables in schema public to anon;
grant usage, select on all sequences in schema public to authenticated, service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated, service_role;
alter default privileges in schema public grant select on tables to anon;
alter default privileges in schema public grant usage, select on sequences to authenticated, service_role;

-- Re-apply the narrower privileges from earlier migrations, which the blanket grant above widened.
revoke update on public.journey_records from anon, authenticated;
grant update(title,category,description,contribution,start_date,end_date,organisation_name,visibility,archived_at) on public.journey_records to authenticated;
revoke update on public.notifications from anon, authenticated;
grant update(read_at) on public.notifications to authenticated;
revoke update on public.profiles from anon, authenticated;
grant update(full_name,headline,bio,location,visibility,discoverable,academic_status,links,avatar_path) on public.profiles to authenticated;
revoke update, delete on public.audit_events, public.verification_decisions, public.credential_status_history, public.application_history, public.assessment_results, public.assessment_versions, public.record_revisions from anon, authenticated;
