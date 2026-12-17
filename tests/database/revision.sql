\set ON_ERROR_STOP on
-- Revising reviewed content (migration 0013): the decision ends, but evidence still counts.
begin;
create function public.rev_assert(ok boolean, message text) returns void language plpgsql as $$ begin if ok is distinct from true then raise exception 'FAIL: %',message; end if; raise notice 'PASS: %',message; end $$;
insert into auth.users(id,email,raw_user_meta_data) values('f5000000-0000-4000-8000-000000000001','rev@test.example','{"full_name":"Rev Student"}');
insert into journey_records(id,user_id,title,category,description,contribution,start_date) values
 ('f6000000-0000-4000-8000-000000000001','f5000000-0000-4000-8000-000000000001','REV With evidence','Academic project','A project with a supporting link attached.','Wrote the firmware.','2026-01-01'),
 ('f6000000-0000-4000-8000-000000000002','f5000000-0000-4000-8000-000000000001','REV Without evidence','Academic project','A project with no evidence attached at all.','Wrote the report.','2026-01-01');
insert into evidence(record_id,user_id,kind,label,external_url) values('f6000000-0000-4000-8000-000000000001','f5000000-0000-4000-8000-000000000001','url','Repository','https://example.com/repo');
update journey_records set status='Verified' where id in ('f6000000-0000-4000-8000-000000000001','f6000000-0000-4000-8000-000000000002');
select set_config('request.jwt.claim.sub','f5000000-0000-4000-8000-000000000001',true);
update journey_records set description=description||' Revised.' where id='f6000000-0000-4000-8000-000000000001';
update journey_records set description=description||' Revised.' where id='f6000000-0000-4000-8000-000000000002';
select rev_assert((select status='Evidence submitted' and revision=2 from journey_records where id='f6000000-0000-4000-8000-000000000001'),'a revised verified record with usable evidence returns to Evidence submitted');
select rev_assert((select status='Self-reported' and revision=2 from journey_records where id='f6000000-0000-4000-8000-000000000002'),'a revised verified record without evidence returns to Self-reported');
update journey_records set visibility='public' where id='f6000000-0000-4000-8000-000000000001';
select rev_assert((select revision=2 from journey_records where id='f6000000-0000-4000-8000-000000000001'),'changing visibility alone starts no revision');
update journey_records set status='Verified' where id='f6000000-0000-4000-8000-000000000001';
update journey_records set organisation_name='Some Other Org' where id='f6000000-0000-4000-8000-000000000001';
select rev_assert((select revision=3 and status='Evidence submitted' from journey_records where id='f6000000-0000-4000-8000-000000000001'),'relabelling the organisation of a verified claim starts a new revision');
rollback;
