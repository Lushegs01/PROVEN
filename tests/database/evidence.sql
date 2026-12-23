\set ON_ERROR_STOP on
-- Evidence attachments: lifecycle, limits, file access, reviewer feedback, snapshots and reconciliation.
begin;
create function public.ev_assert(ok boolean, message text) returns void language plpgsql as $$ begin if ok is distinct from true then raise exception 'FAIL: %',message; end if; raise notice 'PASS: %',message; end $$;
-- Runs a statement as the current role and asserts it fails with the expected message (or SQLSTATE).
create function public.ev_rejects(statement text, expected text, message text) returns void language plpgsql as $$
begin
  begin execute statement; exception when others then
    if sqlerrm=expected or sqlstate=expected then raise notice 'PASS: %',message; return; end if;
    raise exception 'FAIL: % (got % / %)',message,sqlstate,sqlerrm;
  end;
  raise exception 'FAIL: % (statement succeeded)',message;
end $$;
grant execute on function public.ev_assert(boolean,text),public.ev_rejects(text,text,text) to authenticated,anon,service_role;

-- Fixtures: student A, student B, assigned verifier V, verifier W at another organisation.
insert into auth.users(id) values('e1000000-0000-4000-8000-00000000000a'),('e1000000-0000-4000-8000-00000000000b'),('e1000000-0000-4000-8000-00000000000c'),('e1000000-0000-4000-8000-00000000000d');
insert into organisations(id,name,kind,status,created_by) values('e2000000-0000-4000-8000-000000000001','TEST Verifying Org','employer','verified','e1000000-0000-4000-8000-00000000000c'),('e2000000-0000-4000-8000-000000000002','TEST Other Org','employer','verified','e1000000-0000-4000-8000-00000000000d');
insert into memberships(user_id,organisation_id,role) values('e1000000-0000-4000-8000-00000000000c','e2000000-0000-4000-8000-000000000001','verifier'),('e1000000-0000-4000-8000-00000000000d','e2000000-0000-4000-8000-000000000002','verifier');
insert into storage.buckets(id,name,public) values('evidence','evidence',false) on conflict do nothing;

set local role authenticated;
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-00000000000a',true);
insert into journey_records(id,user_id,title,category,description,contribution,start_date) values('e3000000-0000-4000-8000-000000000001',auth.uid(),'TEST Internship','Internship','A six-month software engineering internship.','Built the reporting service.','2026-01-01');

-- Starting uploads: formats, sizes, hashes and duplicates are enforced by the database.
select (begin_evidence_upload('e3000000-0000-4000-8000-000000000001','../../etc/letter.pdf','application/pdf',1000,repeat('1',64),'Completion letter','official_document'))->>'id' as pdf_id \gset
select ev_assert((select storage_path=auth.uid()||'/e3000000-0000-4000-8000-000000000001/'||id and original_filename='letter.pdf' and upload_status='pending' and scan_status='unscanned' and record_revision=1 from evidence where id=:'pdf_id'),'upload gets a random owner-scoped storage path and a sanitised file name');
select ev_assert((select (begin_evidence_upload('e3000000-0000-4000-8000-000000000001','letter.pdf','application/pdf',1000,repeat('1',64)))->>'id'=:'pdf_id'),'repeating an unfinished upload resumes it instead of duplicating it');
select ev_rejects($$select begin_evidence_upload('e3000000-0000-4000-8000-000000000001','page.html','text/html',10,repeat('2',64))$$,'Evidence file type not accepted','unapproved file types are rejected');
select ev_rejects($$select begin_evidence_upload('e3000000-0000-4000-8000-000000000001','big.pdf','application/pdf',26214401,repeat('3',64))$$,'Evidence file too large','files above the configured size are rejected');
select ev_rejects($$select begin_evidence_upload('e3000000-0000-4000-8000-000000000001','a.pdf','application/pdf',10,'not-a-hash')$$,'Invalid evidence','a missing content hash is rejected');
select ev_rejects($$insert into evidence(record_id,user_id,kind,label,storage_path,mime_type,size_bytes) values('e3000000-0000-4000-8000-000000000001',auth.uid(),'file','x',auth.uid()||'/x','application/pdf',1)$$,'42501','clients cannot insert evidence rows directly');
select ev_rejects(format($$update evidence set scan_status='clean' where id=%L$$,:'pdf_id'),'42501','clients cannot mark evidence as scanned');

