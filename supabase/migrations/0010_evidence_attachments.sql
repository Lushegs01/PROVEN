-- Evidence attachments: multiple files and links per claim, with descriptions, configurable formats and
-- limits, upload/scan lifecycle states, withdrawal with retained history, reviewer evidence feedback,
-- evidence-set snapshots on verification, and file access limited to people with a real reason to see it.
--
-- Concepts kept separate (never derived from one another):
--   claim (journey_records.status) · uploaded evidence (evidence rows) · file security (upload_status, scan_status)
--   · evidence review (evidence_reviews, evidence.review_status) · verification decision (verification_decisions)
--   · issued credential (credentials).

-- ---------------------------------------------------------------------------------------------
-- 1. Configuration. Operators change limits with SQL (see docs/deployment.md), not code.
-- ---------------------------------------------------------------------------------------------
create table public.evidence_formats(
  mime_type text primary key,
  media_kind text not null check(media_kind in ('image','video','audio','document')),
  max_bytes bigint not null check(max_bytes between 1 and 5368709120),
  enabled boolean not null default true
);
-- Defaults fit Supabase's default 50 MB per-file upload limit. Raising a limit also needs the bucket's
-- file_size_limit and the project's global upload limit raised.
insert into public.evidence_formats(mime_type,media_kind,max_bytes) values
  ('image/jpeg','image',15728640),('image/png','image',15728640),('image/webp','image',15728640),('image/heic','image',15728640),
  ('video/mp4','video',52428800),('video/webm','video',52428800),('video/quicktime','video',52428800),
  ('audio/mpeg','audio',26214400),('audio/wav','audio',52428800),('audio/mp4','audio',26214400),('audio/webm','audio',26214400),
  ('application/pdf','document',26214400);

create table public.evidence_settings(
  id boolean primary key default true check(id),
  max_items_per_record integer not null default 20 check(max_items_per_record between 1 and 200),
  user_quota_bytes bigint not null default 262144000 check(user_quota_bytes>0),
  verification_min_items integer not null default 1 check(verification_min_items between 0 and 50),
  stale_upload_hours integer not null default 24 check(stale_upload_hours between 1 and 720)
);
insert into public.evidence_settings default values;

-- Optional per-category override of how many available evidence items a verification request needs.
create table public.evidence_requirements(
  category text primary key,
  minimum_items integer not null check(minimum_items between 0 and 50),
  note text not null default ''
);

-- ---------------------------------------------------------------------------------------------
-- 2. Evidence lifecycle columns.
-- ---------------------------------------------------------------------------------------------
alter table public.evidence drop constraint if exists evidence_size_bytes_check;
alter table public.evidence add constraint evidence_size_bytes_check check(size_bytes between 0 and 5368709120);
alter table public.evidence drop constraint if exists evidence_upload_status_check;
alter table public.evidence add constraint evidence_upload_status_check check(upload_status in ('pending','uploaded','failed','abandoned'));
alter table public.evidence drop constraint if exists evidence_scan_status_check;
alter table public.evidence add constraint evidence_scan_status_check check(scan_status in ('unscanned','clean','quarantined','rejected','scan_failed'));
alter table public.evidence
  add column description text not null default '' check(length(description)<=1000),
  add column category text check(category is null or category in ('official_document','certificate','photograph','video_demonstration','project_artifact','published_work','third_party_confirmation','other')),
  add column original_filename text check(original_filename is null or length(original_filename) between 1 and 200),
  add column record_revision integer,
  add column scan_detail text check(scan_detail is null or scan_detail in ('content_mismatch','integrity_mismatch','infected','scanner_unavailable','storage_missing')),
  add column finalized_at timestamptz,
  add column scanned_at timestamptz,
  add column review_status text not null default 'not_reviewed' check(review_status in ('not_reviewed','reviewed','insufficient','inconsistent','clarification_requested')),
  add column withdrawn_at timestamptz,
  add column withdrawn_reason text check(withdrawn_reason is null or length(withdrawn_reason)<=500),
  add column purged_at timestamptz;
create index evidence_record_active on public.evidence(record_id,created_at) where withdrawn_at is null;
create index evidence_owner on public.evidence(user_id,created_at desc);
create index evidence_pending on public.evidence(created_at) where upload_status='pending';
-- Duplicate detection runs in begin_evidence_upload under the record's row lock (existing data may hold duplicates).
create index evidence_content on public.evidence(record_id,sha256) where sha256 is not null;

