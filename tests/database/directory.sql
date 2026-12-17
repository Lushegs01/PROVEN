\set ON_ERROR_STOP on
-- Directory lookups (migration 0012): each returns only what its caller may choose from, and nothing otherwise.
begin;
create function public.dir_assert(ok boolean, message text) returns void language plpgsql as $$ begin if ok is distinct from true then raise exception 'FAIL: %',message; end if; raise notice 'PASS: %',message; end $$;
grant execute on function public.dir_assert(boolean,text) to authenticated,anon;

-- Fixtures: student S, verifier V and issuer I at a verified org, verifier U at an unverified org, assessors A1
-- and A2 at a verified provider, outsider O, administrator X.
insert into auth.users(id,email,raw_user_meta_data) values
 ('f1000000-0000-4000-8000-000000000001','student@test.example','{"full_name":"Dir Student"}'),
 ('f1000000-0000-4000-8000-000000000002','verifier@test.example','{"full_name":"Dir Verifier"}'),
 ('f1000000-0000-4000-8000-000000000003','issuer@test.example','{"full_name":"Dir Issuer"}'),
 ('f1000000-0000-4000-8000-000000000004','unverified@test.example','{"full_name":"Dir Unverified"}'),
 ('f1000000-0000-4000-8000-000000000005','a1@test.example','{"full_name":"Dir Assessor One"}'),
 ('f1000000-0000-4000-8000-000000000006','a2@test.example','{"full_name":"Dir Assessor Two"}'),
 ('f1000000-0000-4000-8000-000000000007','outsider@test.example','{"full_name":"Dir Outsider"}'),
 ('f1000000-0000-4000-8000-000000000008','Admin@Test.example','{"full_name":"Dir Admin"}');
insert into organisations(id,name,kind,status,created_by) values
 ('f2000000-0000-4000-8000-000000000001','DIR Faculty','institution','verified','f1000000-0000-4000-8000-000000000002'),
 ('f2000000-0000-4000-8000-000000000002','DIR Pending Org','institution','registered','f1000000-0000-4000-8000-000000000004'),
 ('f2000000-0000-4000-8000-000000000003','DIR Skills Board','assessment_provider','verified','f1000000-0000-4000-8000-000000000005'),
 ('f2000000-0000-4000-8000-000000000004','DIR Platform','professional_body','verified','f1000000-0000-4000-8000-000000000008');
insert into memberships(user_id,organisation_id,role,credential_types) values
 ('f1000000-0000-4000-8000-000000000002','f2000000-0000-4000-8000-000000000001','verifier','{}'),
 ('f1000000-0000-4000-8000-000000000003','f2000000-0000-4000-8000-000000000001','issuer','{ProfessionalAchievementCredential}'),
 ('f1000000-0000-4000-8000-000000000004','f2000000-0000-4000-8000-000000000002','verifier','{}'),
 ('f1000000-0000-4000-8000-000000000005','f2000000-0000-4000-8000-000000000003','assessor','{}'),
 ('f1000000-0000-4000-8000-000000000006','f2000000-0000-4000-8000-000000000003','assessor','{}'),
 ('f1000000-0000-4000-8000-000000000008','f2000000-0000-4000-8000-000000000004','platform_admin','{}');
-- An approved, verified claim by S, reviewed by the faculty.
insert into journey_records(id,user_id,title,category,description,contribution,start_date) values
 ('f3000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001','DIR Capstone','Academic project','A capstone project on solar irrigation.','Built the controller.','2026-01-01');
update journey_records set status='Verified' where id='f3000000-0000-4000-8000-000000000001';
insert into verification_requests(record_id,requester_id,organisation_id,assigned_to,record_revision,status)
 select id,user_id,'f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000002',revision,'approved' from journey_records where id='f3000000-0000-4000-8000-000000000001';

set local role authenticated;

-- Verifier directory
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000001',true);
select dir_assert((select count(*)=1 and bool_and(verifier_name='Dir Verifier' and organisation_name='DIR Faculty') from verifier_directory() where organisation_name like 'DIR %'),'a student sees verified organisations'' verifiers only');
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000002',true);
select dir_assert((select count(*)=0 from verifier_directory() where verifier_id=auth.uid()),'verifiers never see themselves as a choice');
select set_config('request.jwt.claim.sub','',true);
select dir_assert((select count(*)=0 from verifier_directory()),'signed-out callers get no verifiers');

-- Issuable claims
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000003',true);
select dir_assert((select count(*)=1 and bool_and(title='DIR Capstone' and holder_name='Dir Student') from issuable_claims()),'an issuer sees approved claims for their organisation');
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000002',true);
select dir_assert((select count(*)=0 from issuable_claims()),'a verifier without issuer membership sees none');
reset role;
insert into credentials(subject_id,issuer_id,record_id,issued_by,credential_type,payload,proof) values('f1000000-0000-4000-8000-000000000001','f2000000-0000-4000-8000-000000000001','f3000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000003','ProfessionalAchievementCredential','{}','x');
set local role authenticated;
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000003',true);
select dir_assert((select count(*)=0 from issuable_claims()),'claims that already hold a credential from the organisation are not offered again');

-- Organisation staff
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000005',true);
select dir_assert((select count(*)=2 from organisation_staff('f2000000-0000-4000-8000-000000000003','assessor')),'an assessor sees their organisation''s assessors');
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000007',true);
select dir_assert((select count(*)=0 from organisation_staff('f2000000-0000-4000-8000-000000000003','assessor')),'non-members see no staff');

-- Administrator lookups need an MFA-verified platform administrator
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000008',true);
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
select dir_assert((select count(*)=0 from admin_organisations()) and admin_user_by_email('student@test.example') is null,'an administrator without MFA gets nothing');
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
select dir_assert((select registrant_email='unverified@test.example' and status='registered' from admin_organisations() where name='DIR Pending Org'),'a verified administrator sees organisations with their registrant');
select dir_assert(admin_user_by_email('  ADMIN@test.example ')='f1000000-0000-4000-8000-000000000008','email lookup ignores case and spaces');
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000007',true);
select dir_assert((select count(*)=0 from admin_organisations()) and admin_user_by_email('student@test.example') is null,'other users with an MFA session get nothing');

reset role;
rollback;
