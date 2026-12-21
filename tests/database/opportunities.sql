\set ON_ERROR_STOP on
-- Opportunities (migration 0018): suspended organisations, posting integrity, applying with required documents
-- and an eligibility declaration, saved opportunities with deadline reminders, and opportunity alerts.
begin;
create function public.op_assert(ok boolean, message text) returns void language plpgsql as $$ begin if ok is distinct from true then raise exception 'FAIL: %',message; end if; raise notice 'PASS: %',message; end $$;
create function public.op_rejects(statement text, expected text, message text) returns void language plpgsql as $$ begin begin execute statement; exception when others then if sqlerrm=expected or sqlstate=expected then raise notice 'PASS: %',message; return; end if; raise exception 'FAIL: % (got % %)',message,sqlstate,sqlerrm; end; raise exception 'FAIL: % (no error)',message; end $$;
grant execute on function public.op_assert(boolean,text),public.op_rejects(text,text,text) to authenticated;

insert into auth.users(id,email,raw_user_meta_data) values
 ('a1800000-0000-4000-8000-000000000001','op-cand@test.example','{"full_name":"Op Candidate"}'),
 ('a1800000-0000-4000-8000-000000000002','op-rec@test.example','{"full_name":"Op Recruiter"}'),
 ('a1800000-0000-4000-8000-000000000003','op-other@test.example','{"full_name":"Op Other"}'),
 ('a1800000-0000-4000-8000-000000000004','op-watch@test.example','{"full_name":"Op Watcher"}');
insert into organisations(id,name,kind,status,created_by) values
 ('a2800000-0000-4000-8000-000000000001','OP Employer','employer','verified','a1800000-0000-4000-8000-000000000002'),
 ('a2800000-0000-4000-8000-000000000002','OP Second','employer','verified','a1800000-0000-4000-8000-000000000003');
insert into memberships(user_id,organisation_id,role) values
 ('a1800000-0000-4000-8000-000000000002','a2800000-0000-4000-8000-000000000001','recruiter'),
 ('a1800000-0000-4000-8000-000000000003','a2800000-0000-4000-8000-000000000002','recruiter');
insert into journey_records(id,user_id,title,category,description,contribution,start_date) values
 ('a3800000-0000-4000-8000-000000000001','a1800000-0000-4000-8000-000000000001','OP Project','Academic project','A project used to test applications.','Did the work.','2026-01-01'),
 ('a3800000-0000-4000-8000-000000000002','a1800000-0000-4000-8000-000000000001','OP Documents','Academic project','A record holding the CV.','Wrote the CV.','2026-01-01'),
 ('a3800000-0000-4000-8000-000000000003','a1800000-0000-4000-8000-000000000003','OP Theirs','Academic project','Somebody else''s record.','Not mine.','2026-01-01');
insert into evidence(id,record_id,user_id,kind,label,storage_path,mime_type,size_bytes,sha256,upload_status,scan_status,finalized_at) values
 ('a4800000-0000-4000-8000-000000000001','a3800000-0000-4000-8000-000000000002','a1800000-0000-4000-8000-000000000001','file','My CV','a1800000-0000-4000-8000-000000000001/cv.pdf','application/pdf',100,repeat('a',64),'uploaded','clean',now()),
 ('a4800000-0000-4000-8000-000000000002','a3800000-0000-4000-8000-000000000002','a1800000-0000-4000-8000-000000000001','file','Unchecked transcript','a1800000-0000-4000-8000-000000000001/tr.pdf','application/pdf',100,repeat('b',64),'uploaded','unscanned',now()),
 ('a4800000-0000-4000-8000-000000000003','a3800000-0000-4000-8000-000000000003','a1800000-0000-4000-8000-000000000003','file','Their CV','a1800000-0000-4000-8000-000000000003/cv.pdf','application/pdf',100,repeat('c',64),'uploaded','clean',now());