-- Finishing: only a stored object of the declared size and type counts.
select ev_rejects(format($$select finish_evidence_upload(%L)$$,:'pdf_id'),'Upload not confirmed','an upload with no stored object is never confirmed');
insert into storage.objects(bucket_id,name,metadata) select 'evidence',storage_path,'{"size":999,"mimetype":"application/pdf"}' from evidence where id=:'pdf_id';
select ev_rejects(format($$select finish_evidence_upload(%L)$$,:'pdf_id'),'Upload not confirmed','a stored object of the wrong size is not confirmed');
reset role;
update storage.objects set metadata='{"size":1000,"mimetype":"application/pdf"}' where name like '%'||:'pdf_id';
set local role authenticated;
select finish_evidence_upload(:'pdf_id');
select finish_evidence_upload(:'pdf_id');
select ev_assert((select upload_status='uploaded' and scan_status='unscanned' and finalized_at is not null from evidence where id=:'pdf_id'),'finished upload awaits its security scan');
select ev_assert((select status='Evidence submitted' from journey_records where id='e3000000-0000-4000-8000-000000000001'),'claim shows evidence submitted, not verified');
select ev_assert((select count(*)=0 from storage.objects),'owner cannot open a file before it passes the scan');
select ev_rejects(format($$select authorize_evidence_access(%L,'preview')$$,:'pdf_id'),'Evidence unavailable','unscanned files cannot be previewed');

-- A file whose leading bytes do not match its declared type is rejected at once.
select (begin_evidence_upload('e3000000-0000-4000-8000-000000000001','photo.png','image/png',500,repeat('4',64)))->>'id' as fake_id \gset
insert into storage.objects(bucket_id,name,metadata) select 'evidence',storage_path,'{"size":500,"mimetype":"image/png"}' from evidence where id=:'fake_id';
select finish_evidence_upload(:'fake_id',false);
select ev_assert((select scan_status='rejected' and scan_detail='content_mismatch' from evidence where id=:'fake_id'),'content-type mismatch is rejected');
select ev_rejects($$select request_verification('e3000000-0000-4000-8000-000000000001','e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-00000000000c')$$,'Attachments not ready','verification cannot be requested while attachments are unscanned or failed');

reset role;
select ev_assert((select count(*)=1 from background_jobs where deduplication_key='scan:'||:'pdf_id'),'one scan job per finished upload');
select ev_assert((select count(*)=1 from background_jobs where deduplication_key='purge:'||:'fake_id'),'rejected content is queued for deletion');
set local role service_role;
select record_evidence_scan(:'pdf_id','clean','basic_checks');
select record_evidence_scan(:'pdf_id','quarantined');
reset role;
select ev_assert((select scan_detail='basic_checks' from evidence where id=:'pdf_id'),'a file can be released after the worker''s own checks when no scanner is configured');
select ev_assert((select scan_status='clean' from evidence where id=:'pdf_id'),'a final scan verdict cannot be overwritten');
select ev_assert((select count(*)=1 from notifications where user_id='e1000000-0000-4000-8000-00000000000a' and title='Evidence ready'),'owner is told once when evidence passes checks');
set local role authenticated;
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-00000000000a',true);
select ev_rejects($$select record_evidence_scan(id,'clean') from evidence limit 1$$,'42501','clients cannot record scan results');
select withdraw_evidence(:'fake_id','Wrong file');
select ev_assert((select count(*)=1 from storage.objects),'owner can open their clean file');
select (authorize_evidence_access(:'pdf_id','download'))->>'storage_path' is not null as owner_access \gset
select ev_assert((select count(*)=0 from evidence_access_log),'owner access is not logged as third-party access');
select add_evidence_link('e3000000-0000-4000-8000-000000000001','Project repository','https://example.com/repo','The code I wrote','project_artifact') as link_id \gset
select ev_rejects($$select add_evidence_link('e3000000-0000-4000-8000-000000000001','Again','https://example.com/repo')$$,'Duplicate evidence','the same link cannot be attached twice');
select ev_rejects($$select add_evidence_link('e3000000-0000-4000-8000-000000000001','Insecure','http://example.com')$$,'Invalid evidence','links must use HTTPS');
select ev_rejects($$select add_evidence_link('e3000000-0000-4000-8000-000000000001','Disguised','https://trusted.example@attacker.example/x')$$,'Invalid evidence','links cannot embed a user name that disguises their destination');
select ev_rejects($$select add_evidence_link('e3000000-0000-4000-8000-000000000001','Disguised','https://user:pass@example.com/')$$,'Invalid evidence','links cannot embed credentials');
select update_evidence_details(:'pdf_id','Official completion letter','certificate');
select ev_assert((select description='Official completion letter' and category='certificate' from evidence where id=:'pdf_id'),'owner can describe and categorise evidence');