-- The identity of a piece of evidence never changes once created. Descriptions and categories may.
create function public.protect_evidence_identity() returns trigger language plpgsql set search_path=public as $$
begin
  if (new.id,new.record_id,new.user_id,new.kind,new.storage_path,new.mime_type,new.size_bytes,new.external_url,new.created_at,new.original_filename,new.record_revision)
     is distinct from (old.id,old.record_id,old.user_id,old.kind,old.storage_path,old.mime_type,old.size_bytes,old.external_url,old.created_at,old.original_filename,old.record_revision)
     or (old.sha256 is not null and new.sha256 is distinct from old.sha256) then
    raise exception 'Evidence identity is immutable';
  end if;
  if old.withdrawn_at is not null and new.withdrawn_at is null then raise exception 'Evidence identity is immutable'; end if;
  return new;
end $$;
create trigger evidence_identity before update on public.evidence for each row execute function public.protect_evidence_identity();
revoke all on function public.protect_evidence_identity() from public;

-- Quota counts every stored file, including withdrawn files retained for history, until purged.
create or replace function public.enforce_evidence_quota() returns trigger language plpgsql security definer set search_path=public as $$
declare used_bytes bigint; quota bigint;
begin
  if new.kind<>'file' then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text,7));
  select user_quota_bytes into quota from evidence_settings;
  select coalesce(sum(size_bytes),0) into used_bytes from evidence where user_id=new.user_id and kind='file' and purged_at is null and upload_status<>'abandoned';
  if used_bytes+coalesce(new.size_bytes,0)>quota then raise exception 'Evidence storage quota reached'; end if;
  return new;
end $$;

-- ---------------------------------------------------------------------------------------------
-- 3. Verification snapshots and reassessment.
-- ---------------------------------------------------------------------------------------------
alter table public.verification_requests add column evidence_ids uuid[] not null default '{}';
alter table public.verification_decisions add column evidence_ids uuid[] not null default '{}';
alter table public.journey_records add column reassessment_required boolean not null default false;

create table public.evidence_reviews(
  id uuid primary key default gen_random_uuid(),
  evidence_id uuid not null references public.evidence,
  request_id uuid not null references public.verification_requests,
  actor_id uuid not null references public.profiles,
  organisation_id uuid not null references public.organisations,
  outcome text not null check(outcome in ('reviewed','insufficient','inconsistent','clarification_requested')),
  note text not null check(length(trim(note)) between 10 and 2000),
  record_revision integer not null,
  created_at timestamptz not null default now()
);
create index evidence_reviews_evidence on public.evidence_reviews(evidence_id,created_at desc);
create index evidence_reviews_request on public.evidence_reviews(request_id);

create table public.evidence_access_log(
  id bigint generated always as identity primary key,
  evidence_id uuid not null references public.evidence,
  actor_id uuid not null,
  mode text not null check(mode in ('preview','download')),
  accessed_at timestamptz not null default now()
);
create index evidence_access_recent on public.evidence_access_log(evidence_id,actor_id,accessed_at desc);

create trigger audit_evidence_reviews after insert or update or delete on public.evidence_reviews for each row execute function public.audit_change();

-- ---------------------------------------------------------------------------------------------
-- 4. Who may see evidence. Public visibility of a record never exposes its files: a public Passport
--    shows only a summary (record_evidence_summary). Files are for the owner, people the owner shared
--    the record with, recruiters for applications the owner shared it with, and the assigned verifier.
-- ---------------------------------------------------------------------------------------------
create function public.can_view_evidence_files(rid uuid) returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from journey_records r where r.id=rid and (
    r.user_id=auth.uid()
    or exists(select 1 from sharing_permissions s where s.user_id=r.user_id and s.recipient_id=auth.uid() and r.id=any(s.record_ids) and s.revoked_at is null and s.expires_at>now())
    or exists(select 1 from verification_requests v where v.record_id=r.id and v.assigned_to=auth.uid() and v.status<>'cancelled' and is_member(v.organisation_id,array['verifier']))
    or exists(select 1 from applications a join opportunities o on o.id=a.opportunity_id where a.user_id=r.user_id and r.id=any(a.shared_record_ids) and a.stage<>'Withdrawn' and is_member(o.organisation_id,array['recruiter']))))
$$;

-- A verifier keeps seeing evidence that formed part of their request, even if later withdrawn.
create function public.reviewed_evidence(eid uuid) returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from evidence e join verification_requests v on v.record_id=e.record_id and e.id=any(v.evidence_ids)
    where e.id=eid and v.assigned_to=auth.uid() and is_member(v.organisation_id,array['verifier']))
$$;

-- Whether the caller may open the file bytes right now.
create function public.may_open_evidence(eid uuid) returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from evidence e where e.id=eid and e.kind='file' and e.upload_status='uploaded' and e.scan_status='clean' and e.purged_at is null
    and (e.user_id=auth.uid() or (e.withdrawn_at is null and can_view_evidence_files(e.record_id)) or reviewed_evidence(e.id)))
$$;
create function public.may_open_evidence_path(object_name text) returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from evidence e where e.storage_path=object_name and may_open_evidence(e.id))
$$;

