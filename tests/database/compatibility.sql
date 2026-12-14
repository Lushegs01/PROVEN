\set ON_ERROR_STOP on
-- PROVEN Fit: compatibility reports are private, server-written and owner-deletable.
begin;
create function public.fit_assert(ok boolean, message text) returns void language plpgsql as $$ begin if ok is distinct from true then raise exception 'FAIL: %',message; end if; raise notice 'PASS: %',message; end $$;
grant execute on function public.fit_assert(boolean,text) to authenticated, anon, service_role;
insert into auth.users(id) values('f1000000-0000-4000-8000-000000000001'),('f1000000-0000-4000-8000-000000000002');

-- The server (service role) records a report through the transactional RPC.
set local role service_role;
select record_compatibility_analysis('f1000000-0000-4000-8000-000000000001',
  jsonb_build_object('source_url','https://jobs.example.com/a','normalized_url','https://jobs.example.com/a','job_source','retrieved','job_title','Data Analyst','organisation','Acme',
    'job_description','Must have SQL.','passport_fingerprint',repeat('a',64),'status','completed','score',50,'verified_coverage',0,'scoring_policy_version','fit-test','extraction_model','test'),
  jsonb_build_array(jsonb_build_object('position',0,'description','SQL','category','skills','priority','essential','kind','skill','weight',1,'match_status','full','fulfilment',1,'evidence_status','self_reported','evidence','[]'::jsonb,'explanation','Shown in a project.','source_quote','Must have SQL.'))) as owner_report \gset
select fit_assert((select count(*)=1 from compatibility_requirements where analysis_id=:'owner_report'),'service role records a report and its requirements together');
do $$ begin begin perform record_compatibility_analysis('f1000000-0000-4000-8000-000000000002',jsonb_build_object('source_url','https://x.example/','normalized_url','https://x.example/','job_source','manual','job_description','x','passport_fingerprint',repeat('b',64),'status','completed','score',150,'verified_coverage',0,'scoring_policy_version','v'),'[]'); raise exception 'FAIL: out-of-range score stored'; exception when check_violation then raise notice 'PASS: scores outside 0-100 are rejected'; end; end $$;
do $$ begin begin perform record_compatibility_analysis('f1000000-0000-4000-8000-000000000002',jsonb_build_object('source_url','https://x.example/','normalized_url','https://x.example/','job_source','manual','job_description','x','passport_fingerprint',repeat('b',64),'status','completed','score',10,'verified_coverage',0,'scoring_policy_version','v','reanalysis_of',(select id from compatibility_analyses limit 1)),'[]'); raise exception 'FAIL: reanalysis linked to another user''s report'; exception when raise_exception then raise notice 'PASS: a reanalysis cannot point at another user''s report'; end; end $$;
reset role;

-- Owner can read their report.
set local role authenticated;
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000001',true);
select fit_assert((select count(*)=1 from compatibility_analyses),'owner reads their report');
select fit_assert((select count(*)=1 from compatibility_requirements),'owner reads their requirement analysis');

-- Owner cannot forge or edit scores, and cannot call the server RPC.
do $$ begin begin update compatibility_analyses set score=100; raise exception 'FAIL: client changed a score'; exception when insufficient_privilege then raise notice 'PASS: clients cannot change a score'; end; end $$;
do $$ begin begin update compatibility_requirements set evidence_status='verified'; raise exception 'FAIL: client changed a verification status'; exception when insufficient_privilege then raise notice 'PASS: clients cannot change a verification status'; end; end $$;
do $$ begin begin insert into compatibility_analyses(user_id,source_url,normalized_url,job_source,job_description,passport_fingerprint,status,score,verified_coverage,scoring_policy_version) values(auth.uid(),'https://x.example/','https://x.example/','manual','x',repeat('c',64),'completed',100,100,'v'); raise exception 'FAIL: client inserted a report'; exception when insufficient_privilege then raise notice 'PASS: clients cannot insert reports'; end; end $$;
do $$ begin begin perform record_compatibility_analysis(auth.uid(),'{}','[]'); raise exception 'FAIL: client called the server write RPC'; exception when insufficient_privilege then raise notice 'PASS: clients cannot call the report write RPC'; end; end $$;

-- Another user sees nothing and cannot delete it.
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000002',true);
select fit_assert((select count(*)=0 from compatibility_analyses),'another user cannot read the report');
select fit_assert((select count(*)=0 from compatibility_requirements),'another user cannot read its requirements');
delete from compatibility_analyses where id=:'owner_report';
reset role;
select fit_assert((select count(*)=1 from compatibility_analyses where id=:'owner_report'),'another user cannot delete the report');

-- Rate limit: the per-minute throttle stops a burst of analyses.
set local role authenticated;
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000002',true);
select begin_compatibility_analysis() from generate_series(1,5);
do $$ begin begin perform begin_compatibility_analysis(); raise exception 'FAIL: burst not throttled'; exception when raise_exception then if sqlerrm='Rate limit exceeded' then raise notice 'PASS: analysis starts are rate limited'; else raise; end if; end; end $$;

-- Owner deletes; requirements cascade.
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000001',true);
delete from compatibility_analyses where id=:'owner_report';
reset role;
select fit_assert((select count(*)=0 from compatibility_requirements where analysis_id=:'owner_report'),'owner delete removes the report and its requirements');

-- Anonymous visitors have no access at all.
set local role anon;
do $$ begin begin perform count(*) from compatibility_analyses; raise exception 'FAIL: anon read reports'; exception when insufficient_privilege then raise notice 'PASS: anonymous users cannot read reports'; end; end $$;
do $$ begin begin perform begin_compatibility_analysis(); raise exception 'FAIL: anon started an analysis'; exception when insufficient_privilege then raise notice 'PASS: anonymous users cannot start analyses'; end; end $$;
reset role;
rollback;