-- Other students see nothing, even of a public record.
update profiles set visibility='public' where id=auth.uid();
update journey_records set visibility='public' where id='e3000000-0000-4000-8000-000000000001';
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-00000000000b',true);
select ev_assert((select count(*)=1 from journey_records where id='e3000000-0000-4000-8000-000000000001'),'another user can read the public claim');
select ev_assert((select count(*)=0 from evidence),'another user cannot read evidence rows of a public claim');
select ev_assert((select count(*)=0 from storage.objects),'another user cannot open evidence files of a public claim');
select ev_assert((select files=1 and links=1 from evidence_summaries(array['e3000000-0000-4000-8000-000000000001']::uuid[])),'public readers see only evidence counts');
reset role;
set local role anon;
select ev_assert((select files=1 from evidence_summaries(array['e3000000-0000-4000-8000-000000000001']::uuid[])),'signed-out visitors of a public Passport see evidence counts');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-00000000000b',true);
select ev_rejects(format($$select authorize_evidence_access(%L,'download')$$,:'pdf_id'),'Evidence unavailable','another user cannot get a download for the file');
select ev_rejects($$select begin_evidence_upload('e3000000-0000-4000-8000-000000000001','x.pdf','application/pdf',10,repeat('5',64))$$,'Record unavailable','another user cannot upload against the claim');
select ev_rejects(format($$select withdraw_evidence(%L)$$,:'pdf_id'),'Evidence unavailable','another user cannot withdraw the evidence');
select ev_rejects(format($$select update_evidence_details(%L,'hijacked')$$,:'pdf_id'),'Evidence unavailable','another user cannot edit evidence details');
reset role;
set local role anon;
select ev_rejects($$select begin_evidence_upload('e3000000-0000-4000-8000-000000000001','x.pdf','application/pdf',10,repeat('6',64))$$,'42501','signed-out visitors cannot upload');
select ev_assert((select count(*)=0 from evidence),'signed-out visitors cannot read evidence');
reset role;

-- Verification: the request snapshots the evidence set; only the assigned verifier sees files.
set local role authenticated;
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-00000000000a',true);
select request_verification('e3000000-0000-4000-8000-000000000001','e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-00000000000c') as request_id \gset
select ev_assert((select evidence_ids @> array[:'pdf_id',:'link_id']::uuid[] and cardinality(evidence_ids)=2 from verification_requests where id=:'request_id'),'request records exactly the evidence available when it was made');
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-00000000000d',true);
select ev_assert((select count(*)=0 from evidence),'a verifier who is not assigned cannot read the evidence');
select ev_rejects(format($$select review_evidence(%L,'reviewed','Looked at the letter closely.')$$,:'pdf_id'),'Review not authorised','a verifier who is not assigned cannot review evidence');
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-00000000000c',true);
select ev_assert((select count(*)=2 from evidence),'the assigned verifier reads the claim''s evidence');
select ev_assert((select count(*)=1 from storage.objects),'the assigned verifier can open the clean file');
select authorize_evidence_access(:'pdf_id','preview');
select authorize_evidence_access(:'pdf_id','preview');
select ev_assert((select count(*)=0 from evidence_access_log),'reviewers cannot read the access log');
reset role;
select ev_assert((select count(*)=1 from evidence_access_log where actor_id='e1000000-0000-4000-8000-00000000000c' and mode='preview'),'reviewer access is logged without repeated entries');
set local role authenticated;
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-00000000000c',true);
select ev_rejects(format($$select review_evidence(%L,'reviewed','short')$$,:'pdf_id'),'Decision, method and rationale required','an evidence review needs a meaningful note');
select review_evidence(:'pdf_id','insufficient','The letter is unsigned; please provide a signed copy.');
select ev_assert((select review_status='insufficient' from evidence where id=:'pdf_id'),'evidence review outcome is recorded');
select ev_assert((select status='Pending verification' from journey_records where id='e3000000-0000-4000-8000-000000000001'),'evidence feedback does not change the verification decision');
select decide_verification(:'request_id','more_information','Please add a signed completion letter.','Document review');