insert into evidence(id,record_id,user_id,kind,label,external_url) values
 ('a4800000-0000-4000-8000-000000000004','a3800000-0000-4000-8000-000000000001','a1800000-0000-4000-8000-000000000001','url','Portfolio','https://example.com/portfolio');

-- Posting integrity ------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claim.sub','a1800000-0000-4000-8000-000000000002',true);
select op_rejects($$insert into opportunities(organisation_id,title,type,description,location,work_mode,deadline,status) values('a2800000-0000-4000-8000-000000000001','Late post','Internship','A posting whose deadline has passed.','Lagos','Remote',now()-interval '1 day','published')$$,'Deadline must be in the future','a posting cannot be published with a past deadline');
insert into opportunities(id,organisation_id,title,type,description,location,work_mode,deadline,status,documents) values
 ('a5800000-0000-4000-8000-000000000001','a2800000-0000-4000-8000-000000000001','OP Data Internship','Internship','Analyse datasets for the operations team.','Lagos','Hybrid',now()+interval '30 days','draft',array['CV']);
select op_assert((select published_at is null from opportunities where id='a5800000-0000-4000-8000-000000000001'),'a draft has no publication time');
select op_rejects($$insert into opportunities(organisation_id,title,type,description,location,work_mode,deadline,documents) values('a2800000-0000-4000-8000-000000000001','Bad docs','Internship','A posting with duplicate documents.','Lagos','Remote',now()+interval '3 days',array['CV','cv'])$$,'23514','required document names must be distinct');
select op_rejects($$insert into opportunities(organisation_id,title,type,description,location,work_mode,deadline,academic_level) values('a2800000-0000-4000-8000-000000000001','Bad level','Internship','A posting with an unknown level.','Lagos','Remote',now()+interval '3 days','PhD-ish')$$,'23514','academic level must be one of the listed values');
select op_rejects($$update opportunities set organisation_id='a2800000-0000-4000-8000-000000000002' where id='a5800000-0000-4000-8000-000000000001'$$,'An opportunity cannot move to another organisation','a posting cannot move organisation');

-- Alerts: created before publication so they fire on it ------------------------------------------------
select set_config('request.jwt.claim.sub','a1800000-0000-4000-8000-000000000004',true);
insert into opportunity_alerts(query,type,location) values(' data ','Internship','lagos');
insert into opportunity_alerts(query) values('nursing');
select op_assert((select query='data' from opportunity_alerts where location='lagos'),'alert text is trimmed');
select op_rejects($$insert into opportunity_alerts(query) values('nursing')$$,'23505','the same alert cannot be saved twice');
select op_rejects($$insert into opportunity_alerts(user_id,query) values('a1800000-0000-4000-8000-000000000001','x')$$,'42501','an alert cannot be created for someone else');
insert into opportunity_alerts(query) select 'alert '||g from generate_series(1,8) g;
select op_rejects($$insert into opportunity_alerts(query) values('one too many')$$,'Opportunity alert limit reached','at most ten alerts per person');
select op_rejects($$update opportunity_alerts set query='changed'$$,'42501','alerts cannot be edited in place');

select set_config('request.jwt.claim.sub','a1800000-0000-4000-8000-000000000002',true);
update opportunities set status='published' where id='a5800000-0000-4000-8000-000000000001';
select op_assert((select published_at is not null from opportunities where id='a5800000-0000-4000-8000-000000000001'),'publishing records the publication time');
update opportunities set status='closed' where id='a5800000-0000-4000-8000-000000000001';
update opportunities set status='published' where id='a5800000-0000-4000-8000-000000000001';
reset role;
select op_assert((select count(*)=1 from notifications where user_id='a1800000-0000-4000-8000-000000000004' and title='New opportunity matches your alert'),'a matching alert notifies once, on first publication only');
select op_assert((select count(*)=0 from notifications where user_id='a1800000-0000-4000-8000-000000000001' and title='New opportunity matches your alert'),'people without a matching alert are not notified');