drop policy if exists evidence_read on public.evidence;
drop policy if exists evidence_insert on public.evidence;
create policy evidence_owner_read on public.evidence for select using(user_id=auth.uid());
create policy evidence_viewer_read on public.evidence for select using(withdrawn_at is null and (kind='url' or (scan_status='clean' and upload_status='uploaded')) and can_view_evidence_files(record_id));
create policy evidence_reviewer_history on public.evidence for select using(reviewed_evidence(id));
-- All evidence writes go through the functions below, which enforce formats, limits and ownership.
revoke insert, update, delete on public.evidence from anon, authenticated;

drop policy if exists read_safe_evidence on storage.objects;
create policy read_safe_evidence on storage.objects for select to authenticated using(bucket_id='evidence' and public.may_open_evidence_path(name));
drop policy if exists upload_own_evidence on storage.objects;
create policy upload_own_evidence on storage.objects for insert to authenticated with check(bucket_id='evidence' and (storage.foldername(name))[1]=auth.uid()::text
  and exists(select 1 from public.evidence e where e.storage_path=name and e.user_id=auth.uid() and e.upload_status='pending' and e.withdrawn_at is null));

update storage.buckets set public=false, file_size_limit=52428800,
  allowed_mime_types=array['image/jpeg','image/png','image/webp','image/heic','video/mp4','video/webm','video/quicktime','audio/mpeg','audio/wav','audio/mp4','audio/webm','application/pdf']
  where id='evidence';

alter table public.evidence_formats enable row level security;
alter table public.evidence_settings enable row level security;
alter table public.evidence_requirements enable row level security;
alter table public.evidence_reviews enable row level security;
alter table public.evidence_access_log enable row level security;
create policy reference_read on public.evidence_formats for select using(true);
create policy reference_read on public.evidence_settings for select using(true);
create policy reference_read on public.evidence_requirements for select using(true);
create policy evidence_reviews_read on public.evidence_reviews for select using(
  exists(select 1 from evidence e where e.id=evidence_id and e.user_id=auth.uid())
  or exists(select 1 from verification_requests v where v.id=request_id and v.assigned_to=auth.uid() and is_member(v.organisation_id,array['verifier'])));
create policy evidence_access_read on public.evidence_access_log for select using(
  exists(select 1 from evidence e where e.id=evidence_id and e.user_id=auth.uid()) or platform_privileged());
revoke insert, update, delete on public.evidence_formats, public.evidence_settings, public.evidence_requirements, public.evidence_reviews, public.evidence_access_log from anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- 5. Helpers.
-- ---------------------------------------------------------------------------------------------
-- Evidence currently usable for review: links, and files that are uploaded and clean.
create function public.available_evidence_ids(rid uuid) returns uuid[] language sql stable security definer set search_path=public as $$
  select coalesce(array_agg(id order by created_at),'{}') from evidence where record_id=rid and withdrawn_at is null and (kind='url' or (upload_status='uploaded' and scan_status='clean'))
$$;

-- When the evidence set changes after a reviewer decided, the decision no longer covers what is attached.
create function public.evidence_set_changed(rid uuid) returns void language plpgsql security definer set search_path=public as $$
declare r journey_records;
begin
  select * into r from journey_records where id=rid for update;
  if r.id is null or r.reassessment_required then return; end if;
  if exists(select 1 from verification_requests v where v.record_id=rid and v.status in ('approved','rejected') and v.record_revision=r.revision) then
    update journey_records set reassessment_required=true where id=rid;
    perform notify(r.user_id,'Evidence changed after review',r.title||': the earlier decision does not cover the current evidence. Request a new review when you are ready.','/workspace/journey/'||rid);
  end if;
end $$;

create function public.evidence_filename(raw text) returns text language sql immutable set search_path=public as $$
  select coalesce(nullif(left(regexp_replace(regexp_replace(regexp_replace(coalesce(raw,''),'^.*[\\/]',''),'[^A-Za-z0-9._ ()+-]','_','g'),'^[. ]+',''),200),''),'evidence')
$$;

create function public.evidence_state(e public.evidence) returns jsonb language sql stable set search_path=public as $$
  select jsonb_build_object('id',e.id,'record_id',e.record_id,'kind',e.kind,'upload_status',e.upload_status,'scan_status',e.scan_status,'scan_detail',e.scan_detail,'withdrawn',e.withdrawn_at is not null,'storage_path',e.storage_path)
$$;

