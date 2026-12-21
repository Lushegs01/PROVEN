-- Opportunities, completed.
--
-- 1. A suspended or rejected organisation's listings disappear and stop accepting applications. They come
--    back if the organisation is verified again; nothing is deleted. Applicants keep seeing what they applied to.
-- 2. Postings carry responsibilities, application instructions, discipline, academic level and required
--    documents. Recruiters can save a draft, edit a posting, and publish only with a future deadline.
--    Required documents are fixed once someone has applied, so every applicant answered the same request.
-- 3. Applying needs a declaration that the applicant meets the published eligibility (no automated eligibility
--    decision is made), and one of the applicant's own checked evidence items for each required document. The
--    claim holding each document is shared with the recruitment team along with the records the applicant chose.
-- 4. Saved opportunities with a single deadline reminder 48 hours before closing (sent by the worker), and
--    opportunity alerts that notify when a matching opportunity is first published.

-- ---------------------------------------------------------------------------------------------
-- Posting fields and integrity
-- ---------------------------------------------------------------------------------------------
create function public.valid_document_names(names text[]) returns boolean language sql immutable set search_path=public as $$
  select cardinality(names)<=10
    and not exists(select 1 from unnest(names) n where n is null or char_length(trim(n)) not between 2 and 120 or n<>trim(n))
    and cardinality(names)=(select count(distinct lower(n)) from unnest(names) n)
$$;

alter table public.opportunities
  add column updated_at timestamptz not null default now(),
  add column published_at timestamptz;
update public.opportunities set published_at=created_at where status<>'draft';
update public.opportunities set academic_level='' where academic_level not in ('','Secondary school','OND / NCE','Undergraduate','HND','Graduate','Postgraduate');
alter table public.opportunities
  add constraint opportunity_title_length check(char_length(title) between 3 and 180),
  add constraint opportunity_text_lengths check(char_length(description)<=10000 and char_length(responsibilities)<=10000 and char_length(eligibility)<=5000 and char_length(instructions)<=5000 and char_length(discipline)<=120 and char_length(location)<=120 and char_length(compensation)<=200),
  add constraint opportunity_type check(type in ('SIWES','Industrial training','Internship','Apprenticeship','Graduate trainee','Entry-level employment','Fellowship','Research opportunity')),
  add constraint opportunity_academic_level check(academic_level in ('','Secondary school','OND / NCE','Undergraduate','HND','Graduate','Postgraduate')),
  add constraint opportunity_documents check(public.valid_document_names(documents));
create index opportunity_listing on public.opportunities(deadline,id) where status='published';

create function public.opportunity_integrity() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if tg_op='UPDATE' then
    if new.organisation_id<>old.organisation_id then raise exception 'An opportunity cannot move to another organisation'; end if;
    new.created_at:=old.created_at;
    new.published_at:=old.published_at;
    if new.documents is distinct from old.documents and exists(select 1 from applications where opportunity_id=old.id) then
      raise exception 'Required documents are fixed once people have applied';
    end if;
  else
    new.published_at:=null;
  end if;
  if new.status='published' and new.deadline<=now() and (tg_op='INSERT' or old.status<>'published' or new.deadline<>old.deadline) then
    raise exception 'Deadline must be in the future';
  end if;
  if new.status='published' and new.published_at is null then new.published_at:=now(); end if;
  new.updated_at:=now();
  return new;
end $$;
revoke all on function public.opportunity_integrity() from public,anon,authenticated;
create trigger opportunity_integrity before insert or update on public.opportunities for each row execute function public.opportunity_integrity();

-- ---------------------------------------------------------------------------------------------
-- Who sees a listing
-- ---------------------------------------------------------------------------------------------
create function public.organisation_open(org uuid) returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from organisations where id=org and status='verified')
$$;
-- Security definer so the opportunities policy does not recurse through the applications policy.
create function public.has_applied(oid uuid) returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from applications where opportunity_id=oid and user_id=auth.uid())
$$;
-- The posting's organisation name, for people who can see the posting (verified organisations are public anyway;
-- an applicant still sees who they applied to if the organisation is later suspended).
create function public.opportunity_organisation(oid uuid) returns table(name text, verified boolean) language sql stable security definer set search_path=public as $$
  select g.name, g.status='verified' from opportunities o join organisations g on g.id=o.organisation_id
  where o.id=oid and ((o.status='published' and g.status='verified') or has_applied(o.id) or is_member(o.organisation_id,array['recruiter']))
$$;
revoke all on function public.organisation_open(uuid),public.has_applied(uuid),public.opportunity_organisation(uuid) from public,anon,authenticated;
grant execute on function public.organisation_open(uuid),public.has_applied(uuid),public.opportunity_organisation(uuid) to anon,authenticated;

drop policy opportunity_read on public.opportunities;
create policy opportunity_read on public.opportunities for select using(
  (status='published' and organisation_open(organisation_id)) or has_applied(id) or is_member(organisation_id,array['recruiter']));