-- Visibility and saved opportunities -------------------------------------------------------------
insert into opportunities(id,organisation_id,title,type,description,location,work_mode,deadline,status) values
 ('a5800000-0000-4000-8000-000000000002','a2800000-0000-4000-8000-000000000002','OP Hidden Draft','Internship','A draft from another organisation.','Abuja','Remote',now()+interval '10 days','draft'),
 ('a5800000-0000-4000-8000-000000000003','a2800000-0000-4000-8000-000000000001','OP Closing Soon','Internship','A posting that closes tomorrow.','Lagos','Onsite',now()+interval '1 day','published');
set local role authenticated;
select set_config('request.jwt.claim.sub','a1800000-0000-4000-8000-000000000002',true);
select op_assert((select count(*)=0 from opportunities where id='a5800000-0000-4000-8000-000000000002'),'recruiters do not see other organisations'' drafts');
select set_config('request.jwt.claim.sub','a1800000-0000-4000-8000-000000000001',true);
select op_assert((select count(*)=2 from opportunities where id::text like 'a58%'),'candidates see published postings of verified organisations only');
select op_assert((select name='OP Employer' and verified from opportunity_organisation('a5800000-0000-4000-8000-000000000001')),'candidates see who posted an opportunity');
insert into saved_opportunities(opportunity_id) values('a5800000-0000-4000-8000-000000000003'),('a5800000-0000-4000-8000-000000000001');
select op_rejects($$insert into saved_opportunities(opportunity_id) values('a5800000-0000-4000-8000-000000000002')$$,'42501','a hidden posting cannot be saved');
select op_rejects($$update saved_opportunities set reminded_at=now()$$,'42501','saved rows cannot be edited by clients');
select op_rejects($$select send_deadline_reminders()$$,'42501','clients cannot run the reminder job');
reset role;
set local role service_role;
select op_assert((select send_deadline_reminders()=1),'one reminder for the saved posting closing within 48 hours');
select op_assert((select send_deadline_reminders()=0),'reminders are sent only once');
reset role;
select op_assert((select count(*)=1 from notifications where user_id='a1800000-0000-4000-8000-000000000001' and title='Deadline approaching' and href='/workspace/opportunities/a5800000-0000-4000-8000-000000000003'),'the reminder links to the posting');

