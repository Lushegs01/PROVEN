import Link from 'next/link';
import {notFound} from 'next/navigation';
import {workspace} from '@/lib/workspace';
import {SectionHeading,Badge,DateLabel,Empty} from '@/components/ui';
import {ActionForm,Field} from '@/components/forms';
import {EvidenceViewer} from '@/components/evidence';
import {loadRecordEvidence} from '@/lib/evidence/load';

type Decision={id:string;decision:string;method:string;rationale:string;created_at:string;record_revision:number;evidence_ids:string[]};
const verdictText:Record<string,string>={approved:'Claim approved',rejected:'Claim rejected',more_information:'More information or additional evidence requested'};

/** The assigned verifier's view of one request: the claim, its evidence (with per-item review), history and the decision form. */
export default async function ReviewRequest({params}:{params:Promise<{id:string}>}){
  const {id}=await params;const w=await workspace();if(w.demo)notFound();
  if(!w.roles.includes('verifier'))return <><SectionHeading title="Review a claim"/><Empty title="Verifier access required" description="Only the verifier assigned to a request can open it."/></>;
  const {data:request}=await w.db!.from('verification_requests').select('id,record_id,status,created_at,record_revision,evidence_ids,assigned_to,organisation_id,journey_records(title,category,description,contribution,start_date,end_date,organisation_name,status,revision,reassessment_required)').eq('id',id).maybeSingle();
  if(!request||request.assigned_to!==w.user!.id)notFound();
  const record=request.journey_records as unknown as {title:string;category:string;description:string;contribution:string;start_date:string;end_date:string|null;organisation_name:string;status:string;revision:number;reassessment_required:boolean};
  const [{rows,reviews},{data:decisions}]=await Promise.all([loadRecordEvidence(w.db!,request.record_id),w.db!.from('verification_decisions').select('id,decision,method,rationale,created_at,record_revision,evidence_ids').eq('request_id',id).order('created_at',{ascending:false})]);
  const snapshot=new Set(request.evidence_ids as string[]);
  const addedAfter=rows.filter(r=>!snapshot.has(r.id)&&!r.withdrawn_at).map(r=>r.id);
  const open=['pending','more_information'].includes(request.status);
  const stale=record.revision!==request.record_revision;
  return <>
    <SectionHeading eyebrow={`VERIFICATION REQUEST · ${request.status.replace('_',' ').toUpperCase()}`} title={record.title} description={`${record.category} · ${record.organisation_name||'Independent work'}`} action={<Link className="button secondary small" href="/workspace/console">All assigned reviews</Link>}/>
    <div className="page-columns"><div>
      <article className="detail-content">
        <Badge status={record.status}/>
        <p><DateLabel date={record.start_date}/> — {record.end_date?<DateLabel date={record.end_date}/>:'Ongoing'} · requested <DateLabel date={request.created_at}/> · claim revision {request.record_revision}</p>
        {stale&&<p className="ev-notice">The claim was edited after this request (now revision {record.revision}). A new review is required; this request can no longer be decided.</p>}
        <h2>The claim</h2><p>{record.description}</p>
        <h2>Personal contribution</h2><p>{record.contribution}</p>
        <section className="ev-section"><h2>Supporting evidence</h2>
          <p className="muted">Each item is shown only for this claim. Files have passed upload, integrity and security checks; that says nothing about their authenticity. Recording an evidence review informs the student but does not decide the claim.</p>
          <EvidenceViewer rows={rows} reviews={reviews} addedAfter={addedAfter} reviewable={open&&!stale}/>
        </section>
      </article>
    </div>
    <aside>
      {open&&!stale?<ActionForm action={{action:'decide',request:id}} label="Record decision">
        <h2>Decision</h2>
        <label className="field">Decision<select name="verdict"><option value="more_information">Request more information or additional evidence</option><option value="approved">Approve claim</option><option value="rejected">Reject claim</option></select></label>
        <Field label="Review method" name="review_method" placeholder="e.g. confirmed with the organisation’s HR register"/>
        <Field label="Decision rationale" name="reason" type="textarea" help="Explain what you checked and why. The student sees this, and it is kept in the decision history with the evidence it covered."/>
      </ActionForm>:<div className="panel"><div className="panel-body"><p className="muted">This request is {request.status.replace('_',' ')}; no further decision can be recorded here.</p></div></div>}
      <div className="panel" style={{marginTop:22}}><div className="panel-header"><h2>Decision history</h2></div><div className="panel-body">
        {decisions?.length?(decisions as Decision[]).map(d=><div className="tip" key={d.id} style={{marginBottom:12}}><strong>{verdictText[d.decision]??d.decision} · <DateLabel date={d.created_at}/></strong>{d.rationale}<p className="muted" style={{fontSize:11,marginTop:6}}>Method: {d.method} · revision {d.record_revision} · covered {d.evidence_ids.length} evidence item(s)</p></div>):<p className="muted">No decision yet.</p>}
      </div></div>
    </aside></div>
  </>;
}
