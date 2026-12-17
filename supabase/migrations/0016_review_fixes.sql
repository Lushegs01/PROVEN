-- Review fixes for 0013 and 0014.
-- 1. The organisation a claim names is part of what was reviewed: changing it starts a new revision too.
create or replace function public.revise_record() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if (new.title,new.description,new.contribution,new.start_date,new.end_date,new.category,new.organisation_id,new.organisation_name) is distinct from (old.title,old.description,old.contribution,old.start_date,old.end_date,old.category,old.organisation_id,old.organisation_name) then
    insert into record_revisions(record_id,revision,snapshot,actor_id) values(old.id,old.revision,to_jsonb(old),auth.uid());
    new.revision=old.revision+1;
    new.status=case when cardinality(available_evidence_ids(old.id))>0 then 'Evidence submitted'::claim_status else 'Self-reported'::claim_status end;
    new.reassessment_required=false;
    update verification_requests set status='cancelled' where record_id=old.id and status in ('pending','more_information');
  end if;
  new.updated_at=now(); return new;
end $$;

-- 2. An interview is answered once; a second call can't change the answer or notify the recruiter again.
create or replace function public.respond_interview(iid uuid, answer text, note text default '') returns void
language plpgsql security definer set search_path=public as $$
declare i interviews; a applications; o opportunities;
begin
  perform throttle('interview_reply');
  if answer not in ('accepted','declined') or length(coalesce(note,''))>1000 then raise exception 'Invalid interview response'; end if;
  select * into i from interviews where id=iid for update;
  select * into a from applications where id=i.application_id;
  if i.id is null or a.user_id is distinct from auth.uid() then raise exception 'Interview unavailable'; end if;
  if i.response is not null then raise exception 'Interview already answered'; end if;
  if i.scheduled_at<=now() or a.stage<>'Interview invited' then raise exception 'Interview response closed'; end if;
  update interviews set response=answer,response_note=coalesce(note,''),responded_at=now() where id=iid;
  select * into o from opportunities where id=a.opportunity_id;
  perform notify(i.invited_by,'Interview '||answer,coalesce((select full_name from profiles where id=a.user_id),'A candidate')||' '||answer||' the interview for '||o.title||'.','/workspace/interviews');
end $$;