-- ---------------------------------------------------------------------------------------------
-- 6. Owner operations.
-- ---------------------------------------------------------------------------------------------
create function public.begin_evidence_upload(rid uuid, file_name text, declared_mime text, byte_size bigint, content_hash text, about text default '', evidence_category text default null)
returns jsonb language plpgsql security definer set search_path=public as $$
declare r journey_records; f evidence_formats; s evidence_settings; existing evidence; eid uuid; clean_name text;
begin
  perform throttle('evidence_upload',60);
  select * into r from journey_records where id=rid and user_id=auth.uid() for update;
  if r.id is null or r.archived_at is not null then raise exception 'Record unavailable'; end if;
  select * into f from evidence_formats where mime_type=declared_mime and enabled;
  if f.mime_type is null then raise exception 'Evidence file type not accepted'; end if;
  if byte_size is null or byte_size<1 or byte_size>f.max_bytes then raise exception 'Evidence file too large'; end if;
  if content_hash is null or content_hash !~ '^[a-f0-9]{64}$' then raise exception 'Invalid evidence'; end if;
  if length(coalesce(about,''))>1000 then raise exception 'Invalid evidence'; end if;
  -- Retrying the same file resumes its unfinished upload instead of creating a duplicate.
  select * into existing from evidence where record_id=rid and sha256=content_hash and withdrawn_at is null and scan_status not in ('quarantined','rejected') limit 1;
  if existing.id is not null then
    if existing.upload_status='pending' and existing.size_bytes=byte_size and existing.mime_type=declared_mime then
      return jsonb_build_object('id',existing.id,'storage_path',existing.storage_path,'resumed',true);
    end if;
    raise exception 'Duplicate evidence';
  end if;
  select * into s from evidence_settings;
  if (select count(*) from evidence where record_id=rid and withdrawn_at is null)>=s.max_items_per_record then raise exception 'Evidence limit reached for this record'; end if;
  eid=gen_random_uuid(); clean_name=evidence_filename(file_name);
  insert into evidence(id,record_id,user_id,kind,label,original_filename,storage_path,mime_type,size_bytes,sha256,description,category,record_revision)
    values(eid,rid,auth.uid(),'file',clean_name,clean_name,auth.uid()||'/'||rid||'/'||eid,declared_mime,byte_size,content_hash,coalesce(trim(about),''),evidence_category,r.revision);
  return jsonb_build_object('id',eid,'storage_path',auth.uid()||'/'||rid||'/'||eid,'resumed',false);
end $$;

-- content_matches: the server's check of the file's leading bytes (null when that check could not run).
-- The worker independently re-checks the full file, its size and hash before the malware scan either way.
create function public.finish_evidence_upload(eid uuid, content_matches boolean default null) returns jsonb language plpgsql security definer set search_path=public as $$
declare e evidence; obj_size bigint; obj_type text;
begin
  perform throttle('evidence_upload',60);
  select * into e from evidence where id=eid and user_id=auth.uid() for update;
  if e.id is null or e.kind<>'file' or e.withdrawn_at is not null then raise exception 'Evidence unavailable'; end if;
  if e.upload_status='uploaded' then return evidence_state(e); end if;
  if e.upload_status='abandoned' then raise exception 'Upload expired'; end if;
  select (metadata->>'size')::bigint, metadata->>'mimetype' into obj_size, obj_type from storage.objects where bucket_id='evidence' and name=e.storage_path;
  if obj_size is null or obj_size<>e.size_bytes or (obj_type is not null and obj_type<>e.mime_type) then raise exception 'Upload not confirmed'; end if;
  if content_matches is false then
    update evidence set upload_status='uploaded',finalized_at=now(),scan_status='rejected',scan_detail='content_mismatch',scanned_at=now() where id=eid returning * into e;
    insert into background_jobs(kind,deduplication_key,payload) values('purge_evidence','purge:'||eid,jsonb_build_object('evidence_id',eid)) on conflict do nothing;
    return evidence_state(e);
  end if;
  update evidence set upload_status='uploaded',finalized_at=now() where id=eid returning * into e;
  insert into background_jobs(kind,deduplication_key,payload) values('scan','scan:'||eid,jsonb_build_object('evidence_id',eid)) on conflict do nothing;
  update journey_records set status='Evidence submitted' where id=e.record_id and status='Self-reported';
  perform evidence_set_changed(e.record_id);
  return evidence_state(e);
end $$;

create function public.add_evidence_link(rid uuid, link_label text, link_url text, about text default '', evidence_category text default null) returns uuid language plpgsql security definer set search_path=public as $$
declare r journey_records; s evidence_settings; eid uuid;
begin
  perform throttle('evidence_upload',60);
  select * into r from journey_records where id=rid and user_id=auth.uid() for update;
  if r.id is null or r.archived_at is not null then raise exception 'Record unavailable'; end if;
  -- HTTPS only, and no user:password@ part, which could disguise the real destination.
  if link_url !~ '^https://' or split_part(substr(link_url,9),'/',1) ~ '@' or length(link_url)>2000 or length(trim(coalesce(link_label,''))) not between 3 and 180 or length(coalesce(about,''))>1000 then raise exception 'Invalid evidence'; end if;
  if exists(select 1 from evidence where record_id=rid and kind='url' and external_url=link_url and withdrawn_at is null) then raise exception 'Duplicate evidence'; end if;
  select * into s from evidence_settings;
  if (select count(*) from evidence where record_id=rid and withdrawn_at is null)>=s.max_items_per_record then raise exception 'Evidence limit reached for this record'; end if;
  insert into evidence(record_id,user_id,kind,label,external_url,description,category,record_revision,upload_status,finalized_at)
    values(rid,auth.uid(),'url',trim(link_label),link_url,coalesce(trim(about),''),evidence_category,r.revision,'uploaded',now()) returning id into eid;
  update journey_records set status='Evidence submitted' where id=rid and status='Self-reported';
  perform evidence_set_changed(rid);
  return eid;
