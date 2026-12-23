\set ON_ERROR_STOP on
-- Education entries an institution can confirm, and the setup-guide flag (migration 0021).
begin;
create function public.ed_assert(ok boolean, message text) returns void language plpgsql as $$ begin if ok is distinct from true then raise exception 'FAIL: %',message; end if; raise notice 'PASS: %',message; end $$;
create function public.ed_rejects(statement text, message text) returns void language plpgsql as $$ begin begin execute statement; exception when others then raise notice 'PASS: % (%)',message,sqlerrm; return; end; raise exception 'FAIL: % (statement succeeded)',message; end $$;
grant execute on function public.ed_assert(boolean,text),public.ed_rejects(text,text) to authenticated;

insert into auth.users(id,email,raw_user_meta_data) values
 ('a2100000-0000-4000-8000-000000000001','ed-student@test.example','{"full_name":"Ed Student"}'),
 ('a2100000-0000-4000-8000-000000000002','ed-verifier@test.example','{"full_name":"Ed Verifier"}'),
 ('a2100000-0000-4000-8000-000000000003','ed-employer@test.example','{"full_name":"Ed Employer Verifier"}'),
 ('a2100000-0000-4000-8000-000000000004','ed-other@test.example','{"full_name":"Ed Other"}');
insert into organisations(id,name,kind,status,created_by) values
 ('a2200000-0000-4000-8000-000000000001','ED University','institution','verified','a2100000-0000-4000-8000-000000000002'),
 ('a2200000-0000-4000-8000-000000000002','ED Employer','employer','verified','a2100000-0000-4000-8000-000000000003'),
 ('a2200000-0000-4000-8000-000000000003','ED Pending College','institution','pending','a2100000-0000-4000-8000-000000000002');
insert into memberships(user_id,organisation_id,role) values
 ('a2100000-0000-4000-8000-000000000002','a2200000-0000-4000-8000-000000000001','verifier'),
 ('a2100000-0000-4000-8000-000000000003','a2200000-0000-4000-8000-000000000002','verifier'),
 ('a2100000-0000-4000-8000-000000000002','a2200000-0000-4000-8000-000000000003','verifier');

set local role authenticated;
select set_config('request.jwt.claim.sub','a2100000-0000-4000-8000-000000000001',true);
select ed_rejects($$insert into affiliations(user_id,institution_name,programme,start_date,status,verified_by) values(auth.uid(),'ED University','B.Sc. Physics','2023-09-01','Verified',auth.uid())$$,'a student cannot add a confirmed entry');
select ed_rejects($$insert into affiliations(user_id,institution_name,programme,start_date,assigned_to) values(auth.uid(),'ED University','B.Sc. Physics','2023-09-01','a2100000-0000-4000-8000-000000000002')$$,'a student cannot set the reviewer directly');
insert into affiliations(id,user_id,institution_name,programme,start_date) values('a2300000-0000-4000-8000-000000000001',auth.uid(),'ED University','B.Sc. Physics','2023-09-01');
select ed_assert((select count(*) from institution_verifier_directory())=1,'the picker lists only verifiers of verified institutions');
select ed_rejects($$select request_affiliation_verification('a2300000-0000-4000-8000-000000000001','a2200000-0000-4000-8000-000000000002','a2100000-0000-4000-8000-000000000003')$$,'an employer verifier cannot be asked to confirm education');
select ed_rejects($$select request_affiliation_verification('a2300000-0000-4000-8000-000000000001','a2200000-0000-4000-8000-000000000003','a2100000-0000-4000-8000-000000000002')$$,'an unverified institution cannot be asked');
select ed_rejects($$update affiliations set status='Verified',verified_by=auth.uid(),decided_at=now()$$,'a student cannot mark their own entry confirmed');
select request_affiliation_verification('a2300000-0000-4000-8000-000000000001','a2200000-0000-4000-8000-000000000001','a2100000-0000-4000-8000-000000000002');
select ed_assert((select status from affiliations where id='a2300000-0000-4000-8000-000000000001')='Pending','a request puts the entry under review');
select ed_rejects($$select request_affiliation_verification('a2300000-0000-4000-8000-000000000001','a2200000-0000-4000-8000-000000000001','a2100000-0000-4000-8000-000000000002')$$,'an entry under review cannot be requested again');

-- Another person cannot see, decide or withdraw it.
select set_config('request.jwt.claim.sub','a2100000-0000-4000-8000-000000000004',true);
select ed_assert((select count(*) from affiliations where id='a2300000-0000-4000-8000-000000000001')=0,'a private entry is hidden from other people');
select ed_rejects($$select decide_affiliation('a2300000-0000-4000-8000-000000000001','Verified','')$$,'only the assigned reviewer can decide');
select ed_rejects($$select cancel_affiliation_verification('a2300000-0000-4000-8000-000000000001')$$,'only the owner can withdraw a request');
with gone as (delete from affiliations where id='a2300000-0000-4000-8000-000000000001' returning 1) select ed_assert((select count(*) from gone)=0,'other people cannot delete the entry');

