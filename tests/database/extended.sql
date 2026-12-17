\set ON_ERROR_STOP on
begin;
create function public.test_assert(ok boolean, message text) returns void language plpgsql as $$ begin if ok is distinct from true then raise exception 'FAIL: %',message; end if; raise notice 'PASS: %',message; end $$;
grant execute on function public.test_assert(boolean,text) to authenticated;
insert into auth.users(id) values('a0000000-0000-4000-8000-000000000001'),('a0000000-0000-4000-8000-000000000002');
insert into organisations(id,name,kind,status,created_by) values('b0000000-0000-4000-8000-000000000001','TEST Assessment Provider','assessment_provider','verified','a0000000-0000-4000-8000-000000000002');
insert into memberships(user_id,organisation_id,role) values('a0000000-0000-4000-8000-000000000002','b0000000-0000-4000-8000-000000000001','assessor');
set local role authenticated;
select set_config('request.jwt.claim.sub','a0000000-0000-4000-8000-000000000002',true);
select publish_assessment('b0000000-0000-4000-8000-000000000001','TEST Design Challenge','practical','Design a working prototype and explain your tradeoffs.','{"criteria":[{"name":"Accuracy","weight":100}],"passScore":70}');
select set_config('request.jwt.claim.sub','a0000000-0000-4000-8000-000000000001',true);
insert into assessment_submissions(id,user_id,version_id,submission_url) select 'c0000000-0000-4000-8000-000000000001',auth.uid(),id,'https://example.com/test-submission' from assessment_versions limit 1;
select set_config('request.jwt.claim.sub','a0000000-0000-4000-8000-000000000002',true);
select assign_assessor('c0000000-0000-4000-8000-000000000001',auth.uid());
select evaluate_submission('c0000000-0000-4000-8000-000000000001',85,'Clear design reasoning and documented test evidence.');
select test_assert((select assessor_id=auth.uid() and version_id is not null and rubric is not null and evaluated_at is not null and score=85 from assessment_results limit 1),'assessment result retains assessor, version, rubric, score, date and feedback');
do $$ begin begin update assessment_results set score=100; raise exception 'FAIL: mutable assessment result'; exception when insufficient_privilege then raise notice 'PASS: assessment results cannot be rewritten'; end; end $$;
select set_config('request.jwt.claim.sub','a0000000-0000-4000-8000-000000000001',true);
insert into journey_records(id,user_id,title,category,description,contribution,start_date) values('d0000000-0000-4000-8000-000000000001',auth.uid(),'TEST Upload Record','Personal project','A test record for private upload handling.','I created this test evidence.','2026-01-01');
select (begin_evidence_upload('d0000000-0000-4000-8000-000000000001','TEST.pdf','application/pdf',100,repeat('a',64)))->>'id' as upload_id \gset
select set_config('test.upload_id',:'upload_id',true);
do $$ begin begin perform finish_evidence_upload(current_setting('test.upload_id')::uuid); raise exception 'FAIL: absent upload confirmed'; exception when raise_exception then if sqlerrm='Upload not confirmed' then raise notice 'PASS: interrupted upload never reported successful'; else raise; end if; end; end $$;
insert into storage.objects(bucket_id,name,metadata) select 'evidence',storage_path,'{"size":100,"mimetype":"application/pdf"}' from evidence where id=:'upload_id';
select finish_evidence_upload(:'upload_id');
select finish_evidence_upload(:'upload_id');
select test_assert((select count(*)=0 from storage.objects),'unscanned storage objects cannot be downloaded by client');
select test_assert((select scan_status='unscanned' and upload_status='uploaded' from evidence where id=:'upload_id'),'confirmed upload remains explicitly unscanned');
select create_share(array['d0000000-0000-4000-8000-000000000001']::uuid[],now()+interval '1 day') as share_token \gset
select revoke_share((select id from share_links limit 1));
reset role;
select test_assert((select count(*)=1 from background_jobs where deduplication_key='scan:'||:'upload_id'),'repeated upload completion creates only one scan job');
select test_assert((select bool_and(event_hash=encode(extensions.digest(previous_hash||(to_jsonb(a)-'event_hash'-'previous_hash')::text,'sha256'),'hex')) from audit_events a),'audit hashes match canonical event data');
create function public.test_revoked_token(token text) returns void language plpgsql as $$ begin begin perform read_share(token); raise exception 'FAIL: revoked token returned data'; exception when raise_exception then if sqlerrm='Share unavailable or expired' then raise notice 'PASS: exact revoked bearer token is rejected'; else raise; end if; end; end $$;
select test_revoked_token(:'share_token');
rollback;
