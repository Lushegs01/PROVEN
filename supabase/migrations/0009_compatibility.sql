-- PROVEN Fit: private job-compatibility reports.
--
-- A report is computed on the server from the signed-in person's own Passport and a job posting.
-- Scores and evidence classifications are written only by the server adapter (service_role) through
-- record_compatibility_analysis(), so a browser holding the person's JWT cannot insert or rewrite a
-- score through PostgREST. Owners can read and delete their own reports; nobody else can read them.

create table public.compatibility_analyses(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  source_url text not null check(length(source_url) between 10 and 2048 and source_url ~ '^https?://'),
  normalized_url text not null check(length(normalized_url) <= 2048),
  -- How the job description was obtained: retrieved from the URL, or supplied by the person.
  job_source text not null check(job_source in ('retrieved','manual')),
  retrieval jsonb not null default '{}',
  job_title text not null default '' check(length(job_title) <= 300),
  organisation text not null default '' check(length(organisation) <= 300),
  job_description text not null check(length(job_description) between 1 and 60000),
  job_metadata jsonb not null default '{}',
  -- The normalised requirements as extracted, so a reanalysis scores the same requirements again.
  requirement_set jsonb not null default '[]',
  passport_snapshot jsonb not null default '{}',
  passport_fingerprint text not null check(passport_fingerprint ~ '^[0-9a-f]{64}$'),
  status text not null check(status in ('completed','insufficient_job_data')),
  score smallint check(score between 0 and 100),
  verified_coverage smallint check(verified_coverage between 0 and 100),
  category_breakdown jsonb not null default '[]',
  eligibility jsonb not null default '[]',
  strengths jsonb not null default '[]',
  recommendations jsonb not null default '[]',
  scoring_policy_version text not null check(length(scoring_policy_version) between 1 and 40),
  extraction_model text not null default '' check(length(extraction_model) <= 120),
  reanalysis_of uuid references public.compatibility_analyses on delete set null,
  created_at timestamptz not null default now(),
  check(status <> 'completed' or score is not null),
  check(status <> 'insufficient_job_data' or (score is null and verified_coverage is null))
);
create index compatibility_owner_recent on public.compatibility_analyses(user_id, created_at desc);
create index compatibility_owner_url on public.compatibility_analyses(user_id, normalized_url);
create index compatibility_reanalysis on public.compatibility_analyses(reanalysis_of) where reanalysis_of is not null;

create table public.compatibility_requirements(
  id uuid primary key default gen_random_uuid(),
  analysis_id uuid not null references public.compatibility_analyses on delete cascade,
  -- Denormalised owner so the read policy needs no join.
  user_id uuid not null references public.profiles on delete cascade,
  position smallint not null check(position between 0 and 199),
  description text not null check(length(description) between 1 and 600),
  category text not null check(category in ('skills','experience','projects','education','assessments','domain','eligibility','informational')),
  priority text not null check(priority in ('essential','preferred','nice_to_have','eligibility','informational')),
  kind text not null check(length(kind) <= 40),
  weight numeric(9,6) not null default 0 check(weight >= 0 and weight <= 1),
  match_status text not null check(match_status in ('full','partial','none','unassessable','eligibility_met','eligibility_concern','eligibility_unknown','informational')),
  fulfilment numeric(3,2) check(fulfilment in (0, 0.5, 1)),
  evidence_status text not null check(evidence_status in ('verified','evidence_attached','self_reported','partial','expired_invalid','none')),
  evidence jsonb not null default '[]',
  explanation text not null check(length(explanation) between 1 and 1200),
  source_quote text not null default '' check(length(source_quote) <= 600),
  unique(analysis_id, position),
  -- Unassessable, eligibility and informational rows never contribute to the score.
  check((match_status in ('full','partial','none')) = (fulfilment is not null))
);
create index compatibility_requirements_owner on public.compatibility_requirements(user_id);

alter table public.compatibility_analyses enable row level security;
alter table public.compatibility_requirements enable row level security;

