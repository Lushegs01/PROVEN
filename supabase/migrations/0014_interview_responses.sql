-- Candidates answer interview invitations; the recruiter who sent one is told the answer.
alter table public.interviews
  add column response text check (response in ('accepted','declined')),
  add column response_note text not null default '' check (length(response_note) <= 1000),
  add column responded_at timestamptz;

create function public.respond_interview(iid uuid, answer text, note text default '') returns void
language plpgsql security definer set search_path=public as $$
declare i interviews; a applications; o opportunities;
begin
  perform throttle('interview_reply');
  if answer not in ('accepted','declined') or length(coalesce(note,''))>1000 then raise exception 'Invalid interview response'; end if;
  select * into i from interviews where id=iid for update;
  select * into a from applications where id=i.application_id;
  if i.id is null or a.user_id is distinct from auth.uid() then raise exception 'Interview unavailable'; end if;
  if i.scheduled_at<=now() or a.stage<>'Interview invited' then raise exception 'Interview response closed'; end if;
  update interviews set response=answer,response_note=coalesce(note,''),responded_at=now() where id=iid;
  select * into o from opportunities where id=a.opportunity_id;
  perform notify(i.invited_by,'Interview '||answer,coalesce((select full_name from profiles where id=a.user_id),'A candidate')||' '||answer||' the interview for '||o.title||'.','/workspace/interviews');
end $$;
revoke all on function public.respond_interview(uuid,text,text) from public, anon;
grant execute on function public.respond_interview(uuid,text,text) to authenticated;
