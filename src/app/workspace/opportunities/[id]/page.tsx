import {notFound} from 'next/navigation';
import Link from 'next/link';
import {BadgeCheck,ShieldAlert} from 'lucide-react';
import {workspace,records} from '@/lib/workspace';
import {SectionHeading,Badge} from '@/components/ui';
import {ActionForm,Field,SelectField,type Option} from '@/components/forms';
import {SaveOpportunity} from '@/components/opportunities';
import {demoOpportunities,formatDeadline,timeLeft,type OpportunityRow,type OrganisationLabel} from '@/lib/opportunities';

type Mine={id:string;stage:string;created_at:string;documents:{name:string;label:string}[]};
type Usable={id:string;label:string;kind:string;journey_records:{title:string;archived_at:string|null}|null};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export default async function Opportunity({params}:{params:Promise<{id:string}>}){
  const w=await workspace();const {id}=await params;
  let o:OpportunityRow|undefined;let org:OrganisationLabel|null=null;let mine:Mine|null=null;let saved=false;let manager=false;let evidence:Usable[]=[];
  const journey=await records();
  if(w.demo){o=demoOpportunities.find(d=>d.id===id);org={name:'Illustrative employer',verified:true}}
  else{
    if(!uuid.test(id))notFound();
    const [row,label,application,bookmark,usable]=await Promise.all([
      w.db!.from('opportunities').select('*').eq('id',id).maybeSingle(),
      w.db!.rpc('opportunity_organisation',{oid:id}).maybeSingle(),
      w.db!.from('applications').select('id,stage,created_at,documents').eq('opportunity_id',id).eq('user_id',w.user!.id).maybeSingle(),
      w.db!.from('saved_opportunities').select('opportunity_id').eq('opportunity_id',id).eq('user_id',w.user!.id).maybeSingle(),
      // Evidence that can stand as a required document: the person's own links, or files that passed every check.
      w.db!.from('evidence').select('id,label,kind,journey_records!inner(title,archived_at)').eq('user_id',w.user!.id).is('withdrawn_at',null).is('purged_at',null).is('journey_records.archived_at',null).or('kind.eq.url,and(scan_status.eq.clean,upload_status.eq.uploaded)').order('created_at',{ascending:false}).limit(200),
    ]);
    if(row.error)throw row.error;o=(row.data??undefined) as OpportunityRow|undefined;
    org=(label.data as OrganisationLabel|null)??null;mine=(application.data as Mine|null)??null;saved=Boolean(bookmark.data);evidence=(usable.data??[]) as unknown as Usable[];
    if(o)manager=w.roles.includes('recruiter')&&Boolean((await w.db!.from('memberships').select('id',{head:true,count:'exact'}).eq('user_id',w.user!.id).eq('organisation_id',o.organisation_id).eq('role','recruiter').eq('active',true)).count);
  }
  if(!o)notFound();
  const orgOpen=org?.verified??false;const expired=new Date(o.deadline)<=new Date();const open=o.status==='published'&&!expired&&orgOpen;const left=timeLeft(o.deadline);
  const documentOptions:Option[]=evidence.map(e=>({value:e.id,label:`${e.label}${e.kind==='url'?' (link)':''}`,group:e.journey_records?.title??'Evidence'}));
  const missingEvidence=o.documents.length>0&&!documentOptions.length;
  const closedReason=!orgOpen?'This organisation is under review, so its opportunities are paused.':o.status==='draft'?'This opportunity is a draft and is not visible to candidates.':o.status==='closed'?'The organisation closed this opportunity.':'The application deadline has passed.';
  return <>
    <SectionHeading eyebrow="Opportunity" title={o.title} description={`${o.type} · ${o.location.toLowerCase()===o.work_mode.toLowerCase()?o.work_mode:`${o.location} · ${o.work_mode}`} · ${o.compensation}`} action={<SaveOpportunity id={o.id} saved={saved} disabled={w.demo||manager}/>}/>
    {w.demo&&<div className="notice" role="note">An illustrative example. Nothing here is a real opportunity, and applying is turned off in this preview.</div>}
    {manager&&<div className="notice" role="note">You manage this opportunity{o.status!=='published'?` (status: ${o.status})`:''}. <Link href={`/workspace/employer/opportunities/${o.id}`}>Edit opportunity</Link></div>}
    <div className="page-columns">
      <article className="detail-content">
        {org&&<p className={`org-line${org.verified?'':' unverified'}`}>{org.verified?<BadgeCheck size={16} aria-hidden="true"/>:<ShieldAlert size={16} aria-hidden="true"/>}{org.name}{org.verified?<span className="sr-only"> (verified organisation)</span>:' · under review'}</p>}
        <dl className="facts">
          <div><dt>Applications close</dt><dd>{formatDeadline(o.deadline)}{open&&left?<><br/><small className={new Date(o.deadline).getTime()-Date.now()<3*864e5?'closing-soon':'muted'}>{left}</small></>:null}</dd></div>
          <div><dt>Work mode</dt><dd>{o.work_mode}</dd></div>
          <div><dt>Location</dt><dd>{o.location}</dd></div>
          <div><dt>Academic level</dt><dd>{o.academic_level||'Any'}</dd></div>
          <div><dt>Discipline</dt><dd>{o.discipline||'Any'}</dd></div>
          <div><dt>Compensation</dt><dd>{o.compensation}</dd></div>
        </dl>
        <h2>About this opportunity</h2><p>{o.description}</p>
        {o.responsibilities&&<><h2>Responsibilities</h2><p>{o.responsibilities}</p></>}
        <h2>Eligibility</h2><p>{o.eligibility||'The employer has not published specific eligibility requirements.'}</p>
        <h2>Required documents</h2>{o.documents.length?<ul className="document-list">{o.documents.map(d=><li key={d}>{d}</li>)}</ul>:<p>No documents are required beyond your cover note and the records you choose to share.</p>}
        <h2>How to apply</h2><p>{o.instructions||'Write a cover note that explains your fit with the published requirements, and choose the professional records you consent to share.'}</p>
        <p style={{marginTop:25,fontSize:13}}>The employer remains responsible for eligibility review and recruitment decisions. PROVEN does not rank or screen applicants automatically.</p>
        {o.published_at&&<p className="muted" style={{fontSize:12,marginTop:12}}>Published {new Intl.DateTimeFormat('en-NG',{day:'numeric',month:'short',year:'numeric',timeZone:'Africa/Lagos'}).format(new Date(o.published_at))}{o.updated_at&&new Date(o.updated_at).getTime()-new Date(o.published_at).getTime()>60000?` · last updated ${new Intl.DateTimeFormat('en-NG',{day:'numeric',month:'short',year:'numeric',timeZone:'Africa/Lagos'}).format(new Date(o.updated_at))}`:''}</p>}
      </article>
      <aside>
        {mine?<div className="panel"><div className="panel-header"><h2>You applied</h2></div><div className="panel-body">
          <p style={{fontSize:13}}>Submitted {new Intl.DateTimeFormat('en-NG',{day:'numeric',month:'short',year:'numeric',timeZone:'Africa/Lagos'}).format(new Date(mine.created_at))}. Current stage:</p>
          <p style={{margin:'8px 0 14px'}}><Badge status={mine.stage}/></p>
          {mine.documents?.length>0&&<><p style={{fontSize:12,fontWeight:600}}>Documents you provided</p><ul className="document-list" style={{fontSize:13,marginBottom:14}}>{mine.documents.map(d=><li key={d.name}>{d.name}: {d.label}</li>)}</ul></>}
          <Link className="text-link" href="/workspace/applications">Track or withdraw this application ↗</Link>
        </div></div>
        :manager?<div className="panel"><div className="panel-header"><h2>Applications</h2></div><div className="panel-body"><p className="muted" style={{fontSize:13}}>Applications for this opportunity appear in your recruitment pipeline.</p><Link className="text-link" href="/workspace/employer">Open the employer workspace ↗</Link></div></div>
        :w.demo?<div className="panel"><div className="panel-header"><h2>Make your introduction</h2></div><div className="panel-body"><p className="muted" style={{fontSize:13}}>Applying is available once PROVEN is connected and verified employers publish real opportunities.</p></div></div>
        :!open?<div className="panel"><div className="panel-header"><h2>Applications closed</h2></div><div className="panel-body"><p className="muted" style={{fontSize:13}}>{closedReason}</p><Link className="text-link" href="/workspace/opportunities">Find open opportunities ↗</Link></div></div>
        :missingEvidence?<div className="panel"><div className="panel-header"><h2>Add your documents first</h2></div><div className="panel-body"><p className="muted" style={{fontSize:13}}>This opportunity asks for {o.documents.join(', ')}. Attach {o.documents.length===1?'it':'them'} as evidence on one of your journey records. Files become available here once they pass the security check.</p><Link className="text-link" href="/workspace/journey">Go to my journey ↗</Link></div></div>
        :<ActionForm action={{action:'apply',oid:o.id,records:[],document_names:o.documents}} label="Submit application">
          <h2>Make your introduction</h2>
          <Field label="Why this opportunity?" name="note" type="textarea" minLength={20} maxLength={5000} help="At least 20 characters. Explain your fit with reference to the published requirements."/>
          {o.documents.length>0&&<fieldset className="documents"><legend>Required documents</legend>
            {o.documents.map((d,i)=><SelectField key={d} label={d} name={`doc_${i}`} options={documentOptions} placeholder="Choose from your evidence…"/>)}
            <p className="form-note">The journey record holding each chosen document is shared with the recruitment team, so they can open it.</p>
          </fieldset>}
          {journey.length>0&&<fieldset className="documents"><legend>Records to share (optional)</legend>{journey.map(r=><label className="checkbox-field" key={r.id}><input type="checkbox" name="records" value={r.id}/>{r.title}</label>)}</fieldset>}
          <label className="declaration"><input type="checkbox" name="eligibility_confirmed" required/>I confirm that I meet the published eligibility and that what I share is accurate.</label>
          <p className="muted" style={{fontSize:11}}>Only the records above are shared. Withdrawing your application removes this access. You can apply once.</p>
        </ActionForm>}
      </aside>
    </div>
  </>;
}
