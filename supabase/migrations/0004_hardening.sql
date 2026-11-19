create function public.check_rate_limit() returns void language plpgsql security definer set search_path=public as $$ begin perform throttle('api',120); end $$;
revoke all on function public.check_rate_limit() from public;
grant execute on function public.check_rate_limit() to authenticated;

-- Serialize audit appends and chain the canonical JSONB representation.
-- Export the latest hash to independently protected storage at least daily.
alter table public.audit_events add column previous_hash text not null default '', add column event_hash text not null default '';
create function public.chain_audit() returns trigger language plpgsql security definer set search_path=public as $$ begin perform pg_advisory_xact_lock(802146); select event_hash into new.previous_hash from audit_events order by id desc limit 1; new.previous_hash=coalesce(new.previous_hash,'GENESIS'); new.event_hash=encode(digest(new.previous_hash || (to_jsonb(new)-'event_hash'-'previous_hash')::text,'sha256'),'hex'); return new; end $$;
create trigger audit_hash_chain before insert on public.audit_events for each row execute function public.chain_audit();
revoke all on function public.chain_audit() from public;

-- Evidence insertion requires an owned record and a bounded storage budget.
create function public.enforce_evidence_quota() returns trigger language plpgsql security definer set search_path=public as $$ declare used_bytes bigint; begin perform pg_advisory_xact_lock(hashtextextended(new.user_id::text,7)); select coalesce(sum(size_bytes),0) into used_bytes from evidence where user_id=new.user_id and kind='file'; if new.kind='file' and used_bytes+new.size_bytes>104857600 then raise exception 'Basic evidence storage limit is 100 MB'; end if; return new; end $$;
create trigger evidence_quota before insert on public.evidence for each row execute function public.enforce_evidence_quota();
revoke all on function public.enforce_evidence_quota() from public;

-- A record owner can see evidence completion without granting access to files
-- that have not passed the worker's integrity and malware checks.
create function public.organisation_metrics(org uuid) returns jsonb language plpgsql stable security definer set search_path=public as $$ begin if not is_member(org,array['recruiter','institution_admin','issuer','verifier','assessor']) then raise exception 'Organisation metrics not authorised'; end if; return jsonb_build_object('opportunities',(select count(*) from opportunities where organisation_id=org and status='published'),'applications',(select count(*) from applications a join opportunities o on o.id=a.opportunity_id where o.organisation_id=org),'shortlists',(select count(*) from shortlists where organisation_id=org),'pending_reviews',(select count(*) from verification_requests where organisation_id=org and status in ('pending','more_information')),'credentials_issued',(select count(*) from credentials where issuer_id=org)); end $$;
revoke all on function public.organisation_metrics(uuid) from public;
grant execute on function public.organisation_metrics(uuid) to authenticated;

create table public.organisation_subscriptions(organisation_id uuid primary key references public.organisations, plan text not null default 'pilot' check(plan in ('pilot','employer_basic','employer_team','institution_annual','enterprise')), status text not null default 'unconfigured' check(status in ('unconfigured','active','expired','cancelled')), starts_at timestamptz, ends_at timestamptz);
alter table public.organisation_subscriptions enable row level security;
create policy subscription_member_read on public.organisation_subscriptions for select using(is_member(organisation_id,array['recruiter','institution_admin','issuer','assessor']));
create table public.saved_searches(id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles, organisation_id uuid not null references public.organisations, name text not null, filters jsonb not null, created_at timestamptz not null default now());
alter table public.saved_searches enable row level security;
create policy search_owner on public.saved_searches for all using(user_id=auth.uid() and is_member(organisation_id,array['recruiter'])) with check(user_id=auth.uid() and is_member(organisation_id,array['recruiter']));

create function public.resolve_data_request(request uuid, outcome text, reason text) returns void language plpgsql security definer set search_path=public as $$ declare recipient uuid; begin if not platform_privileged() or outcome not in ('reviewing','resolved','declined') or length(reason)<10 then raise exception 'MFA administrator and reason required'; end if; update data_requests set status=outcome where id=request returning user_id into recipient; if recipient is null then raise exception 'Request unavailable'; end if; insert into audit_events(actor_id,action,target_type,target_id,rationale,next_state) values(auth.uid(),'resolve_data_request','data_requests',request,reason,jsonb_build_object('status',outcome)); perform notify(recipient,'Data request update',outcome||': '||reason,'/workspace/settings'); end $$;
revoke all on function public.resolve_data_request(uuid,text,text) from public;
grant execute on function public.resolve_data_request(uuid,text,text) to authenticated;
