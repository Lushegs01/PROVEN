-- Opportunities from other sites (first source: Jooble). The background worker fetches listings a few times a
-- day and stores them here; signed-in people can read them, only the worker (service role) can write them.
-- External listings link out to the original site to apply. They never trigger PROVEN opportunity alerts.

create table public.external_opportunities(
  id uuid primary key default gen_random_uuid(),
  source text not null check(source in ('jooble')),
  external_id text not null check(char_length(external_id) between 1 and 200),
  title text not null check(char_length(title) between 1 and 300),
  company text not null default '' check(char_length(company)<=200),
  location text not null default '' check(char_length(location)<=200),
  snippet text not null default '' check(char_length(snippet)<=600),
  salary text not null default '' check(char_length(salary)<=120),
  type text not null default '' check(type in ('','SIWES','Industrial training','Internship','Apprenticeship','Graduate trainee','Entry-level employment','Fellowship','Research opportunity')),
  work_mode text not null default '' check(work_mode in ('','Remote','Hybrid','Onsite')),
  url text not null check(char_length(url)<=2000 and url ~ '^https://[^[:space:]]+$'),
  posted_at timestamptz,
  -- When the listing appeared: the source's date, or when PROVEN first saw it. Lists sort newest first by this.
  listed_at timestamptz not null default date_trunc('milliseconds',now()),
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  unique(source,external_id)
);
create index external_opportunity_listing on public.external_opportunities(listed_at desc,id desc);
alter table public.external_opportunities enable row level security;
create policy external_opportunity_read on public.external_opportunities for select to authenticated using (true);
revoke all on public.external_opportunities from anon,authenticated;
grant select on public.external_opportunities to authenticated;

create table public.external_sources(
  source text primary key check(source in ('jooble')),
  claimed_at timestamptz,
  last_success_at timestamptz,
  last_failure_at timestamptz,
  last_error text,
  item_count integer not null default 0
);
alter table public.external_sources enable row level security;
create policy external_source_read on public.external_sources for select to authenticated using (true);
revoke all on public.external_sources from anon,authenticated;
-- People see when listings were last refreshed, not provider error details.
grant select(source,last_success_at,item_count) on public.external_sources to authenticated;

-- Whether a sync of `src` should run now; claims it so concurrent workers do not both fetch. After a failure the
-- next attempt waits two hours, keeping well inside a provider's daily request limit.
create function public.claim_external_sync(src text, every_minutes integer) returns boolean
language plpgsql security definer set search_path=public as $$
begin
  insert into external_sources(source) values(src) on conflict do nothing;
  update external_sources set claimed_at=now()
  where source=src and (claimed_at is null
    or (last_failure_at is not null and last_failure_at>=coalesce(last_success_at,'-infinity') and claimed_at<now()-interval '2 hours')
    or claimed_at<now()-make_interval(mins=>greatest(every_minutes,60)));
  return found;
end $$;

-- Upserts fetched listings. With complete=true (every search succeeded) listings no longer returned for three days
-- are removed. Listings older than 45 days are always removed.
create function public.store_external_opportunities(src text, items jsonb, complete boolean) returns integer
language plpgsql security definer set search_path=public as $$
declare stored integer;
begin
  if jsonb_typeof(items) is distinct from 'array' then raise exception 'Invalid items'; end if;
  insert into external_opportunities as e(source,external_id,title,company,location,snippet,salary,type,work_mode,url,posted_at,listed_at)
  select distinct on (i->>'external_id') src, i->>'external_id', left(i->>'title',300), left(coalesce(i->>'company',''),200),
    left(coalesce(i->>'location',''),200), left(coalesce(i->>'snippet',''),600), left(coalesce(i->>'salary',''),120),
    coalesce(i->>'type',''), coalesce(i->>'work_mode',''), i->>'url', p.posted, coalesce(p.posted,date_trunc('milliseconds',now()))
  from jsonb_array_elements(items) i
  -- Millisecond precision keeps the page cursor (which carries milliseconds) exact.
  -- least() would turn a missing date into now(), so a missing date stays null.
  cross join lateral (select date_trunc('milliseconds',case when nullif(i->>'posted_at','') is null then null else least((i->>'posted_at')::timestamptz,now()) end) posted) p
  where coalesce(i->>'external_id','')<>'' and coalesce(i->>'title','')<>'' and coalesce(i->>'url','') ~ '^https://[^[:space:]]+$'
    and char_length(i->>'url')<=2000
    and coalesce(i->>'type','') in ('','SIWES','Industrial training','Internship','Apprenticeship','Graduate trainee','Entry-level employment','Fellowship','Research opportunity')
    and coalesce(i->>'work_mode','') in ('','Remote','Hybrid','Onsite')
  order by i->>'external_id'
  on conflict(source,external_id) do update set title=excluded.title, company=excluded.company, location=excluded.location,
    snippet=excluded.snippet, salary=excluded.salary, type=excluded.type, work_mode=excluded.work_mode, url=excluded.url,
    posted_at=coalesce(excluded.posted_at,e.posted_at), listed_at=coalesce(excluded.posted_at,e.listed_at), last_seen_at=now();
  get diagnostics stored=row_count;
  if complete then delete from external_opportunities where source=src and last_seen_at<now()-interval '3 days'; end if;
  delete from external_opportunities where source=src and listed_at<now()-interval '45 days';
  insert into external_sources(source) values(src) on conflict do nothing;
  update external_sources set last_success_at=now(), last_error=null,
    item_count=(select count(*) from external_opportunities where source=src) where source=src;
  return stored;
end $$;

create function public.record_external_sync_failure(src text, detail text) returns void
language plpgsql security definer set search_path=public as $$
begin
  insert into external_sources(source) values(src) on conflict do nothing;
  update external_sources set last_failure_at=now(), last_error=left(coalesce(detail,'Sync failed'),200) where source=src;
end $$;

revoke all on function public.claim_external_sync(text,integer),public.store_external_opportunities(text,jsonb,boolean),
  public.record_external_sync_failure(text,text) from public,anon,authenticated;
grant execute on function public.claim_external_sync(text,integer),public.store_external_opportunities(text,jsonb,boolean),
  public.record_external_sync_failure(text,text) to service_role;