-- The assigned verifier sees it, with the holder's name, and must explain a refusal.
select set_config('request.jwt.claim.sub','a2100000-0000-4000-8000-000000000002',true);
select ed_assert(exists(select 1 from notifications where user_id=auth.uid() and title='Education to confirm'),'the verifier is notified');
select ed_assert((select holder_name from assigned_affiliations())='Ed Student','the queue shows the holder''s name');
select ed_assert((select count(*) from affiliations where id='a2300000-0000-4000-8000-000000000001')=1,'the assigned verifier can read the entry');
select ed_rejects($$select decide_affiliation('a2300000-0000-4000-8000-000000000001','Not confirmed','no')$$,'a refusal needs a reason');
with changed as (update affiliations set programme='Changed by verifier' where id='a2300000-0000-4000-8000-000000000001' returning 1) select ed_assert((select count(*) from changed)=0,'the verifier cannot edit the entry');
select decide_affiliation('a2300000-0000-4000-8000-000000000001','Verified','Matches our records.');
select ed_assert((select status||' '||(verified_by=auth.uid())::text from affiliations where id='a2300000-0000-4000-8000-000000000001')='Verified true','the decision confirms the entry and records who confirmed it');
select ed_assert((select count(*) from assigned_affiliations())=0,'a decided entry leaves the queue');
select ed_rejects($$select decide_affiliation('a2300000-0000-4000-8000-000000000001','Not confirmed','Changing my mind later.')$$,'a decision cannot be changed afterwards');

-- The owner is told; editing a confirmed entry makes it provisional again.
select set_config('request.jwt.claim.sub','a2100000-0000-4000-8000-000000000001',true);
select ed_assert(exists(select 1 from notifications where user_id=auth.uid() and title='Education confirmed'),'the student is notified of the decision');
update affiliations set end_date='2027-07-31' where id='a2300000-0000-4000-8000-000000000001';
select ed_assert((select status='Provisional' and verified_by is null and decided_at is null from affiliations where id='a2300000-0000-4000-8000-000000000001'),'editing a confirmed entry makes it provisional again');
select ed_rejects($$update affiliations set end_date='2020-01-01' where id='a2300000-0000-4000-8000-000000000001'$$,'the end date cannot precede the start');

-- Refusal, re-request and withdrawal.
select request_affiliation_verification('a2300000-0000-4000-8000-000000000001','a2200000-0000-4000-8000-000000000001','a2100000-0000-4000-8000-000000000002');
select set_config('request.jwt.claim.sub','a2100000-0000-4000-8000-000000000002',true);
select decide_affiliation('a2300000-0000-4000-8000-000000000001','Not confirmed','No student with this name in our 2023 intake.');
select set_config('request.jwt.claim.sub','a2100000-0000-4000-8000-000000000001',true);
select ed_assert((select status||': '||decision_note from affiliations where id='a2300000-0000-4000-8000-000000000001')='Not confirmed: No student with this name in our 2023 intake.','the student sees the reason');
select request_affiliation_verification('a2300000-0000-4000-8000-000000000001','a2200000-0000-4000-8000-000000000001','a2100000-0000-4000-8000-000000000002');
select cancel_affiliation_verification('a2300000-0000-4000-8000-000000000001');
select ed_assert((select status='Provisional' and assigned_to is null from affiliations where id='a2300000-0000-4000-8000-000000000001'),'withdrawing returns the entry to provisional');
select request_affiliation_verification('a2300000-0000-4000-8000-000000000001','a2200000-0000-4000-8000-000000000001','a2100000-0000-4000-8000-000000000002');
update affiliations set programme='B.Sc. Applied Physics' where id='a2300000-0000-4000-8000-000000000001';
select ed_assert((select status from affiliations where id='a2300000-0000-4000-8000-000000000001')='Provisional','editing an entry under review ends the request');
select set_config('request.jwt.claim.sub','a2100000-0000-4000-8000-000000000002',true);
select ed_assert((select count(*) from notifications where user_id=auth.uid() and title='Education request withdrawn')=2,'the verifier is told each time a request ends (withdrawn, then edited)');
select ed_assert((select count(*) from assigned_affiliations())=0,'an ended request leaves the queue');

-- A verifier who leaves the institution can no longer decide.
select set_config('request.jwt.claim.sub','a2100000-0000-4000-8000-000000000001',true);
select request_affiliation_verification('a2300000-0000-4000-8000-000000000001','a2200000-0000-4000-8000-000000000001','a2100000-0000-4000-8000-000000000002');
reset role;
update memberships set active=false where user_id='a2100000-0000-4000-8000-000000000002' and organisation_id='a2200000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub','a2100000-0000-4000-8000-000000000002',true);
select ed_rejects($$select decide_affiliation('a2300000-0000-4000-8000-000000000001','Verified','')$$,'a former verifier cannot decide');

-- Owner deletes; setup-guide flag.
select set_config('request.jwt.claim.sub','a2100000-0000-4000-8000-000000000001',true);
delete from affiliations where id='a2300000-0000-4000-8000-000000000001';
select ed_assert((select count(*) from affiliations where id='a2300000-0000-4000-8000-000000000001')=0,'the owner can remove an entry');
update profiles set onboarded_at=now() where id=auth.uid();
select ed_assert((select onboarded_at is not null from profiles where id=auth.uid()),'a person can mark the setup guide finished');
reset role;
select ed_assert((select count(*) from audit_events where target_type='affiliations' and target_id='a2300000-0000-4000-8000-000000000001')>=5,'education changes are audited');
rollback;