-- ---------------------------------------------------------------------------------------------
-- Applying
-- ---------------------------------------------------------------------------------------------
alter table public.applications
  add column documents jsonb not null default '[]' check(jsonb_typeof(documents)='array'),
  add column eligibility_confirmed_at timestamptz;

drop function public.apply_to_opportunity(uuid,text,uuid[]);
create function public.apply_to_opportunity(oid uuid, note text, records uuid[] default '{}', documents jsonb default '[]', eligibility_confirmed boolean default false) returns uuid
language plpgsql security definer set search_path=public as $$
declare o opportunities; aid uuid; doc jsonb; e evidence; shared uuid[]:=coalesce(records,'{}'); provided jsonb:='[]'; recruiter uuid;
begin
  perform throttle('application',10);
  select * into o from opportunities where id=oid for share;
  if o.id is null or o.status<>'published' or o.deadline<=now() or not organisation_open(o.organisation_id) then raise exception 'Opportunity not accepting applications'; end if;
  if length(trim(coalesce(note,'')))<20 then raise exception 'A meaningful cover note is required'; end if;
  if coalesce(eligibility_confirmed,false) is not true then raise exception 'Eligibility confirmation required'; end if;
  if cardinality(shared)>100 or exists(select 1 from unnest(shared) r where not exists(select 1 from journey_records j where j.id=r and j.user_id=auth.uid() and j.archived_at is null)) then
    raise exception 'Cannot share another person''s records';
  end if;
  if documents is null or jsonb_typeof(documents)<>'array' or jsonb_array_length(documents)>10 then raise exception 'Required documents missing'; end if;
  for doc in select value from jsonb_array_elements(documents) loop
    if jsonb_typeof(doc)<>'object' or not (doc->>'name' = any(o.documents)) or coalesce(doc->>'evidence_id','') !~ '^[0-9a-fA-F-]{36}$' then raise exception 'Required documents missing'; end if;
    select ev.* into e from evidence ev join journey_records j on j.id=ev.record_id
      where ev.id=(doc->>'evidence_id')::uuid and ev.user_id=auth.uid() and j.archived_at is null and ev.withdrawn_at is null and ev.purged_at is null
        and (ev.kind='url' or (ev.scan_status='clean' and ev.upload_status='uploaded'));
    if e.id is null then raise exception 'Document evidence unavailable'; end if;
    shared:=shared||e.record_id;
    provided:=provided||jsonb_build_array(jsonb_build_object('name',doc->>'name','evidence_id',e.id,'record_id',e.record_id,'label',e.label));
  end loop;
  if exists(select 1 from unnest(o.documents) r where (select count(*) from jsonb_array_elements(provided) p where p->>'name'=r)<>1) then raise exception 'Required documents missing'; end if;
  shared:=array(select distinct unnest(shared));
  insert into applications(opportunity_id,user_id,cover_note,shared_record_ids,documents,eligibility_confirmed_at) values(oid,auth.uid(),note,shared,provided,now()) returning id into aid;
  insert into application_history(application_id,actor_id,stage,rationale) values(aid,auth.uid(),'Applied','Application submitted with consent to share selected records');
  perform notify(auth.uid(),'Application submitted',o.title,'/workspace/applications');
  for recruiter in select m.user_id from memberships m where m.organisation_id=o.organisation_id and m.role='recruiter' and m.active and m.user_id<>auth.uid() loop
    perform notify(recruiter,'New application',coalesce((select full_name from profiles where id=auth.uid()),'A candidate')||' applied for '||o.title||'.','/workspace/employer/applications/'||aid);
  end loop;
  return aid;
end $$;
revoke all on function public.apply_to_opportunity(uuid,text,uuid[],jsonb,boolean) from public,anon;
grant execute on function public.apply_to_opportunity(uuid,text,uuid[],jsonb,boolean) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Saved opportunities and deadline reminders
-- ---------------------------------------------------------------------------------------------
create table public.saved_opportunities(
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  opportunity_id uuid not null references public.opportunities on delete cascade,
  created_at timestamptz not null default now(),
  reminded_at timestamptz,
  primary key(user_id,opportunity_id)
);
alter table public.saved_opportunities enable row level security;
create policy saved_read on public.saved_opportunities for select using(user_id=auth.uid());
create policy saved_insert on public.saved_opportunities for insert with check(user_id=auth.uid() and reminded_at is null and exists(select 1 from opportunities o where o.id=opportunity_id));
create policy saved_delete on public.saved_opportunities for delete using(user_id=auth.uid());
revoke update on public.saved_opportunities from anon,authenticated;
revoke insert,delete on public.saved_opportunities from anon;

create function public.limit_saved_opportunities() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if (select count(*) from saved_opportunities where user_id=new.user_id)>=200 then raise exception 'Saved opportunity limit reached'; end if;
  return new;
end $$;
revoke all on function public.limit_saved_opportunities() from public,anon,authenticated;
create trigger limit_saved_opportunities before insert on public.saved_opportunities for each row execute function public.limit_saved_opportunities();