-- Applying ---------------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claim.sub','a1800000-0000-4000-8000-000000000001',true);
select op_rejects($$select apply_to_opportunity('a5800000-0000-4000-8000-000000000001','I would like to join the operations team.','{}','[{"name":"CV","evidence_id":"a4800000-0000-4000-8000-000000000001"}]',false)$$,'Eligibility confirmation required','applying needs the eligibility declaration');
select op_rejects($$select apply_to_opportunity('a5800000-0000-4000-8000-000000000001','I would like to join the operations team.','{}','[]',true)$$,'Required documents missing','every required document must be provided');
select op_rejects($$select apply_to_opportunity('a5800000-0000-4000-8000-000000000001','I would like to join the operations team.','{}','[{"name":"Passport photo","evidence_id":"a4800000-0000-4000-8000-000000000001"}]',true)$$,'Required documents missing','documents the posting did not ask for are refused');
select op_rejects($$select apply_to_opportunity('a5800000-0000-4000-8000-000000000001','I would like to join the operations team.','{}','[{"name":"CV","evidence_id":"a4800000-0000-4000-8000-000000000003"}]',true)$$,'Document evidence unavailable','another person''s evidence cannot be submitted');
select op_rejects($$select apply_to_opportunity('a5800000-0000-4000-8000-000000000001','I would like to join the operations team.','{}','[{"name":"CV","evidence_id":"a4800000-0000-4000-8000-000000000002"}]',true)$$,'Document evidence unavailable','a file that has not passed its security check cannot be submitted');
select op_rejects($$select apply_to_opportunity('a5800000-0000-4000-8000-000000000001','I would like to join the operations team.','{}','[{"name":"CV","evidence_id":"not-a-uuid"}]',true)$$,'Required documents missing','malformed document entries are refused');
select op_rejects($$select apply_to_opportunity('a5800000-0000-4000-8000-000000000001','I would like to join the operations team.',array['a3800000-0000-4000-8000-000000000003']::uuid[],'[{"name":"CV","evidence_id":"a4800000-0000-4000-8000-000000000001"}]',true)$$,'Cannot share another person''s records','another person''s records cannot be shared');
select apply_to_opportunity('a5800000-0000-4000-8000-000000000001','I would like to join the operations team.',array['a3800000-0000-4000-8000-000000000001']::uuid[],'[{"name":"CV","evidence_id":"a4800000-0000-4000-8000-000000000001"}]',true);
select op_assert((select shared_record_ids @> array['a3800000-0000-4000-8000-000000000001','a3800000-0000-4000-8000-000000000002']::uuid[] and cardinality(shared_record_ids)=2 and eligibility_confirmed_at is not null and documents->0->>'label'='My CV' from applications where opportunity_id='a5800000-0000-4000-8000-000000000001'),'the application records the declaration and shares the claim holding each document');
reset role;
select op_assert((select count(*)=1 from notifications where user_id='a1800000-0000-4000-8000-000000000002' and title='New application' and href like '/workspace/employer/applications/%'),'the organisation''s recruiters are told about the application');
set local role authenticated;
select set_config('request.jwt.claim.sub','a1800000-0000-4000-8000-000000000002',true);
select op_assert((select count(*)=1 from evidence where id='a4800000-0000-4000-8000-000000000001'),'the recruiter can see the submitted document');
select op_rejects($$update opportunities set documents=array['CV','Cover letter'] where id='a5800000-0000-4000-8000-000000000001'$$,'Required documents are fixed once people have applied','required documents cannot change after someone applied');
update opportunities set responsibilities='Clean and analyse operational data.' where id='a5800000-0000-4000-8000-000000000001';
select op_assert((select responsibilities<>'' and updated_at>=created_at from opportunities where id='a5800000-0000-4000-8000-000000000001'),'other details can still be edited');

-- A suspended organisation ----------------------------------------------------------------------
reset role;
update organisations set status='suspended' where id='a2800000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub','a1800000-0000-4000-8000-000000000003',true);
select op_assert((select count(*)=0 from opportunities where organisation_id='a2800000-0000-4000-8000-000000000001'),'a suspended organisation''s postings are hidden');
select op_rejects($$select apply_to_opportunity('a5800000-0000-4000-8000-000000000003','I would like to apply to this role please.','{}','[]',true)$$,'Opportunity not accepting applications','a suspended organisation''s postings accept no applications');
select set_config('request.jwt.claim.sub','a1800000-0000-4000-8000-000000000001',true);
select op_assert((select count(*)=1 from opportunities where id='a5800000-0000-4000-8000-000000000001'),'an applicant still sees what they applied to');
select op_assert((select not verified from opportunity_organisation('a5800000-0000-4000-8000-000000000001')),'and that the organisation is no longer verified');
select op_assert((select count(*)=0 from opportunity_organisation('a5800000-0000-4000-8000-000000000003')),'others learn nothing about the suspended organisation');
select set_config('request.jwt.claim.sub','a1800000-0000-4000-8000-000000000002',true);
update opportunities set title='Changed while suspended' where id='a5800000-0000-4000-8000-000000000003';
reset role;
select op_assert((select title='OP Closing Soon' from opportunities where id='a5800000-0000-4000-8000-000000000003'),'recruiters of a suspended organisation cannot edit postings');
set local role service_role;
update saved_opportunities set reminded_at=null;
select op_assert((select send_deadline_reminders()=0),'no reminders for a suspended organisation''s postings');
reset role;
update organisations set status='verified' where id='a2800000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub','a1800000-0000-4000-8000-000000000003',true);
select op_assert((select count(*)=2 from opportunities where organisation_id='a2800000-0000-4000-8000-000000000001'),'postings return when the organisation is verified again');
reset role;
rollback;
