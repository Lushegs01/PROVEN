import {workspace} from '@/lib/workspace';
import {Empty,SectionHeading} from '@/components/ui';
import {ActionForm,Field} from '@/components/forms';

type Interview={id:string;scheduled_at:string;location:string;message:string;response:'accepted'|'declined'|null;response_note:string;responded_at:string|null;
  applications:{user_id:string;stage:string;profiles:{full_name:string}|null;opportunities:{title:string;organisations:{name:string}|null}|null}|null};
const when=(iso:string)=>new Date(iso).toLocaleString('en-NG',{timeZone:'Africa/Lagos',weekday:'short',day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit'});

export default async function Interviews(){
  const w=await workspace();
  const rows=w.demo?[]:((await w.db!.from('interviews').select('id,scheduled_at,location,message,response,response_note,responded_at,applications(user_id,stage,profiles(full_name),opportunities(title,organisations(name)))').order('scheduled_at').limit(50)).data??[]) as unknown as Interview[];
  return <><SectionHeading title="Interviews" description="Invitations you received through your applications, or sent as a recruiter."/>
    {rows.length?rows.map(i=>{
      const a=i.applications;const mine=a?.user_id===w.user?.id;const open=mine&&!i.response&&a?.stage==='Interview invited'&&new Date(i.scheduled_at)>new Date();
      const link=/^https:\/\//.test(i.location);
      return <article key={i.id} className="list-card">
        <div className="list-card-top"><span>{a?.opportunities?.title??'Opportunity'} · {a?.opportunities?.organisations?.name??'Organisation'}</span><span>{i.response?(i.response==='accepted'?'Accepted':'Declined'):'Awaiting reply'}</span></div>
        <h2>{when(i.scheduled_at)} WAT</h2>
        {!mine&&<p><strong>Candidate:</strong> {a?.profiles?.full_name??'Name not shared'}</p>}
        <p><strong>Where:</strong> {link?<a className="text-link" href={i.location} target="_blank" rel="noreferrer">{i.location}</a>:i.location}</p>
        <p style={{whiteSpace:'pre-wrap'}}>{i.message}</p>
        {i.response&&<p className="muted" style={{fontSize:12}}>{mine?'You':a?.profiles?.full_name??'The candidate'} {i.response} this invitation{i.responded_at?` on ${when(i.responded_at)}`:''}.{i.response_note?` Note: “${i.response_note}”`:''}</p>}
        {open&&<div className="toolbar" style={{gap:16,alignItems:'flex-start',flexWrap:'wrap'}}>
          <ActionForm action={{action:'interview_reply',iid:i.id,answer:'accepted'}} label="Accept invitation"><Field label="Note to the recruiter (optional)" name="note" type="textarea" required={false} maxLength={1000}/></ActionForm>
          <ActionForm action={{action:'interview_reply',iid:i.id,answer:'declined'}} label="Decline invitation"><Field label="Reason (optional)" name="note" type="textarea" required={false} maxLength={1000}/></ActionForm>
        </div>}
      </article>})
    :<Empty title="No interviews scheduled" description="Interview invitations appear here after an authorised recruiter schedules them from a shortlisted application."/>}
  </>;
}
