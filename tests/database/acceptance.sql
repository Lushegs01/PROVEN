\set ON_ERROR_STOP on
begin;
create function public.test_assert(ok boolean, message text) returns void language plpgsql as $$ begin if ok is distinct from true then raise exception 'FAIL: %',message; end if; raise notice 'PASS: %',message; end $$;
grant execute on function public.test_assert(boolean,text) to authenticated,anon;
insert into auth.users(id,raw_user_meta_data) values
('10000000-0000-4000-8000-000000000001','{"full_name":"Test Student"}'),
('10000000-0000-4000-8000-000000000002','{"full_name":"Other Student"}'),
('10000000-0000-4000-8000-000000000003','{"full_name":"Verifier A"}'),
('10000000-0000-4000-8000-000000000004','{"full_name":"Recruiter B"}'),
('10000000-0000-4000-8000-000000000005','{"full_name":"Assessor A"}');
insert into organisations(id,name,kind,status,created_by) values
('20000000-0000-4000-8000-000000000001','TEST ONLY Institution A','institution','verified','10000000-0000-4000-8000-000000000003'),
('20000000-0000-4000-8000-000000000002','TEST ONLY Employer B','employer','verified','10000000-0000-4000-8000-000000000004');
insert into memberships(user_id,organisation_id,role,credential_types) values
('10000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000001','verifier','{}'),
('10000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000001','issuer','{ProfessionalAchievementCredential}'),
('10000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000002','recruiter','{}'),
('10000000-0000-4000-8000-000000000005','20000000-0000-4000-8000-000000000001','assessor','{}');
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select test_assert((select visibility='private' and not discoverable from profiles where id=auth.uid()),'registration trigger creates private profile');
insert into affiliations(user_id,institution_name,programme,start_date) values(auth.uid(),'TEST Non-partner College','Engineering','2025-01-01');
select test_assert((select status='Provisional' from affiliations where user_id=auth.uid()),'national registration permits provisional non-partner education');
insert into journey_records(id,user_id,title,category,description,contribution,start_date) values('30000000-0000-4000-8000-000000000001',auth.uid(),'TEST Solar project','Academic project','Designed irrigation controls for a test project.','I designed the sensor circuit.','2026-01-01');
select add_evidence_link('30000000-0000-4000-8000-000000000001','TEST repository','https://example.com/test');
select request_verification('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003');
select test_assert((select status='Pending verification' from journey_records where id='30000000-0000-4000-8000-000000000001'),'request enters pending state');
do $$ begin begin update journey_records set status='Verified' where id='30000000-0000-4000-8000-000000000001'; raise exception 'FAIL: student rewrote authority field'; exception when insufficient_privilege then raise notice 'PASS: authority fields reject direct writes'; end; end $$;
do $$ begin begin insert into memberships(user_id,organisation_id,role) values(auth.uid(),'20000000-0000-4000-8000-000000000001','issuer'); raise exception 'FAIL: role escalation'; exception when insufficient_privilege then raise notice 'PASS: client role escalation blocked'; end; end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000004',true);
select test_assert((select count(*)=0 from journey_records),'other organisation cannot read private institutional claim');
select test_assert((select count(*)=0 from verification_requests),'other organisation cannot read verification request');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
select test_assert((select count(*)=1 from journey_records),'assigned scoped verifier reads permitted claim');
select test_assert((select count(*)=1 from evidence),'assigned verifier reads external evidence reference');
select decide_verification((select id from verification_requests limit 1),'approved','Compared supplied evidence with test registry.','Registry comparison');
select test_assert((select status='Verified' from journey_records where id='30000000-0000-4000-8000-000000000001'),'authorised review verifies claim');
select test_assert((select count(*)=1 from verification_decisions where actor_id=auth.uid() and length(rationale)>10),'review decision attributable and retained');
select test_assert(not is_member('20000000-0000-4000-8000-000000000002',array['recruiter']),'multi-role verifier issuer has no other tenant recruitment authority');
reset role;
select register_credential('50000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','ProfessionalAchievementCredential','{"id":"urn:uuid:50000000-0000-4000-8000-000000000001","credentialSubject":{"id":"urn:uuid:10000000-0000-4000-8000-000000000001","recordId":"30000000-0000-4000-8000-000000000001"}}','TEST ENVELOPE ONLY - signature tested independently by unit suite',now()+interval '1 year','10000000-0000-4000-8000-000000000003');
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
select set_credential_status('50000000-0000-4000-8000-000000000001','Revoked','TEST revocation to validate history retention');
select test_assert(credential_check('50000000-0000-4000-8000-000000000001')->>'status'='Revoked','independent status query reflects revocation');
select test_assert(credential_check('50000000-0000-4000-8000-000000000001')->>'issuer_name' is not null,'the public check names the issuing organisation');
select test_assert((select count(*)=2 from credential_status_history),'issuance and revocation histories remain intact');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select create_share(array['30000000-0000-4000-8000-000000000001']::uuid[],now()+interval '1 day') as share_token \gset
select test_assert(jsonb_array_length(read_share(:'share_token')->'records')=1,'sharing returns exactly the selected record');
select revoke_share((select id from share_links limit 1));
do $$ begin begin perform read_share((select 'not-valid')); raise exception 'FAIL: revoked link read'; exception when raise_exception then if sqlerrm='Share unavailable or expired' then raise notice 'PASS: unavailable share rejected'; else raise; end if; end; end $$;
insert into data_requests(user_id,kind,details) values(auth.uid(),'access','Please provide access to my test data.');
select test_assert((select count(*)=1 from data_requests),'data-subject request persists');
update journey_records set description='Revised test description requiring an independent re-review.' where id='30000000-0000-4000-8000-000000000001';
select test_assert((select revision=2 and status='Evidence submitted' from journey_records where id='30000000-0000-4000-8000-000000000001'),'claim amendment invalidates approval, advances revision and keeps its evidence status');
select test_assert((select count(*)=1 from record_revisions),'original reviewed content retained');
reset role;
insert into opportunities(id,organisation_id,title,type,description,location,work_mode,deadline,status) values('60000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002','TEST Internship','Internship','Test-only opportunity for recruitment workflow','Lagos','Hybrid',now()+interval '1 month','published');
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select apply_to_opportunity('60000000-0000-4000-8000-000000000001','I contributed to the test engineering project.',array['30000000-0000-4000-8000-000000000001']::uuid[],'[]',true);
do $$ begin begin perform apply_to_opportunity('60000000-0000-4000-8000-000000000001','Another test cover note with enough detail.','{}','[]',true); raise exception 'FAIL: duplicate application accepted'; exception when unique_violation then raise notice 'PASS: duplicate applications prevented'; end; end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000004',true);
select test_assert((select count(*)=1 from journey_records),'recruiter receives only consent-shared application record');
select change_application((select id from applications limit 1),'Shortlisted','Relevant test project evidence');
select invite_interview((select id from applications limit 1),now()+interval '1 day','Test meeting room','Please attend the test interview tomorrow.');
select change_application((select id from applications limit 1),'Interview completed','Test interview completed with panel');
select change_application((select id from applications limit 1),'Offered','Human recruitment panel approved test offer');
select change_application((select id from applications limit 1),'Hired','Test candidate accepted employment offer');
select test_assert((select count(*)=6 from application_history),'full recruitment stage history retained');
select test_assert((select count(*)=1 from interviews),'interview invitation persists');
reset role;
select test_assert((select count(*)>15 from audit_events),'sensitive workflow writes produce audit events');
rollback;

