-- Background worker schedule.
-- 1. claim_jobs can be limited to the job kinds a worker is able to finish, so jobs whose provider is not yet
--    configured (malware scanner, email sender) wait in the queue instead of using up their attempts.
-- 2. public.invoke_worker() calls the "worker" Edge Function; pg_cron runs it every minute where pg_cron and
--    pg_net are available (Supabase). The function URL and shared secret are read from Supabase Vault
--    (names 'worker_url' and 'worker_secret'); until both exist the call is skipped with a warning.

drop function public.claim_jobs(int);
create function public.claim_jobs(batch_size int default 10, kinds text[] default null) returns setof public.background_jobs
language sql security definer set search_path=public as $$
  update background_jobs set status='running',locked_at=now(),attempts=attempts+1
  where id in (
    select id from background_jobs
    where ((status='pending' and available_at<=now()) or (status='running' and locked_at<now()-interval '10 minutes'))
      and (kinds is null or kind=any(kinds))
    order by created_at for update skip locked limit least(greatest(batch_size,1),50))
  returning *
$$;
revoke all on function public.claim_jobs(int,text[]) from public,anon,authenticated;
grant execute on function public.claim_jobs(int,text[]) to service_role;

create function public.invoke_worker() returns bigint language plpgsql security definer set search_path=public as $$
declare target text; secret text;
begin
  select decrypted_secret into target from vault.decrypted_secrets where name='worker_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name='worker_secret';
  if target is null or secret is null then
    raise warning 'Background worker is not configured: add worker_url and worker_secret to Vault';
    return null;
  end if;
  return net.http_post(url:=target, body:='{}'::jsonb,
    headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||secret),
    timeout_milliseconds:=150000);
end $$;
revoke all on function public.invoke_worker() from public,anon,authenticated;

do $$
begin
  if exists(select 1 from pg_available_extensions where name='pg_net') then
    execute 'create extension if not exists pg_net';
  end if;
  if exists(select 1 from pg_extension where extname='pg_cron') then
    -- cron.schedule replaces a job of the same name, so re-running this is safe.
    perform cron.schedule('proven-worker','* * * * *','select public.invoke_worker()');
  end if;
end $$;
