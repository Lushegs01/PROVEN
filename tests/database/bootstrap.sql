-- Disposable local PostgreSQL only. These shims stand in for Supabase-managed schemas.
-- They do NOT test GoTrue, PostgREST or the Storage service.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb not null default '{}');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
-- Supabase installs pgcrypto in the extensions schema, not public; mirror that so functions pinned to
-- search_path=public that call digest() fail here exactly as they would on a real project.
create schema extensions;
create extension pgcrypto schema extensions;
create schema storage;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,metadata jsonb);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name,'/') $$;
grant usage on schema public,auth,storage,extensions to anon,authenticated,service_role;
grant execute on function auth.uid(),auth.jwt(),storage.foldername(text) to anon,authenticated,service_role;
alter default privileges in schema public grant select,insert,update,delete on tables to authenticated;
alter default privileges in schema public grant select on tables to anon;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant usage,select on sequences to authenticated,service_role;
grant select,insert,delete on storage.objects to authenticated;
grant select on storage.objects to anon;
