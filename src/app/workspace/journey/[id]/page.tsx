import Link from 'next/link';
import {notFound} from 'next/navigation';
import {AlertTriangle} from 'lucide-react';
import {workspace,RecordRow} from '@/lib/workspace';
import {SectionHeading,Badge,DateLabel} from '@/components/ui';
import {ActionForm,Field,PairSelect,SelectField,SimpleAction} from '@/components/forms';
import {categories} from '@/lib/domain';
import {EvidenceManager,EvidenceViewer} from '@/components/evidence';
import {loadEvidenceLimits,loadRecordEvidence} from '@/lib/evidence/load';
import {evidenceState} from '@/lib/evidence/formats';

type Verifier={organisation_id:string;organisation_name:string;verifier_id:string;verifier_name:string};
type Request={id:string;status:string;created_at:string;evidence_ids:string[];assigned_to:string|null;record_revision:number};

export default async function RecordDetail({params}:{params:Promise<{id:string}>}){
  const {id}=await params;const w=await workspace();if(w.demo)notFound();
  const {data}=await w.db!.from('journey_records').select('*').eq('id',id).single();if(!data)notFound();
  const r=data as RecordRow&{revision:number;reassessment_required:boolean;user_id:string};
  const owner=r.user_id===w.user!.id;
  const [{rows,reviews},{data:history},{data:linked},limits,{data:requests},{data:skillList},{data:verifierRows}]=await Promise.all([
    loadRecordEvidence(w.db!,id),
    w.db!.from('record_revisions').select('id,revision,created_at').eq('record_id',id).order('revision',{ascending:false}),
    w.db!.from('record_skills').select('skills(name)').eq('record_id',id),
    loadEvidenceLimits(w.db!),
    w.db!.from('verification_requests').select('id,status,created_at,evidence_ids,assigned_to,record_revision').eq('record_id',id).order('created_at',{ascending:false}).limit(20),
    owner?w.db!.from('skills').select('id,name').order('name'):Promise.resolve({data:[] as {id:string;name:string}[]}),
    owner?w.db!.rpc('verifier_directory'):Promise.resolve({data:[] as Verifier[]}),
  ]);
  const verifiers=((verifierRows??[]) as Verifier[]).map(v=>({value:`${v.organisation_id}|${v.verifier_id}`,label:v.verifier_name||'Unnamed verifier',group:v.organisation_name}));
  const reviewed=['Verified','Rejected','Pending verification'].includes(r.status);
  const reqs=(requests??[]) as Request[];
  const open=reqs.find(q=>['pending','more_information'].includes(q.status));
  const assignedToMe=reqs.find(q=>q.assigned_to===w.user!.id&&q.status!=='cancelled');
  const skillNames=(linked??[]).map(l=>(l.skills as unknown as {name?:string}|null)?.name).filter(Boolean) as string[];
  const active=rows.filter(e=>!e.withdrawn_at);
  const unready=active.filter(e=>e.kind==='file'&&evidenceState(e)!=='available').length;
  const ready=active.filter(e=>evidenceState(e)==='available').length;
  const lockedNotice=open?'A review is in progress. The reviewer sees evidence you add now, marked as added after the request.'
    :['Verified','Rejected'].includes(r.status)?'This claim has a review decision. Adding or removing evidence flags the decision for reassessment; it will no longer be presented as covering the current evidence.':undefined;
  return <>
    <SectionHeading eyebrow={r.category.toUpperCase()} title={r.title} description={`${r.organisation_name||'Independent work'} · ${r.visibility}`}/>
    <div className="page-columns"><div>
      <article className="detail-content">
        <Badge status={r.status}/>
        {r.reassessment_required&&<p className="ev-notice"><AlertTriangle size={14}/>The evidence changed after the last review decision. That decision covers the earlier evidence only; request a new review to cover the current evidence.</p>}
        <p><DateLabel date={r.start_date}/> — {r.end_date?<DateLabel date={r.end_date}/>:'Ongoing'}</p>
        <h2>The work</h2><p>{r.description}</p>
        <h2>Personal contribution</h2><p>{r.contribution}</p>
        {owner
          ?<EvidenceManager recordId={id} initial={rows} limits={limits} reviews={reviews} lockedNotice={lockedNotice}/>
          :<section className="ev-section"><h2>Supporting evidence</h2><p className="muted">Files open through short-lived private links. Evidence supports the claim; it is not itself a verification.</p>
            {assignedToMe&&<p className="toolbar"><Link className="button secondary small" href={`/workspace/console/review/${assignedToMe.id}`}>Open in the review workspace ↗</Link></p>}
            <EvidenceViewer rows={rows} reviews={reviews}/></section>}
        <h2>Related skills</h2><div className="timeline-tags">{skillNames.length?skillNames.map(n=><span className="chip" key={n}>{n}</span>):<span className="muted">None linked yet.</span>}</div>
        <h2>Revision history</h2><p>Current revision: {r.revision}. {history?.length||0} prior revisions retained. Changing reviewed content requires a new verification.</p>
        {owner&&<div className="toolbar"><SimpleAction payload={{action:'archive',id}} label="Archive record" confirm="Archive this record? Historical decisions and revisions will be retained."/></div>}
      </article>
      {owner&&<div style={{marginTop:22}}><ActionForm endpoint={`/api/records/${id}`} method="PATCH" label="Save changes"><h2>Edit record</h2><Field label="Title" name="title" defaultValue={r.title}/><div className="form-grid"><SelectField label="Category" name="category" options={categories.map(c=>({value:c,label:c}))} defaultValue={r.category}/><Field label="Organisation" name="organisation_name" required={false} maxLength={180} defaultValue={r.organisation_name} help="Leave blank for independent work."/><Field label="Start date" name="start_date" type="date" defaultValue={r.start_date}/><Field label="End date" name="end_date" type="date" required={false} defaultValue={r.end_date||''} help="Leave blank if ongoing."/></div><SelectField label="Who can see this record" name="visibility" options={[{value:'private',label:'Private — only me'},{value:'shared',label:'Shared — people I send a share link'},{value:'public',label:'Public — on my public profile'}]} defaultValue={r.visibility}/><Field label="Description" name="description" type="textarea" defaultValue={r.description}/><Field label="Your contribution" name="contribution" type="textarea" defaultValue={r.contribution}/>{reviewed?<><p className="form-warning" role="note"><AlertTriangle size={14}/> This record is <strong>{r.status}</strong>. Changing the title, category, organisation, dates, description or contribution creates a new revision: {r.status==='Pending verification'?'the open review is cancelled':`it will no longer show as ${r.status}`} and needs a new review. Evidence stays attached.</p><label className="checkbox-field"><input type="checkbox" name="acknowledge_review_loss"/>I understand{r.status==='Pending verification'?' the open review will be cancelled':` this removes the ${r.status} status`} if I change the content</label></>:<p className="muted" style={{fontSize:11}}>Changing the title, category, organisation, dates, description or contribution creates a new revision and cancels any open review. Visibility changes don’t. Evidence stays attached.</p>}</ActionForm></div>}
    </div>
    {owner&&<aside>
      {open?<div className="panel"><div className="panel-header"><h2>Review in progress</h2></div><div className="panel-body"><p className="muted" style={{fontSize:12}}>A verifier is reviewing revision {open.record_revision}, requested <DateLabel date={open.created_at}/>. You can request another review once they decide.</p></div></div>:<ActionForm action={{action:'verify',rid:id}} label="Request verification">
        <h2>Ask a trusted source</h2>
        <p className="muted" style={{fontSize:11,marginBottom:12}}>Choose someone at a verified organisation who can confirm this work. They see this claim and the evidence that has passed its checks.</p>
        <p className="muted" style={{fontSize:11,marginBottom:20}}>{ready} evidence item{ready===1?'':'s'} ready for review{unready?` · ${unready} still uploading, being checked, or needing attention (finish or remove ${unready===1?'it':'them'} first)`:''}.</p>
        <PairSelect label="Verifier" names={['org','verifier']} options={verifiers} placeholder="Choose an organisation and verifier…" help="Grouped by organisation." empty="No verified organisation has a verifier yet. Ask your institution or employer to register on PROVEN."/>
      </ActionForm>}
      {reqs.length>0&&<div className="panel" style={{marginTop:22}}><div className="panel-header"><h2>Review history</h2></div><div className="panel-body">{reqs.map(q=><p key={q.id} style={{fontSize:12,marginBottom:10}}><strong>{q.status.replace('_',' ')}</strong> · <DateLabel date={q.created_at}/> · revision {q.record_revision} · {q.evidence_ids.length} evidence item(s) at request</p>)}<Link className="text-link" href="/workspace/verification">Decisions and feedback ↗</Link></div></div>}
      <div style={{marginTop:22}}><ActionForm endpoint={`/api/records/${id}/skills`} label="Link skill"><h2>Connect a skill</h2><SelectField label="Skill" name="skill_id" options={(skillList??[]).filter(s=>!skillNames.includes(s.name)).map(s=>({value:s.id,label:s.name}))} placeholder="Choose a skill…" empty="Every skill is already linked to this record."/><p className="muted" style={{fontSize:10}}>Linking a skill does not establish assessed competency.</p></ActionForm></div>
    </aside>}
    </div>
  </>;
}