create policy compatibility_owner_read on public.compatibility_analyses for select using (user_id = auth.uid());
create policy compatibility_owner_delete on public.compatibility_analyses for delete using (user_id = auth.uid());
create policy compatibility_requirements_owner_read on public.compatibility_requirements for select using (user_id = auth.uid());

-- 0006 grants insert/update/delete on new tables by default. Reports are written by the server only.
revoke all on public.compatibility_analyses, public.compatibility_requirements from anon;
revoke insert, update, delete on public.compatibility_analyses, public.compatibility_requirements from authenticated;
grant select, delete on public.compatibility_analyses to authenticated;
grant select on public.compatibility_requirements to authenticated;
grant select, insert, delete on public.compatibility_analyses, public.compatibility_requirements to service_role;

-- Per-person throttle, called with the person's own JWT before any retrieval or model call:
-- at most 5 analyses a minute and 40 a day.
create function public.begin_compatibility_analysis() returns void language plpgsql security definer set search_path=public as $$
begin
  perform throttle('compatibility', 5);
  if (select count(*) from compatibility_analyses where user_id = auth.uid() and created_at > now() - interval '1 day') >= 40 then
    raise exception 'Daily analysis limit reached';
  end if;
end $$;
revoke all on function public.begin_compatibility_analysis() from public;
grant execute on function public.begin_compatibility_analysis() to authenticated;

-- Transactional write of one report and its requirement rows. Server adapter only.
create function public.record_compatibility_analysis(owner uuid, analysis jsonb, requirements jsonb) returns uuid language plpgsql security definer set search_path=public as $$
declare aid uuid; parent uuid := nullif(analysis->>'reanalysis_of','')::uuid;
begin
  if owner is null or not exists(select 1 from profiles where id = owner) then raise exception 'Unknown report owner'; end if;
  if jsonb_typeof(requirements) <> 'array' or jsonb_array_length(requirements) > 200 then raise exception 'Invalid requirement set'; end if;
  if parent is not null and not exists(select 1 from compatibility_analyses where id = parent and user_id = owner) then raise exception 'Reanalysis source unavailable'; end if;
  insert into compatibility_analyses(user_id,source_url,normalized_url,job_source,retrieval,job_title,organisation,job_description,job_metadata,requirement_set,passport_snapshot,passport_fingerprint,status,score,verified_coverage,category_breakdown,eligibility,strengths,recommendations,scoring_policy_version,extraction_model,reanalysis_of)
  values(owner, analysis->>'source_url', analysis->>'normalized_url', analysis->>'job_source', coalesce(analysis->'retrieval','{}'), coalesce(analysis->>'job_title',''), coalesce(analysis->>'organisation',''), analysis->>'job_description', coalesce(analysis->'job_metadata','{}'), coalesce(analysis->'requirement_set','[]'), coalesce(analysis->'passport_snapshot','{}'), analysis->>'passport_fingerprint', analysis->>'status', (analysis->>'score')::smallint, (analysis->>'verified_coverage')::smallint, coalesce(analysis->'category_breakdown','[]'), coalesce(analysis->'eligibility','[]'), coalesce(analysis->'strengths','[]'), coalesce(analysis->'recommendations','[]'), analysis->>'scoring_policy_version', coalesce(analysis->>'extraction_model',''), parent)
  returning id into aid;
  insert into compatibility_requirements(analysis_id,user_id,position,description,category,priority,kind,weight,match_status,fulfilment,evidence_status,evidence,explanation,source_quote)
  select aid, owner, (r->>'position')::smallint, r->>'description', r->>'category', r->>'priority', r->>'kind', coalesce((r->>'weight')::numeric,0), r->>'match_status', (r->>'fulfilment')::numeric, r->>'evidence_status', coalesce(r->'evidence','[]'), r->>'explanation', coalesce(r->>'source_quote','')
  from jsonb_array_elements(requirements) r;
  return aid;
end $$;
revoke all on function public.record_compatibility_analysis(uuid,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.record_compatibility_analysis(uuid,jsonb,jsonb) to service_role;