end $$;

create function public.update_evidence_details(eid uuid, about text, evidence_category text default null) returns void language plpgsql security definer set search_path=public as $$
begin
  perform throttle('evidence_upload',60);
  if length(coalesce(about,''))>1000 then raise exception 'Invalid evidence'; end if;
  update evidence set description=coalesce(trim(about),''),category=evidence_category where id=eid and user_id=auth.uid() and withdrawn_at is null;
  if not found then raise exception 'Evidence unavailable'; end if;
end $$;

-- Withdrawal keeps the row and its history. A file that never formed part of a verification request is
-- deleted from storage; one a reviewer saw is retained for the decision record.
create function public.withdraw_evidence(eid uuid, reason text default '') returns void language plpgsql security definer set search_path=public as $$
declare e evidence; was_available boolean;
begin
  perform throttle('evidence_upload',60);
  select * into e from evidence where id=eid and user_id=auth.uid() for update;
  if e.id is null then raise exception 'Evidence unavailable'; end if;
  if e.withdrawn_at is not null then return; end if;
  was_available = e.kind='url' or (e.upload_status='uploaded' and e.scan_status='clean');
  update evidence set withdrawn_at=now(),withdrawn_reason=nullif(left(trim(coalesce(reason,'')),500),''),upload_status=case when upload_status='pending' then 'abandoned' else upload_status end where id=eid;
  if e.kind='file' and not exists(select 1 from verification_requests v where e.id=any(v.evidence_ids)) then
    insert into background_jobs(kind,deduplication_key,payload) values('purge_evidence','purge:'||eid,jsonb_build_object('evidence_id',eid)) on conflict do nothing;
  end if;
  if was_available then perform evidence_set_changed(e.record_id); end if;
end $$;

create function public.retry_evidence_scan(eid uuid) returns void language plpgsql security definer set search_path=public as $$
begin
  perform throttle('evidence_upload',60);
  update evidence set scan_status='unscanned',scan_detail=null where id=eid and user_id=auth.uid() and withdrawn_at is null and upload_status='uploaded' and scan_status='scan_failed';
  if not found then raise exception 'Evidence unavailable'; end if;
  insert into background_jobs(kind,deduplication_key,payload) values('scan','scan:'||eid||':'||floor(extract(epoch from clock_timestamp()))::text,jsonb_build_object('evidence_id',eid));
end $$;

-- Checks access, records non-owner access (at most once per 10 minutes per person, file and mode), and
-- returns what the server needs to issue a short-lived signed URL. Storage policies check access again.
create function public.authorize_evidence_access(eid uuid, access_mode text) returns jsonb language plpgsql security definer set search_path=public as $$
declare e evidence;
begin
  if access_mode not in ('preview','download') then raise exception 'Invalid evidence'; end if;
  if not may_open_evidence(eid) then raise exception 'Evidence unavailable'; end if;
  select * into e from evidence where id=eid;
  if e.user_id<>auth.uid() and not exists(select 1 from evidence_access_log where evidence_id=eid and actor_id=auth.uid() and mode=access_mode and accessed_at>now()-interval '10 minutes') then
    insert into evidence_access_log(evidence_id,actor_id,mode) values(eid,auth.uid(),access_mode);
  end if;
  return jsonb_build_object('storage_path',e.storage_path,'mime_type',e.mime_type,'filename',coalesce(e.original_filename,e.label));
end $$;

-- What a public Passport or other reader of a record may know: counts only, never files or file names.
create function public.evidence_summaries(rids uuid[]) returns table(record_id uuid, files integer, links integer, reviewed integer) language sql stable security definer set search_path=public as $$
  select e.record_id,
    (count(*) filter(where e.kind='file' and e.upload_status='uploaded' and e.scan_status='clean'))::int,
    (count(*) filter(where e.kind='url'))::int,
    (count(*) filter(where e.review_status='reviewed'))::int
  from evidence e where e.record_id=any(rids[1:100]) and e.withdrawn_at is null and can_read_record(e.record_id) group by e.record_id
$$;

