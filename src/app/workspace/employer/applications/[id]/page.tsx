import Link from 'next/link';
import {notFound} from 'next/navigation';
import '@/components/evidence.css';
import {workspace} from '@/lib/workspace';
import {SectionHeading,Badge,Empty,Avatar} from '@/components/ui';
import {ActionForm,Field,SelectField} from '@/components/forms';
import {EvidenceViewer} from '@/components/evidence';
import {nextStages} from '@/lib/domain';
import {EVIDENCE_COLUMNS,type EvidenceRow} from '@/lib/evidence/formats';

type Document={name:string;evidence_id:string;record_id:string;label:string};
type Application={id:string;stage:string;user_id:string;cover_note:string;created_at:string;eligibility_confirmed_at:string|null;documents:Document[];shared_record_ids:string[];opportunity_id:string;profiles:{full_name:string;headline:string;avatar_path:string|null}|null;opportunities:{title:string;documents:string[]}|null};
type SharedRecord={id:string;title:string;category:string;description:string;contribution:string;status:string};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const day=(d:string)=>new Intl.DateTimeFormat('en-NG',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Africa/Lagos'}).format(new Date(d))+' WAT';

/** A recruiter's view of one application: the note, the required documents (opened through the evidence checks), the shared records and the next step. */
export default async function ApplicationReview({params}:{params:Promise<{id:string}>}){
  const w=await workspace();const {id}=await params;
  if(w.demo||!w.roles.includes('recruiter'))return <><SectionHeading title="Application"/><Empty title="Recruiter access required" description="Applications are visible only to recruiters of the organisation that published the opportunity."/></>;
  if(!uuid.test(id))notFound();
  const {data,error}=await w.db!.from('applications').select('id,stage,user_id,cover_note,created_at,eligibility_confirmed_at,documents,shared_record_ids,opportunity_id,profiles(full_name,headline,avatar_path),opportunities(title,documents)').eq('id',id).maybeSingle();if(error)throw error;
  const a=data as unknown as Application|null;
  if(!a||a.user_id===w.user!.id)notFound();
  const withdrawn=a.stage==='Withdrawn';
  const ids=(a.documents??[]).map(d=>d.evidence_id);
  // Row-level security decides what is visible: nothing once the candidate withdraws.
  const [files,records]=await Promise.all([
    ids.length&&!withdrawn?w.db!.from('evidence').select(EVIDENCE_COLUMNS).in('id',ids):Promise.resolve({data:[]}),
    a.shared_record_ids.length&&!withdrawn?w.db!.from('journey_records').select('id,title,category,description,contribution,status').in('id',a.shared_record_ids).is('archived_at',null):Promise.resolve({data:[]}),
  ]);
  const evidence=(files.data??[]) as unknown as EvidenceRow[];const shared=(records.data??[]) as SharedRecord[];
  const steps=nextStages(a.stage).filter(st=>st!=='Interview invited');
  const name=a.profiles?.full_name||'Candidate';
  return <>
    <SectionHeading eyebrow={`APPLICATION · ${a.stage.toUpperCase()}`} title={name} description={`${a.opportunities?.title??'Opportunity'} · applied ${day(a.created_at)}`} action={<Link className="button secondary small" href="/workspace/employer">Recruitment pipeline</Link>}/>
    <div className="page-columns"><div>
      <article className="detail-content">
        <div className="person-line" style={{marginBottom:16}}><Avatar id={a.user_id} name={name} path={a.profiles?.avatar_path} size={48}/><div><strong>{name}</strong>{a.profiles?.headline&&<p className="muted" style={{margin:0}}>{a.profiles.headline}</p>}</div></div>
        <Badge status={a.stage}/>
        {withdrawn&&<p className="ev-notice">The candidate withdrew this application, so their documents and records are no longer shared.</p>}
        <h2>Cover note</h2><p>{a.cover_note}</p>
        <h2>Eligibility</h2><p>{a.eligibility_confirmed_at?`The candidate confirmed they meet the published eligibility on ${day(a.eligibility_confirmed_at)}. This is their own declaration: check it before any decision.`:'This application was submitted before eligibility declarations were collected.'}</p>
        <section className="ev-section"><h2>Required documents</h2>
          {(a.documents??[]).length?<>
            <ul className="document-list" style={{marginBottom:16}}>{a.documents.map(d=><li key={d.name}><strong>{d.name}</strong>: {d.label}{!evidence.some(e=>e.id===d.evidence_id)&&!withdrawn?' (no longer available: the candidate withdrew or replaced it)':''}</li>)}</ul>
            {evidence.length>0&&<EvidenceViewer rows={evidence}/>}
            <p className="muted" style={{fontSize:12}}>Files passed upload, integrity and security checks. That says nothing about their authenticity.</p>
          </>:<p>{a.opportunities?.documents?.length?'No documents were attached: this application predates the document requirement.':'This opportunity did not ask for documents.'}</p>}
        </section>
        <h2>Shared records</h2>
        {shared.length?shared.map(r=><div className="list-card" key={r.id}><div className="list-card-top"><span>{r.category}</span><Badge status={r.status}/></div><h2>{r.title}</h2><p>{r.description}</p><p style={{marginTop:10}}>Contribution: {r.contribution}</p></div>):<p>{withdrawn?'Nothing is shared any more.':'No records were shared beyond the documents above.'}</p>}
        <p style={{marginTop:20}}><Link className="text-link" href={`/workspace/candidate/${a.user_id}`}>Open the candidate’s permitted profile ↗</Link></p>
      </article>
    </div>
    <aside>
      {steps.length?<ActionForm action={{action:'stage',aid:a.id}} label="Update stage"><h2>Next step</h2><SelectField label="Move to" name="next_stage" options={steps.map(st=>({value:st,label:st}))} placeholder="Choose the next stage…"/><Field label="Recruitment rationale" name="reason" type="textarea" minLength={10} help="At least 10 characters. The candidate can see the stage change."/></ActionForm>
      :<div className="panel"><div className="panel-header"><h2>Next step</h2></div><div className="panel-body"><p className="muted" style={{fontSize:13}}>{['Hired','Rejected','Withdrawn'].includes(a.stage)?'This application is closed.':'Send an interview invitation from the recruitment pipeline.'}</p></div></div>}
    </aside></div>
  </>;
}