-- Run by the worker every minute: one reminder per saved, still-open opportunity the person has not applied to.
create function public.send_deadline_reminders() returns integer language plpgsql security definer set search_path=public as $$
declare s record; sent integer:=0;
begin
  for s in
    select so.user_id, so.opportunity_id, o.title, o.deadline from saved_opportunities so join opportunities o on o.id=so.opportunity_id
    where so.reminded_at is null and o.status='published' and organisation_open(o.organisation_id)
      and o.deadline>now() and o.deadline<=now()+interval '48 hours'
      and not exists(select 1 from applications a where a.opportunity_id=o.id and a.user_id=so.user_id)
    for update of so skip locked
  loop
    perform notify(s.user_id,'Deadline approaching',s.title||' closes '||to_char(s.deadline at time zone 'Africa/Lagos','FMDD Mon YYYY, HH24:MI')||' WAT.','/workspace/opportunities/'||s.opportunity_id);
    update saved_opportunities set reminded_at=now() where user_id=s.user_id and opportunity_id=s.opportunity_id;
    sent:=sent+1;
  end loop;
  return sent;
end $$;
revoke all on function public.send_deadline_reminders() from public,anon,authenticated;
grant execute on function public.send_deadline_reminders() to service_role;

-- ---------------------------------------------------------------------------------------------
-- Opportunity alerts
-- ---------------------------------------------------------------------------------------------
create table public.opportunity_alerts(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  query text not null default '' check(char_length(query)<=80),
  type text not null default '' check(type in ('','SIWES','Industrial training','Internship','Apprenticeship','Graduate trainee','Entry-level employment','Fellowship','Research opportunity')),
  work_mode text not null default '' check(work_mode in ('','Remote','Hybrid','Onsite')),
  location text not null default '' check(char_length(location)<=120),
  discipline text not null default '' check(char_length(discipline)<=120),
  academic_level text not null default '' check(academic_level in ('','Secondary school','OND / NCE','Undergraduate','HND','Graduate','Postgraduate')),
  created_at timestamptz not null default now(),
  constraint opportunity_alerts_unique unique(user_id,query,type,work_mode,location,discipline,academic_level)
);
alter table public.opportunity_alerts enable row level security;
create policy alert_read on public.opportunity_alerts for select using(user_id=auth.uid());
create policy alert_insert on public.opportunity_alerts for insert with check(user_id=auth.uid());
create policy alert_delete on public.opportunity_alerts for delete using(user_id=auth.uid());
revoke update on public.opportunity_alerts from anon,authenticated;
revoke insert,delete on public.opportunity_alerts from anon;

create function public.limit_opportunity_alerts() returns trigger language plpgsql security definer set search_path=public as $$
begin
  new.query:=trim(new.query); new.location:=trim(new.location); new.discipline:=trim(new.discipline);
  if (select count(*) from opportunity_alerts where user_id=new.user_id)>=10 then raise exception 'Opportunity alert limit reached'; end if;
  return new;
end $$;
revoke all on function public.limit_opportunity_alerts() from public,anon,authenticated;
create trigger limit_opportunity_alerts before insert on public.opportunity_alerts for each row execute function public.limit_opportunity_alerts();

-- Whether a posting matches an alert. Plain substring matching (no wildcards), case-insensitive.
create function public.alert_matches(a public.opportunity_alerts, o public.opportunities) returns boolean language sql stable set search_path=public as $$
  select (a.query='' or strpos(lower(o.title||' '||o.description),lower(a.query))>0)
    and (a.type='' or a.type=o.type) and (a.work_mode='' or a.work_mode=o.work_mode)
    and (a.location='' or strpos(lower(o.location),lower(a.location))>0)
    and (a.discipline='' or strpos(lower(o.discipline),lower(a.discipline))>0)
    and (a.academic_level='' or a.academic_level=o.academic_level)
$$;
revoke all on function public.alert_matches(public.opportunity_alerts,public.opportunities) from public,anon,authenticated;

-- Fires once per posting, when it is first published by a verified organisation. One notification per person.
create function public.notify_opportunity_alerts() returns trigger language plpgsql security definer set search_path=public as $$
declare person uuid;
begin
  if new.published_at is null or (tg_op='UPDATE' and old.published_at is not null) or not organisation_open(new.organisation_id) then return null; end if;
  for person in select distinct a.user_id from opportunity_alerts a where alert_matches(a,new)
    and not exists(select 1 from memberships m where m.user_id=a.user_id and m.organisation_id=new.organisation_id and m.active) loop
    perform notify(person,'New opportunity matches your alert',new.title||' · '||new.location||' · '||new.work_mode,'/workspace/opportunities/'||new.id);
  end loop;
  return null;
end $$;
revoke all on function public.notify_opportunity_alerts() from public,anon,authenticated;
create trigger notify_opportunity_alerts after insert or update of status on public.opportunities for each row execute function public.notify_opportunity_alerts();

grant select,insert,delete on public.saved_opportunities,public.opportunity_alerts to authenticated;
grant all on public.saved_opportunities,public.opportunity_alerts to service_role;