-- Replaces 0002: a share link also says how much evidence each shared record has (never the files).
create or replace function public.read_share(token text) returns jsonb language plpgsql security definer set search_path=public as $$
declare s share_links; result jsonb;
begin
  select * into s from share_links where token_hash=encode(digest(token,'sha256'),'hex') and revoked_at is null and expires_at>now();
  if s.id is null then raise exception 'Share unavailable or expired'; end if;
  select jsonb_build_object('profile',(select jsonb_build_object('full_name',full_name,'headline',headline,'bio',bio) from profiles where id=s.user_id),
    'records',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'title',r.title,'description',r.description,'contribution',r.contribution,'category',r.category,'start_date',r.start_date,'end_date',r.end_date,'status',r.status,
      'evidence_files',(select count(*) from evidence e where e.record_id=r.id and e.withdrawn_at is null and e.kind='file' and e.upload_status='uploaded' and e.scan_status='clean'),
      'evidence_links',(select count(*) from evidence e where e.record_id=r.id and e.withdrawn_at is null and e.kind='url')))
      from journey_records r where r.user_id=s.user_id and r.id=any(s.record_ids) and r.archived_at is null),'[]'::jsonb)) into result;
  return result;
end $$;

-- ---------------------------------------------------------------------------------------------
-- 7. Reviewer operations.
-- ---------------------------------------------------------------------------------------------
create function public.review_evidence(eid uuid, review_outcome text, review_note text) returns void language plpgsql security definer set search_path=public as $$
declare e evidence; v verification_requests; r journey_records;
begin
  perform throttle('decision');
  if review_outcome not in ('reviewed','insufficient','inconsistent','clarification_requested') or length(trim(coalesce(review_note,''))) not between 10 and 2000 then raise exception 'Decision, method and rationale required'; end if;
  select * into e from evidence where id=eid;
  if e.id is null then raise exception 'Review not authorised'; end if;
  select * into v from verification_requests where record_id=e.record_id and status in ('pending','more_information') and assigned_to=auth.uid() for update;
  if v.id is null or not is_member(v.organisation_id,array['verifier']) or v.requester_id=auth.uid() then raise exception 'Review not authorised'; end if;
  if e.withdrawn_at is not null or not (e.kind='url' or (e.upload_status='uploaded' and e.scan_status='clean')) then raise exception 'Evidence unavailable'; end if;
  select * into r from journey_records where id=e.record_id;
  insert into evidence_reviews(evidence_id,request_id,actor_id,organisation_id,outcome,note,record_revision) values(eid,v.id,auth.uid(),v.organisation_id,review_outcome,trim(review_note),r.revision);
  update evidence set review_status=review_outcome where id=eid;
  if review_outcome<>'reviewed' then
    perform notify(e.user_id,'Evidence feedback',e.label||': '||case review_outcome when 'insufficient' then 'the reviewer needs stronger evidence' when 'inconsistent' then 'the reviewer found it inconsistent with the claim' else 'the reviewer asked for clarification' end||'. Open the record to read the note.','/workspace/journey/'||e.record_id);
  end if;
end $$;

-- Replaces 0002: snapshots the evidence set, blocks requests while attachments are unfinished or failed,
-- and applies the configurable evidence minimum.
create or replace function public.request_verification(rid uuid, org uuid, verifier uuid) returns uuid language plpgsql security definer set search_path=public as $$
declare r journey_records; vid uuid; needed integer; ids uuid[];
begin
  perform throttle('verification',10);
  select * into r from journey_records where id=rid and user_id=auth.uid() and archived_at is null for update;
  if not found then raise exception 'Record unavailable'; end if;
  if exists(select 1 from evidence where record_id=rid and kind='file' and withdrawn_at is null and not (upload_status='uploaded' and scan_status='clean')) then raise exception 'Attachments not ready'; end if;
  ids=available_evidence_ids(rid);
  select coalesce((select minimum_items from evidence_requirements where category=r.category),(select verification_min_items from evidence_settings)) into needed;
  if cardinality(ids)<needed then raise exception 'Supporting evidence required'; end if;
  if not exists(select 1 from memberships m join organisations o on o.id=m.organisation_id where m.user_id=verifier and m.organisation_id=org and m.role='verifier' and m.active and o.status='verified' and m.user_id<>auth.uid()) then raise exception 'Eligible independent verifier required'; end if;
  insert into verification_requests(record_id,requester_id,organisation_id,assigned_to,record_revision,evidence_ids) values(rid,auth.uid(),org,verifier,r.revision,ids) returning id into vid;
  update journey_records set status='Pending verification' where id=rid;
  perform notify(verifier,'Verification requested',r.title,'/workspace/console/review/'||vid);
  perform notify(auth.uid(),'Submitted for verification',r.title||' was sent for independent review with '||cardinality(ids)||' evidence item(s).','/workspace/verification');
  return vid;