select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-00000000000a',true);
select ev_assert((select count(*)=1 from evidence_reviews where evidence_id=:'pdf_id'),'owner reads the reviewer''s evidence feedback');
select ev_assert((select count(*)>=1 from notifications where user_id=auth.uid() and title='Evidence feedback'),'owner is notified about evidence feedback');
-- Supplementary evidence while the request is open does not rewrite the request's snapshot.
select (begin_evidence_upload('e3000000-0000-4000-8000-000000000001','signed.pdf','application/pdf',2000,repeat('7',64),'Signed letter'))->>'id' as signed_id \gset
insert into storage.objects(bucket_id,name,metadata) select 'evidence',storage_path,'{"size":2000,"mimetype":"application/pdf"}' from evidence where id=:'signed_id';
select finish_evidence_upload(:'signed_id',true);
reset role;
set local role service_role;
select record_evidence_scan(:'signed_id','clean');
reset role;
set local role authenticated;
select ev_assert((select cardinality(evidence_ids)=2 from verification_requests where id=:'request_id'),'adding evidence never rewrites an earlier request snapshot');
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-00000000000c',true);
select decide_verification(:'request_id','approved','Signed letter matches the organisation''s records.','Document review and registry check');
select ev_assert((select evidence_ids @> array[:'signed_id']::uuid[] and cardinality(evidence_ids)=3 from verification_decisions where request_id=:'request_id' and decision='approved'),'the decision records the evidence it covered');
select ev_assert((select status='Verified' and not reassessment_required from journey_records where id='e3000000-0000-4000-8000-000000000001'),'approval verifies the claim');

-- Changing evidence after a decision flags reassessment and keeps history.
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-00000000000a',true);
select withdraw_evidence(:'pdf_id','Replaced by the signed letter');
select ev_assert((select reassessment_required and status='Verified' from journey_records where id='e3000000-0000-4000-8000-000000000001'),'withdrawing reviewed evidence flags the decision for reassessment');
select ev_assert((select count(*)=1 from notifications where user_id=auth.uid() and title='Evidence changed after review'),'owner is told the decision no longer covers the evidence');
select ev_assert((select withdrawn_at is not null and purged_at is null from evidence where id=:'pdf_id'),'withdrawn evidence a reviewer saw is retained');
reset role;
select ev_assert((select count(*)=0 from background_jobs where deduplication_key='purge:'||:'pdf_id'),'retained evidence is not queued for deletion');
select ev_assert((select count(*)=1 from background_jobs where deduplication_key='purge:'||:'fake_id'),'evidence no reviewer saw is queued for deletion');
set local role authenticated;
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-00000000000c',true);
select ev_assert((select count(*)=1 from evidence where id=:'pdf_id'),'the verifier keeps access to evidence they reviewed');
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-00000000000b',true);
select ev_assert((select count(*)=0 from evidence where id=:'pdf_id'),'withdrawn evidence stays hidden from others');
reset role;
select ev_rejects(format($$update evidence set sha256=%L where id=%L$$,repeat('f',64),:'pdf_id'),'Evidence identity is immutable','a file''s recorded hash can never change');
select ev_rejects(format($$update evidence set withdrawn_at=null where id=%L$$,:'pdf_id'),'Evidence identity is immutable','withdrawal cannot be undone silently');

-- Sharing grants file access only for shared records.
set local role authenticated;
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-00000000000a',true);
insert into sharing_permissions(user_id,recipient_id,record_ids,expires_at) values(auth.uid(),'e1000000-0000-4000-8000-00000000000b',array['e3000000-0000-4000-8000-000000000001']::uuid[],now()+interval '1 day');
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-00000000000b',true);
select ev_assert((select count(*)=2 from evidence),'a share recipient sees the shared claim''s current evidence');
select ev_assert((select count(*)=1 from storage.objects),'a share recipient can open the shared clean file');
reset role;

-- Limits and quota are configurable.
update evidence_settings set max_items_per_record=2;
set local role authenticated;
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-00000000000a',true);
select ev_rejects($$select begin_evidence_upload('e3000000-0000-4000-8000-000000000001','four.pdf','application/pdf',10,repeat('8',64))$$,'Evidence limit reached for this record','the per-claim attachment limit is enforced');
reset role;
update evidence_settings set max_items_per_record=20, user_quota_bytes=4000;
set local role authenticated;
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-00000000000a',true);
select ev_rejects($$select begin_evidence_upload('e3000000-0000-4000-8000-000000000001','big.pdf','application/pdf',2000,repeat('9',64))$$,'Evidence storage quota reached','the per-user storage quota is enforced');
reset role;
update evidence_settings set user_quota_bytes=262144000;

