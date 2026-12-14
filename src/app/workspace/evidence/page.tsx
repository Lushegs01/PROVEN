import '@/components/evidence.css';
import Link from 'next/link';
import {workspace} from '@/lib/workspace';
import {SectionHeading,Empty} from '@/components/ui';
import {EVIDENCE_COLUMNS,STATE_TEXT,categoryLabel,evidenceState,formatBytes,formatFor,reviewLabel,type EvidenceRow} from '@/lib/evidence/formats';

/** Everything the student has attached, grouped by the claim it supports. Files open from the claim itself. */
export default async function Evidence(){
  const w=await workspace();
  const rows=w.demo?[]:((await w.db!.from('evidence').select(`${EVIDENCE_COLUMNS},journey_records(title)`).eq('user_id',w.user!.id).is('withdrawn_at',null).order('created_at',{ascending:false}).limit(200)).data||[]) as unknown as (EvidenceRow&{journey_records:{title:string}|null})[];
  const groups=new Map<string,{title:string;items:typeof rows}>();
  for(const e of rows){const g=groups.get(e.record_id)??{title:e.journey_records?.title??'Claim',items:[]};g.items.push(e);groups.set(e.record_id,g)}
  return <><SectionHeading eyebrow="THE SUBSTANCE BEHIND YOUR STORY" title="Evidence library" description="Supporting files and links, each attached to the claim it supports. Open a claim to add, describe, preview or remove its evidence."/>
    {groups.size?[...groups].map(([recordId,g])=><Link className="list-card" key={recordId} href={`/workspace/journey/${recordId}`}>
      <div className="list-card-top"><span>{g.items.length} item{g.items.length===1?'':'s'}</span><span>Private</span></div>
      <h2>{g.title}</h2>
      <ul className="ev-plain">{g.items.map(e=>{const s=evidenceState(e);return <li key={e.id}><strong>{e.label}</strong> · {e.kind==='url'?'Link':`${formatFor(e.mime_type)?.label??e.mime_type} · ${formatBytes(e.size_bytes??0)}`}{categoryLabel(e.category)?` · ${categoryLabel(e.category)}`:''} · <span className={`ev-state ${STATE_TEXT[s].tone}`}>{STATE_TEXT[s].label}</span>{e.review_status!=='not_reviewed'?<> · {reviewLabel(e.review_status)}</>:null}</li>})}</ul>
    </Link>):<Empty title="Bring the proof behind your work" description="Attach documents, photos, videos, audio or links to a journey record. Files stay private and unavailable until they pass a security check." href="/workspace/journey" label="Choose a journey record"/>}
  </>;
}
