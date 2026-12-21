-- Guided first-time setup and education entries an institution can confirm.
-- * profiles.onboarded_at: set when a person finishes or dismisses the setup guide.
-- * affiliations (education entries): people can correct and remove their own entries and ask a verifier or
--   institution administrator of a verified institution to confirm one. Editing a confirmed entry makes it
--   provisional again. Only the assigned reviewer decides, with a note when not confirming.

alter table public.profiles add column onboarded_at timestamptz;
-- A person's own setup-guide flag; profile updates are otherwise limited to named columns (migration 0006).
grant update(onboarded_at) on public.profiles to authenticated;

-- Education entries --------------------------------------------------------------------------------------------
do $$ declare c record; begin
  -- Replace the original status checks (named by PostgreSQL) with the new set below.
  for c in select conname from pg_constraint where conrelid='public.affiliations'::regclass and contype='c' and pg_get_constraintdef(oid) like '%status%' loop
    execute format('alter table public.affiliations drop constraint %I',c.conname);
  end loop;
end $$;
alter table public.affiliations
  add column organisation_id uuid references public.organisations,
  add column assigned_to uuid references public.profiles,
  add column requested_at timestamptz,
  add column decided_at timestamptz,
  add column decision_note text not null default '',
  add column created_at timestamptz not null default now(),
  add column updated_at timestamptz not null default now();
-- Existing confirmed entries predate decision times; existing text is trimmed to the new limits.
update public.affiliations set decided_at=coalesce(decided_at,now()) where status='Verified';
update public.affiliations set institution_name=left(institution_name,200), programme=left(programme,200)
  where char_length(institution_name)>200 or char_length(programme)>200;
alter table public.affiliations
  add constraint affiliation_status_check check(status in ('Provisional','Pending','Verified','Not confirmed')),
  add constraint affiliation_verified_check check(status<>'Verified' or (verified_by is not null and decided_at is not null)),
  add constraint affiliation_pending_check check(status<>'Pending' or (organisation_id is not null and assigned_to is not null and requested_at is not null)),
  add constraint affiliation_text_check check(char_length(institution_name) between 2 and 200 and char_length(programme) between 2 and 200 and char_length(decision_note)<=1000);
create index affiliation_assigned on public.affiliations(assigned_to) where status='Pending';

-- People add and edit only what they write; the verification columns change only through the functions below.
revoke insert,update on public.affiliations from authenticated;
grant insert(id,user_id,institution_id,institution_name,programme,start_date,end_date) on public.affiliations to authenticated;
grant update(institution_name,programme,start_date,end_date) on public.affiliations to authenticated;
create policy affiliation_update on public.affiliations for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy affiliation_delete on public.affiliations for delete to authenticated using(user_id=auth.uid());
drop policy affiliation_read on public.affiliations;
create policy affiliation_read on public.affiliations for select using(
  user_id=auth.uid() or assigned_to=auth.uid() or exists(select 1 from profiles p where p.id=user_id and p.visibility='public'));

-- A changed entry is a different claim: it returns to provisional and any confirmation or request ends.
create function public.affiliation_changed() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if (new.institution_name,new.programme,new.start_date,new.end_date) is distinct from (old.institution_name,old.programme,old.start_date,old.end_date) then
    if old.status='Pending' and old.assigned_to is not null then
      perform notify(old.assigned_to,'Education request withdrawn',coalesce((select full_name from profiles where id=old.user_id),'A student')||' changed the education entry you were asked to confirm, so the request has ended.','/workspace/console');
    end if;
    new.status:='Provisional'; new.verified_by:=null; new.organisation_id:=null; new.assigned_to:=null;
    new.requested_at:=null; new.decided_at:=null; new.decision_note:='';
  end if;
  new.updated_at:=now();
  return new;
end $$;
create trigger affiliation_changed before update on public.affiliations for each row execute function public.affiliation_changed();
create trigger audit_affiliations after insert or update or delete on public.affiliations for each row execute function public.audit_change();

-- Verifiers and institution administrators of verified institutions, for the "who should confirm this" picker.
create function public.institution_verifier_directory()
returns table(organisation_id uuid, organisation_name text, verifier_id uuid, verifier_name text)
language sql stable security definer set search_path=public as $$
  select distinct o.id, o.name, m.user_id, p.full_name
  from memberships m join organisations o on o.id=m.organisation_id join profiles p on p.id=m.user_id
  where auth.uid() is not null and m.active and m.role in ('verifier','institution_admin')
    and o.kind='institution' and o.status='verified' and m.user_id<>auth.uid()
  order by o.name, p.full_name