-- Reconciliation: lost finalisation, never-finished uploads, missing objects, failed scans.
insert into journey_records(id,user_id,title,category,description,contribution,start_date) values('e3000000-0000-4000-8000-000000000002','e1000000-0000-4000-8000-00000000000a','TEST Hackathon','Hackathon','A weekend hackathon project.','Built the prototype.','2026-02-01');
insert into evidence(id,record_id,user_id,kind,label,storage_path,mime_type,size_bytes,sha256,created_at) values
  ('e4000000-0000-4000-8000-000000000001','e3000000-0000-4000-8000-000000000002','e1000000-0000-4000-8000-00000000000a','file','arrived.jpg','e1000000-0000-4000-8000-00000000000a/r/e4000000-0000-4000-8000-000000000001','image/jpeg',300,repeat('a',64),now()-interval '1 hour'),
  ('e4000000-0000-4000-8000-000000000002','e3000000-0000-4000-8000-000000000002','e1000000-0000-4000-8000-00000000000a','file','never.mp4','e1000000-0000-4000-8000-00000000000a/r/e4000000-0000-4000-8000-000000000002','video/mp4',300,repeat('b',64),now()-interval '2 days');
insert into evidence(id,record_id,user_id,kind,label,storage_path,mime_type,size_bytes,sha256,upload_status,finalized_at) values
  ('e4000000-0000-4000-8000-000000000003','e3000000-0000-4000-8000-000000000002','e1000000-0000-4000-8000-00000000000a','file','lost.mp3','e1000000-0000-4000-8000-00000000000a/r/e4000000-0000-4000-8000-000000000003','audio/mpeg',300,repeat('c',64),'uploaded',now()-interval '1 hour');
insert into storage.objects(bucket_id,name,metadata) values('evidence','e1000000-0000-4000-8000-00000000000a/r/e4000000-0000-4000-8000-000000000001','{"size":300}');
-- The claim was already decided, so the recovered upload must flag it for reassessment.
insert into verification_requests(record_id,requester_id,organisation_id,assigned_to,record_revision,status,evidence_ids) values('e3000000-0000-4000-8000-000000000002','e1000000-0000-4000-8000-00000000000a','e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-00000000000c',1,'approved','{}');
set local role service_role;
select ev_assert((select sweep_evidence_uploads()=jsonb_build_object('finished',1,'expired',1,'missing',1)),'the sweep reconciles storage and database');
reset role;
select ev_assert((select upload_status='uploaded' from evidence where id='e4000000-0000-4000-8000-000000000001') and exists(select 1 from background_jobs where deduplication_key='scan:e4000000-0000-4000-8000-000000000001'),'an upload whose finalisation was lost is finished and scanned');
select ev_assert((select reassessment_required from journey_records where id='e3000000-0000-4000-8000-000000000002'),'a recovered upload on a decided claim flags it for reassessment');
select ev_assert((select upload_status='abandoned' and withdrawn_at is not null from evidence where id='e4000000-0000-4000-8000-000000000002'),'an upload that never arrived expires');
select ev_assert((select upload_status='failed' and scan_detail='storage_missing' from evidence where id='e4000000-0000-4000-8000-000000000003'),'a missing stored file is flagged, not treated as present');
set local role service_role;
select record_evidence_scan('e4000000-0000-4000-8000-000000000001','scan_failed','scanner_unavailable');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-00000000000a',true);
select ev_assert((select scan_status='scan_failed' from evidence where id='e4000000-0000-4000-8000-000000000001'),'a scanner failure is recorded as a failure, never as clean');
select ev_assert((select count(*)=0 from storage.objects where name like '%e4000000-0000-4000-8000-000000000001'),'a file whose scan failed cannot be opened');
select retry_evidence_scan('e4000000-0000-4000-8000-000000000001');
select ev_assert((select scan_status='unscanned' from evidence where id='e4000000-0000-4000-8000-000000000001'),'the owner can retry a failed scan');

-- Editing the claim's content starts a new revision and clears the reassessment flag.
update journey_records set description='A six-month software engineering internship at TEST.' where id='e3000000-0000-4000-8000-000000000001';
select ev_assert((select revision=2 and status='Evidence submitted' and not reassessment_required from journey_records where id='e3000000-0000-4000-8000-000000000001'),'a changed claim needs a new review');
reset role;
rollback;
