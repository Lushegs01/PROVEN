\set ON_ERROR_STOP on
-- Interview replies (migration 0014): only the candidate answers, once the invitation is open, and the recruiter is told.
begin;
create function public.int_assert(ok boolean, message text) returns void language plpgsql as $$ begin if ok is distinct from true then raise exception 'FAIL: %',message; end if; raise notice 'PASS: %',message; end $$;
create function public.int_rejects(statement text, expected text, message text) returns void language plpgsql as $$ begin begin execute statement; exception when others then if sqlerrm=expected then raise notice 'PASS: %',message; return; end if; raise exception 'FAIL: % (got %)',message,sqlerrm; end; raise exception 'FAIL: % (no error)',message; end $$;
grant execute on function public.int_assert(boolean,text),public.int_rejects(text,text,text) to authenticated;
insert into auth.users(id,email,raw_user_meta_data) values
 ('f7000000-0000-4000-8000-000000000001','cand@test.example','{"full_name":"Int Candidate"}'),
 ('f7000000-0000-4000-8000-000000000002','rec@test.example','{"full_name":"Int Recruiter"}');
insert into organisations(id,name,kind,status,created_by) values('f8000000-0000-4000-8000-000000000001','INT Employer','employer','verified','f7000000-0000-4000-8000-000000000002');
insert into memberships(user_id,organisation_id,role) values('f7000000-0000-4000-8000-000000000002','f8000000-0000-4000-8000-000000000001','recruiter');
insert into opportunities(id,organisation_id,title,type,description,location,work_mode,deadline,status) values('f9000000-0000-4000-8000-000000000001','f8000000-0000-4000-8000-000000000001','INT Internship','Internship','Test-only opportunity for interview replies','Lagos','Hybrid',now()+interval '1 month','published');
insert into applications(id,opportunity_id,user_id,cover_note,stage) values('fa000000-0000-4000-8000-000000000001','f9000000-0000-4000-8000-000000000001','f7000000-0000-4000-8000-000000000001','A cover note that is long enough.','Interview invited');
insert into interviews(id,application_id,invited_by,scheduled_at,location,message) values
 ('fb000000-0000-4000-8000-000000000001','fa000000-0000-4000-8000-000000000001','f7000000-0000-4000-8000-000000000002',now()+interval '3 days','https://meet.example.com/x','Please join us.'),
 ('fb000000-0000-4000-8000-000000000002','fa000000-0000-4000-8000-000000000001','f7000000-0000-4000-8000-000000000002',now()-interval '1 day','Office','Earlier slot.');
set local role authenticated;
select set_config('request.jwt.claim.sub','f7000000-0000-4000-8000-000000000002',true);
select int_rejects($$select respond_interview('fb000000-0000-4000-8000-000000000001','accepted')$$,'Interview unavailable','the recruiter cannot answer for the candidate');
update interviews set response='accepted' where id='fb000000-0000-4000-8000-000000000001';
select int_assert((select response is null from interviews where id='fb000000-0000-4000-8000-000000000001'),'nobody updates replies directly');
select set_config('request.jwt.claim.sub','f7000000-0000-4000-8000-000000000001',true);
select int_rejects($$select respond_interview('fb000000-0000-4000-8000-000000000002','accepted')$$,'Interview response closed','a past interview cannot be answered');
select int_rejects($$select respond_interview('fb000000-0000-4000-8000-000000000001','maybe')$$,'Invalid interview response','only accept or decline');
select respond_interview('fb000000-0000-4000-8000-000000000001','accepted','See you then.');
select int_assert((select response='accepted' and response_note='See you then.' and responded_at is not null from interviews where id='fb000000-0000-4000-8000-000000000001'),'the candidate accepts an open invitation');
select int_rejects($$select respond_interview('fb000000-0000-4000-8000-000000000001','declined')$$,'Interview already answered','an answered invitation cannot be changed');
select int_assert((select response='accepted' from interviews where id='fb000000-0000-4000-8000-000000000001'),'the first answer stands');
reset role;
select int_assert((select count(*)=1 from notifications where user_id='f7000000-0000-4000-8000-000000000002' and title='Interview accepted'),'the recruiter is notified of the reply');
rollback;