end $$;

-- Replaces 0002: records which evidence the decision covered and clears the reassessment flag.
create or replace function public.decide_verification(request uuid, verdict text, reason text, review_method text) returns void language plpgsql security definer set search_path=public as $$
declare v verification_requests; r journey_records; ids uuid[];
begin
  perform throttle('decision');
  if verdict not in ('approved','rejected','more_information') or length(trim(reason))<10 or length(trim(review_method))<3 then raise exception 'Decision, method and rationale required'; end if;
  select * into v from verification_requests where id=request for update;
  if v.id is null or v.assigned_to<>auth.uid() or not is_member(v.organisation_id,array['verifier']) or v.status not in ('pending','more_information') or v.requester_id=auth.uid() then raise exception 'Review not authorised'; end if;
  select * into r from journey_records where id=v.record_id for update;
  if r.revision<>v.record_revision then raise exception 'Record changed; new review required'; end if;
  ids=available_evidence_ids(r.id);
  insert into verification_decisions(request_id,actor_id,organisation_id,decision,method,rationale,record_revision,evidence_ids) values(v.id,auth.uid(),v.organisation_id,verdict,review_method,reason,r.revision,ids);
  update verification_requests set status=verdict where id=v.id;
  update journey_records set status=case verdict when 'approved' then 'Verified'::claim_status when 'rejected' then 'Rejected'::claim_status else 'Pending verification'::claim_status end,
    reassessment_required=case when verdict in ('approved','rejected') then false else reassessment_required end where id=r.id;
  perform notify(v.requester_id,'Verification update',r.title||': '||case verdict when 'approved' then 'approved' when 'rejected' then 'not approved. Read the reviewer''s reasons' else 'the reviewer needs more information or additional evidence' end,'/workspace/journey/'||r.id);
end $$;

-- A content change to the record starts a new revision (0001); the reassessment flag no longer applies.
create or replace function public.revise_record() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if (new.title,new.description,new.contribution,new.start_date,new.end_date,new.category,new.organisation_id) is distinct from (old.title,old.description,old.contribution,old.start_date,old.end_date,old.category,old.organisation_id) then
    insert into record_revisions(record_id,revision,snapshot,actor_id) values(old.id,old.revision,to_jsonb(old),auth.uid());
    new.revision=old.revision+1; new.status='Self-reported'; new.reassessment_required=false;
    update verification_requests set status='cancelled' where record_id=old.id and status in ('pending','more_information');
  end if;
  new.updated_at=now(); return new;
end $$;

-- ---------------------------------------------------------------------------------------------
-- 8. Worker operations (service role only).
-- ---------------------------------------------------------------------------------------------
create function public.record_evidence_scan(eid uuid, verdict text, detail text default null) returns void language plpgsql security definer set search_path=public as $$
declare e evidence; r journey_records; ready integer;
begin
  if verdict not in ('clean','quarantined','rejected','scan_failed') then raise exception 'Invalid evidence'; end if;
  select * into e from evidence where id=eid for update;
  if e.id is null or e.kind<>'file' or e.upload_status<>'uploaded' then raise exception 'Evidence unavailable'; end if;
  if e.scan_status in ('clean','quarantined','rejected') then return; end if;
  update evidence set scan_status=verdict,scan_detail=detail,scanned_at=now() where id=eid;
  select * into r from journey_records where id=e.record_id;
  if verdict='clean' then
    if e.withdrawn_at is null and not exists(select 1 from evidence where record_id=e.record_id and kind='file' and withdrawn_at is null and upload_status in ('pending','uploaded') and scan_status='unscanned') then
      select count(*) into ready from evidence where record_id=e.record_id and withdrawn_at is null and kind='file' and scan_status='clean' and scanned_at>now()-interval '1 hour';
      perform notify(e.user_id,'Evidence ready',r.title||': '||ready||' attachment(s) passed security checks and can be submitted for review.','/workspace/journey/'||e.record_id);
    end if;
  elsif e.withdrawn_at is null then
    perform notify(e.user_id,case verdict when 'scan_failed' then 'Security check could not finish' else 'Evidence not accepted' end,
      e.label||': '||case verdict when 'quarantined' then 'the security scan flagged this file. It has been quarantined and cannot be shared.' when 'rejected' then 'the file''s contents did not match its type or the uploaded file. Remove it and upload the original again.' else 'the security check is temporarily unavailable. Retry the check from the record.' end,
      '/workspace/journey/'||e.record_id);
  end if;
  if verdict in ('quarantined','rejected') then
    insert into background_jobs(kind,deduplication_key,payload) values('purge_evidence','purge:'||eid,jsonb_build_object('evidence_id',eid)) on conflict do nothing;
  end if;
end $$;

