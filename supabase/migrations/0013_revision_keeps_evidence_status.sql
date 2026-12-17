-- A content change starts a new revision and ends any review decision (0010). The record still
-- holds its evidence, so it returns to "Evidence submitted" when usable evidence remains,
-- not to "Self-reported" as if nothing supported it.
create or replace function public.revise_record() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if (new.title,new.description,new.contribution,new.start_date,new.end_date,new.category,new.organisation_id) is distinct from (old.title,old.description,old.contribution,old.start_date,old.end_date,old.category,old.organisation_id) then
    insert into record_revisions(record_id,revision,snapshot,actor_id) values(old.id,old.revision,to_jsonb(old),auth.uid());
    new.revision=old.revision+1;
    new.status=case when cardinality(available_evidence_ids(old.id))>0 then 'Evidence submitted'::claim_status else 'Self-reported'::claim_status end;
    new.reassessment_required=false;
    update verification_requests set status='cancelled' where record_id=old.id and status in ('pending','more_information');
  end if;
  new.updated_at=now(); return new;
end $$;
