import '@/components/evidence.css';
import Link from 'next/link';
import {workspace} from '@/lib/workspace';
import {SectionHeading,Empty,Badge,DateLabel} from '@/components/ui';
import {statusDescriptions,statuses} from '@/lib/domain';
import {reviewLabel} from '@/lib/evidence/formats';

type Decision={id:string;decision:string;rationale:string;method:string;actor_id:string;created_at:string;evidence_ids:string[]|null};
type Feedback={id:string;outcome:string;note:string;created_at:string;evidence:{label:string}|null};
const requestText:Record<string,string>={pending:'Awaiting review',more_information:'More information or evidence requested',approved:'Approved',rejected:'Not approved',cancelled:'Cancelled (claim edited)'};
const verdictText:Record<string,string>={approved:'Approved',rejected:'Not approved',more_information:'More information or additional evidence requested'};

export default async function Verification(){
  const w=await workspace();
  const rows=w.demo?[]:(await w.db!.from('verification_requests').select('id,record_id,status,created_at,record_revision,evidence_ids,journey_records(title,reassessment_required),verification_decisions(id,decision,rationale,method,actor_id,created_at,evidence_ids),evidence_reviews(id,outcome,note,created_at,evidence(label))').eq('requester_id',w.user!.id).order('created_at',{ascending:false}).limit(50)).data||[];
  return <><SectionHeading eyebrow="TRUST HAS A SOURCE" title="Verification" description="Independent reviews of specific claims. Always attributable, always separate from your own account of the work and from the evidence you attach."/>
    <div className="page-columns"><div>{rows.length?rows.map(v=>{
      const record=v.journey_records as unknown as {title:string;reassessment_required:boolean}|null;
      const decisions=[...(v.verification_decisions as Decision[]??[])].sort((a,b)=>b.created_at.localeCompare(a.created_at));
      const feedback=[...(v.evidence_reviews as unknown as Feedback[]??[])].sort((a,b)=>b.created_at.localeCompare(a.created_at));
      return <article className="list-card" key={v.id}>
        <div className="list-card-top"><span>{requestText[v.status]??v.status}</span><DateLabel date={v.created_at}/></div>
        <h2><Link href={`/workspace/journey/${v.record_id}`}>{record?.title}</Link></h2>
        <p>Claim revision {v.record_revision} · {(v.evidence_ids as string[]).length} evidence item(s) submitted with the request</p>
        {record?.reassessment_required&&v.status==='approved'&&<p className="ev-notice">The evidence changed after this decision, so it covers the earlier evidence only. Request a new review to cover the current evidence.</p>}
        {decisions.map(d=><div className="tip" key={d.id}><strong>{verdictText[d.decision]??d.decision} · <DateLabel date={d.created_at}/></strong>{d.rationale}<p style={{fontSize:11}}>Method: {d.method} · covered {(d.evidence_ids??[]).length} evidence item(s)</p></div>)}
        {feedback.length>0&&<div style={{marginTop:10}}><p className="eyebrow" style={{marginBottom:6}}>EVIDENCE FEEDBACK</p>{feedback.map(f=><div className="tip" key={f.id}><strong>{f.evidence?.label??'Evidence'} · {reviewLabel(f.outcome)}</strong>{f.note}</div>)}</div>}
        {['more_information'].includes(v.status)&&<p style={{marginTop:10}}><Link className="button secondary small" href={`/workspace/journey/${v.record_id}`}>Add evidence or update the claim ↗</Link></p>}
      </article>}):<Empty title="Your work, independently reviewed" description="Add evidence to a journey record, then choose an eligible organisation and assigned verifier. No paid verification badges." href="/workspace/journey" label="Choose a record"/>}</div>
    <aside className="panel"><div className="panel-header"><h2>What each status means</h2></div><div className="panel-body">{statuses.map(s=><div key={s} style={{marginBottom:20}}><Badge status={s}/><p className="muted" style={{fontSize:10,marginTop:7}}>{statusDescriptions[s]}</p></div>)}
      <p className="muted" style={{fontSize:10}}>Evidence states (ready for review, awaiting security check, reviewed) describe the files you attached. Only a reviewer’s decision verifies a claim.</p></div></aside></div></>;
}