$$;

create function public.request_affiliation_verification(aid uuid, org uuid, verifier uuid) returns void
language plpgsql security definer set search_path=public as $$
declare a affiliations; who text;
begin
  select * into a from affiliations where id=aid and user_id=auth.uid() for update;
  if a.id is null then raise exception 'Education entry unavailable'; end if;
  if a.status not in ('Provisional','Not confirmed') then raise exception 'Education entry already under review or confirmed'; end if;
  if verifier=auth.uid() or not exists(
    select 1 from memberships m join organisations o on o.id=m.organisation_id
    where m.organisation_id=org and m.user_id=verifier and m.active and m.role in ('verifier','institution_admin')
      and o.kind='institution' and o.status='verified') then
    raise exception 'Choose a verifier of a verified institution';
  end if;
  update affiliations set status='Pending', organisation_id=org, assigned_to=verifier, requested_at=now(), decided_at=null, decision_note='' where id=aid;
  select full_name into who from profiles where id=auth.uid();
  perform notify(verifier,'Education to confirm',coalesce(nullif(who,''),'A student')||' asks you to confirm: '||a.programme||', '||a.institution_name||'.','/workspace/console');
end $$;

-- The owner can withdraw a request that has not been decided.
create function public.cancel_affiliation_verification(aid uuid) returns void
language plpgsql security definer set search_path=public as $$
declare a affiliations;
begin
  select * into a from affiliations where id=aid and user_id=auth.uid() for update;
  if a.id is null or a.status<>'Pending' then raise exception 'No request to withdraw'; end if;
  update affiliations set status='Provisional', organisation_id=null, assigned_to=null, requested_at=null where id=aid;
  perform notify(a.assigned_to,'Education request withdrawn','A request to confirm '||a.programme||', '||a.institution_name||' was withdrawn.','/workspace/console');
end $$;

create function public.decide_affiliation(aid uuid, verdict text, note text) returns void
language plpgsql security definer set search_path=public as $$
declare a affiliations; reason text:=btrim(coalesce(note,''));
begin
  if verdict not in ('Verified','Not confirmed') then raise exception 'Invalid decision'; end if;
  if verdict='Not confirmed' and char_length(reason)<10 then raise exception 'Explain why the entry is not confirmed'; end if;
  if char_length(reason)>1000 then raise exception 'Note too long'; end if;
  select * into a from affiliations where id=aid for update;
  if a.id is null or a.status<>'Pending' or a.assigned_to is distinct from auth.uid() then raise exception 'Education entry unavailable'; end if;
  if not exists(select 1 from memberships m join organisations o on o.id=m.organisation_id
    where m.organisation_id=a.organisation_id and m.user_id=auth.uid() and m.active and m.role in ('verifier','institution_admin') and o.status='verified') then
    raise exception 'Verifier authority required';
  end if;
  update affiliations set status=verdict, verified_by=case when verdict='Verified' then auth.uid() end, decided_at=now(), decision_note=reason where id=aid;
  perform notify(a.user_id,case when verdict='Verified' then 'Education confirmed' else 'Education not confirmed' end,
    a.programme||', '||a.institution_name||case when verdict='Verified' then ' was confirmed by '||(select name from organisations where id=a.organisation_id)||'.' else ': '||reason end,
    '/workspace/profile');
end $$;

-- The reviewer's queue, with the holder's name (profiles are otherwise private).
create function public.assigned_affiliations()
returns table(id uuid, holder_name text, institution_name text, programme text, start_date date, end_date date, organisation_name text, requested_at timestamptz)
language sql stable security definer set search_path=public as $$
  select a.id, p.full_name, a.institution_name, a.programme, a.start_date, a.end_date, o.name, a.requested_at
  from affiliations a join profiles p on p.id=a.user_id join organisations o on o.id=a.organisation_id
  where a.assigned_to=auth.uid() and a.status='Pending'
  order by a.requested_at
$$;

revoke all on function public.institution_verifier_directory(),public.request_affiliation_verification(uuid,uuid,uuid),
  public.cancel_affiliation_verification(uuid),public.decide_affiliation(uuid,text,text),public.assigned_affiliations() from public,anon;
grant execute on function public.institution_verifier_directory(),public.request_affiliation_verification(uuid,uuid,uuid),
  public.cancel_affiliation_verification(uuid),public.decide_affiliation(uuid,text,text),public.assigned_affiliations() to authenticated;
revoke all on function public.affiliation_changed() from public,anon,authenticated;
