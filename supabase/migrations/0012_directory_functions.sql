-- Read-only lookups that let people choose organisations, verifiers, claims and colleagues from lists instead
-- of typing internal IDs. Each runs as definer because row-level security hides the rows from the caller
-- (other people's memberships and profiles), so each returns only the minimum a picker needs, and only to a
-- caller who is entitled to make that choice. None of them changes data or grants authority: the existing
-- functions (request_verification, register_credential, assign_assessor, grant_membership) still enforce
-- every rule when the choice is submitted.

-- Verifiers a signed-in person may ask to review a claim: active verifiers of verified organisations, never
-- the caller. Names are those of organisation representatives acting in that role.
create function public.verifier_directory()
returns table(organisation_id uuid, organisation_name text, verifier_id uuid, verifier_name text)
language sql stable security definer set search_path=public as $$
  select o.id, o.name, m.user_id, p.full_name
  from memberships m join organisations o on o.id=m.organisation_id join profiles p on p.id=m.user_id
  where auth.uid() is not null and m.role='verifier' and m.active and o.status='verified' and m.user_id<>auth.uid()
  order by o.name, p.full_name
$$;

-- Claims the caller may sign now: the same conditions register_credential checks, minus those already
-- holding an unrevoked credential from that organisation.
create function public.issuable_claims()
returns table(record_id uuid, title text, holder_name text, organisation_id uuid, organisation_name text)
language sql stable security definer set search_path=public as $$
  select distinct r.id, r.title, p.full_name, o.id, o.name
  from memberships m
  join organisations o on o.id=m.organisation_id and o.status='verified'
  join verification_requests v on v.organisation_id=o.id and v.status='approved'
  join journey_records r on r.id=v.record_id and r.revision=v.record_revision and r.status='Verified' and r.archived_at is null
  join profiles p on p.id=r.user_id
  where m.user_id=auth.uid() and m.role='issuer' and m.active and 'ProfessionalAchievementCredential'=any(m.credential_types)
    and r.user_id<>auth.uid()
    and not exists(select 1 from credentials c where c.record_id=r.id and c.issuer_id=o.id and c.status<>'Revoked')
  order by o.name, r.title
$$;

-- Active members holding a role in an organisation, for a caller who is an active member of that verified
-- organisation (for example, an assessor choosing which assessor marks a submission).
create function public.organisation_staff(org uuid, wanted_role text)
returns table(user_id uuid, full_name text)
language sql stable security definer set search_path=public as $$
  select m.user_id, p.full_name
  from memberships m join profiles p on p.id=m.user_id
  where m.organisation_id=org and m.role=wanted_role and m.active
    and exists(select 1 from memberships me join organisations o on o.id=me.organisation_id
               where me.user_id=auth.uid() and me.organisation_id=org and me.active and o.status='verified')
  order by p.full_name
$$;

-- Organisations with who registered them, for MFA-verified platform administrators.
create function public.admin_organisations()
returns table(id uuid, name text, kind text, status text, description text, created_at timestamptz, registrant_name text, registrant_email text)
language sql stable security definer set search_path=public as $$
  select o.id, o.name, o.kind, o.status, o.description, o.created_at, p.full_name, u.email::text
  from organisations o left join profiles p on p.id=o.created_by left join auth.users u on u.id=o.created_by
  where platform_privileged()
  order by (o.status in ('registered','pending')) desc, o.created_at desc
$$;

-- The account for an email address, for MFA-verified platform administrators granting a membership.
create function public.admin_user_by_email(address text)
returns uuid language sql stable security definer set search_path=public as $$
  select u.id from auth.users u where platform_privileged() and lower(u.email)=lower(trim(address)) limit 1
$$;

revoke all on function public.verifier_directory(), public.issuable_claims(), public.organisation_staff(uuid,text),
  public.admin_organisations(), public.admin_user_by_email(text) from public, anon;
grant execute on function public.verifier_directory(), public.issuable_claims(), public.organisation_staff(uuid,text),
  public.admin_organisations(), public.admin_user_by_email(text) to authenticated;
