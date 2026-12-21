\set ON_ERROR_STOP on
-- Background worker (migration 0019): claim_jobs limited to the kinds a worker can finish, and the
-- pg_cron entry point that stays quiet until it is configured.
begin;
create function public.wk_assert(ok boolean, message text) returns void language plpgsql as $$ begin if ok is distinct from true then raise exception 'FAIL: %',message; end if; raise notice 'PASS: %',message; end $$;
delete from background_jobs;
insert into background_jobs(kind,deduplication_key,payload,created_at) values
 ('scan','wk:scan','{}',now()-interval '3 minutes'),
 ('email','wk:email','{}',now()-interval '2 minutes'),
 ('purge_evidence','wk:purge','{}',now()-interval '1 minute'),
 ('purge_evidence','wk:later','{}',now());
update background_jobs set available_at=now()+interval '1 hour' where deduplication_key='wk:later';

select wk_assert((select array_agg(deduplication_key order by created_at) from claim_jobs(10,array['purge_evidence']))=array['wk:purge'],'only the listed kinds are claimed, and only once available');
select wk_assert((select status from background_jobs where deduplication_key='wk:scan')='pending' and (select attempts from background_jobs where deduplication_key='wk:scan')=0,'unlisted kinds stay pending with no attempt used');
select wk_assert((select attempts from background_jobs where deduplication_key='wk:purge')=1 and (select status from background_jobs where deduplication_key='wk:purge')='running','a claimed job is marked running and its attempt counted');
select wk_assert((select count(*) from claim_jobs(1))=1,'batch size limits the claim');
select wk_assert((select count(*) from claim_jobs())=1,'no kind list claims every kind');
select wk_assert((select count(*) from claim_jobs(10,array['scan','email']))=0,'running jobs are not claimed again within ten minutes');
update background_jobs set locked_at=now()-interval '11 minutes' where deduplication_key='wk:scan';
select wk_assert((select array_agg(deduplication_key) from claim_jobs(10,array['scan']))=array['wk:scan'],'a stalled job is reclaimed after ten minutes');
select wk_assert((select attempts from background_jobs where deduplication_key='wk:scan')=2,'reclaiming counts another attempt');

select wk_assert(not has_function_privilege('authenticated','public.claim_jobs(int,text[])','execute'),'signed-in users cannot claim jobs');
select wk_assert(has_function_privilege('service_role','public.claim_jobs(int,text[])','execute'),'the service role can claim jobs');
select wk_assert(not has_function_privilege('authenticated','public.invoke_worker()','execute') and not has_function_privilege('anon','public.invoke_worker()','execute'),'only the database itself can invoke the worker');
select wk_assert(not exists(select 1 from pg_proc where proname='claim_jobs' and pronargs=1),'the old one-argument claim_jobs is gone');
rollback;