create function public.mark_evidence_purged(eid uuid) returns void language plpgsql security definer set search_path=public as $$
begin update evidence set purged_at=coalesce(purged_at,now()) where id=eid; end $$;

-- Reconciles storage and database: finishes uploads whose bytes arrived but whose finalisation request was
-- lost, expires uploads that never arrived, and flags uploaded files whose storage object has disappeared.
create function public.sweep_evidence_uploads() returns jsonb language plpgsql security definer set search_path=public as $$
declare s evidence_settings; finished integer:=0; expired integer:=0; missing integer:=0; e evidence;
begin
  select * into s from evidence_settings;
  for e in select ev.* from evidence ev join storage.objects o on o.bucket_id='evidence' and o.name=ev.storage_path and (o.metadata->>'size')::bigint=ev.size_bytes
           where ev.upload_status='pending' and ev.withdrawn_at is null and ev.created_at<now()-interval '15 minutes' for update of ev skip locked loop
    update evidence set upload_status='uploaded',finalized_at=now() where id=e.id;
    insert into background_jobs(kind,deduplication_key,payload) values('scan','scan:'||e.id,jsonb_build_object('evidence_id',e.id)) on conflict do nothing;
    update journey_records set status='Evidence submitted' where id=e.record_id and status='Self-reported';
    -- Same as a normal finalisation: new evidence on a decided claim needs reassessment.
    perform evidence_set_changed(e.record_id);
    finished=finished+1;
  end loop;
  for e in select * from evidence where upload_status='pending' and created_at<now()-make_interval(hours=>s.stale_upload_hours) for update skip locked loop
    update evidence set upload_status='abandoned',withdrawn_at=coalesce(withdrawn_at,now()),withdrawn_reason=coalesce(withdrawn_reason,'Upload not completed') where id=e.id;
    insert into background_jobs(kind,deduplication_key,payload) values('purge_evidence','purge:'||e.id,jsonb_build_object('evidence_id',e.id)) on conflict do nothing;
    expired=expired+1;
  end loop;
  for e in select ev.* from evidence ev where ev.kind='file' and ev.upload_status='uploaded' and ev.purged_at is null and ev.finalized_at<now()-interval '15 minutes'
           and not exists(select 1 from storage.objects o where o.bucket_id='evidence' and o.name=ev.storage_path) for update skip locked loop
    update evidence set upload_status='failed',scan_detail='storage_missing' where id=e.id;
    if e.withdrawn_at is null then perform notify(e.user_id,'Evidence needs to be uploaded again',e.label||': the stored file could not be found. Remove it and upload it again.','/workspace/journey/'||e.record_id); end if;
    missing=missing+1;
  end loop;
  return jsonb_build_object('finished',finished,'expired',expired,'missing',missing);
end $$;

-- ---------------------------------------------------------------------------------------------
-- 9. Grants. The 0004 complete_evidence function is replaced by finish_evidence_upload.
-- ---------------------------------------------------------------------------------------------
drop function if exists public.complete_evidence(uuid,text);
revoke all on function public.can_view_evidence_files(uuid),public.reviewed_evidence(uuid),public.may_open_evidence(uuid),public.may_open_evidence_path(text),
  public.available_evidence_ids(uuid),public.evidence_set_changed(uuid),public.evidence_filename(text),public.evidence_state(public.evidence),
  public.begin_evidence_upload(uuid,text,text,bigint,text,text,text),public.finish_evidence_upload(uuid,boolean),public.add_evidence_link(uuid,text,text,text,text),
  public.update_evidence_details(uuid,text,text),public.withdraw_evidence(uuid,text),public.retry_evidence_scan(uuid),public.authorize_evidence_access(uuid,text),
  public.evidence_summaries(uuid[]),public.review_evidence(uuid,text,text),public.record_evidence_scan(uuid,text,text),public.mark_evidence_purged(uuid),
  public.sweep_evidence_uploads() from public,anon,authenticated;
-- Used inside row-level security policies, so callers need EXECUTE.
grant execute on function public.can_view_evidence_files(uuid),public.reviewed_evidence(uuid),public.may_open_evidence(uuid),public.may_open_evidence_path(text) to anon,authenticated;
grant execute on function public.begin_evidence_upload(uuid,text,text,bigint,text,text,text),public.finish_evidence_upload(uuid,boolean),public.add_evidence_link(uuid,text,text,text,text),
  public.update_evidence_details(uuid,text,text),public.withdraw_evidence(uuid,text),public.retry_evidence_scan(uuid),public.authorize_evidence_access(uuid,text),
  public.review_evidence(uuid,text,text) to authenticated;
grant execute on function public.evidence_summaries(uuid[]) to anon,authenticated;
grant execute on function public.record_evidence_scan(uuid,text,text),public.mark_evidence_purged(uuid),public.sweep_evidence_uploads() to service_role;
