\set ON_ERROR_STOP on
-- Opportunities from other sites (migration 0020): storing and refreshing listings, sync claims, and who can read them.
begin;
create function public.ex_assert(ok boolean, message text) returns void language plpgsql as $$ begin if ok is distinct from true then raise exception 'FAIL: %',message; end if; raise notice 'PASS: %',message; end $$;
create function public.ex_rejects(statement text, message text) returns void language plpgsql as $$ begin begin execute statement; exception when others then raise notice 'PASS: %',message; return; end; raise exception 'FAIL: % (statement succeeded)',message; end $$;
grant execute on function public.ex_assert(boolean,text),public.ex_rejects(text,text) to authenticated,anon;

-- Claims: the first claim runs, a second within the interval does not.
select ex_assert(claim_external_sync('jooble',360),'the first sync is claimed');
select ex_assert(not claim_external_sync('jooble',360),'a second sync inside the interval is not claimed');
update external_sources set claimed_at=now()-interval '7 hours';
select ex_assert(claim_external_sync('jooble',360),'a sync is claimed again after the interval');
select ex_assert(not claim_external_sync('jooble',5),'the interval is never shorter than an hour');

-- Storing: valid listings are kept, duplicates merged, unsafe or incomplete ones dropped.
select ex_assert(store_external_opportunities('jooble',$$[
  {"external_id":"1","title":"Engineering Intern","company":"Acme","location":"Lagos","snippet":"Learn.","salary":"","type":"Internship","work_mode":"","url":"https://jooble.org/jdp/1","posted_at":"2026-12-20T10:00:00.000Z"},
  {"external_id":"1","title":"Engineering Intern (duplicate)","url":"https://jooble.org/jdp/1"},
  {"external_id":"2","title":"Graduate Trainee","url":"https://jooble.org/jdp/2","posted_at":"2099-01-01T00:00:00.000Z"},
  {"external_id":"3","title":"Bad link","url":"javascript:alert(1)"},
  {"external_id":"4","title":"Plain http","url":"http://jooble.org/jdp/4"},
  {"external_id":"5","title":"Unknown type","url":"https://jooble.org/jdp/5","type":"Gig"},
  {"external_id":"","title":"No id","url":"https://jooble.org/jdp/6"},
  {"external_id":"7","url":"https://jooble.org/jdp/7"}
]$$::jsonb,true)=2,'two valid, distinct listings are stored');
select ex_assert((select count(*) from external_opportunities)=2,'unsafe links, unknown types and incomplete listings are dropped');
select ex_assert((select listed_at from external_opportunities where external_id='1')='2026-12-20T10:00:00Z','the source date is used as the listing date');
select ex_assert((select listed_at<=now() from external_opportunities where external_id='2'),'a future source date is capped at now');
select ex_assert((select last_success_at is not null and item_count=2 and last_error is null from external_sources where source='jooble'),'a successful store records the refresh and the count');
select ex_rejects($$select store_external_opportunities('jooble','{"not":"an array"}'::jsonb,true)$$,'items must be an array');

-- Refreshing: an update keeps the row; listings unseen for three days go only when every search succeeded.
select ex_assert(store_external_opportunities('jooble','[{"external_id":"1","title":"Engineering Intern 2027","url":"https://jooble.org/jdp/1b"}]'::jsonb,false)=1,'a refreshed listing is updated');
select ex_assert((select title||' '||url from external_opportunities where external_id='1')='Engineering Intern 2027 https://jooble.org/jdp/1b','the refresh replaces the title and link');
select ex_assert((select listed_at from external_opportunities where external_id='1')='2026-12-20T10:00:00Z','a refresh without a date keeps the listing date');
update external_opportunities set last_seen_at=now()-interval '4 days' where external_id='2';
select store_external_opportunities('jooble','[]'::jsonb,false);
select ex_assert((select count(*) from external_opportunities where external_id='2')=1,'a partial refresh does not remove unseen listings');
select store_external_opportunities('jooble','[]'::jsonb,true);
select ex_assert((select count(*) from external_opportunities where external_id='2')=0,'a complete refresh removes listings unseen for three days');
update external_opportunities set listed_at=now()-interval '46 days' where external_id='1';
select store_external_opportunities('jooble','[]'::jsonb,false);
select ex_assert((select count(*) from external_opportunities)=0,'listings older than 45 days are always removed');

-- Failures: recorded, and retried after two hours rather than six.
select record_external_sync_failure('jooble','Jooble daily request limit reached (429)');
select ex_assert((select last_error from external_sources where source='jooble')='Jooble daily request limit reached (429)','a failure is recorded');
update external_sources set claimed_at=now()-interval '90 minutes';
select ex_assert(not claim_external_sync('jooble',360),'after a failure the retry waits two hours');
update external_sources set claimed_at=now()-interval '121 minutes';
select ex_assert(claim_external_sync('jooble',360),'after a failure the sync is retried after two hours');

-- Access.
select store_external_opportunities('jooble','[{"external_id":"9","title":"Visible listing","url":"https://jooble.org/jdp/9"}]'::jsonb,true);
set local role authenticated;
select set_config('request.jwt.claim.sub','a1900000-0000-4000-8000-000000000001',true);
select ex_assert((select count(*) from external_opportunities)=1,'signed-in people can read outside listings');
select ex_assert((select item_count from external_sources where source='jooble')=1,'signed-in people can see when listings were refreshed');
select ex_rejects($$select last_error from external_sources$$,'signed-in people cannot read provider errors');
select ex_rejects($$insert into external_opportunities(source,external_id,title,url) values('jooble','x','Fake','https://evil.example')$$,'signed-in people cannot add listings');
select ex_rejects($$update external_opportunities set url='https://evil.example'$$,'signed-in people cannot change listings');
select ex_rejects($$select store_external_opportunities('jooble','[]'::jsonb,true)$$,'signed-in people cannot store listings');
select ex_rejects($$select claim_external_sync('jooble',360)$$,'signed-in people cannot claim a sync');
reset role;
set local role anon;
select ex_rejects($$select count(*) from external_opportunities$$,'signed-out visitors cannot read outside listings');
reset role;
rollback;
