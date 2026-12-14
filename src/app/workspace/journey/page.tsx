import Link from 'next/link';
import {Plus,ArrowUpRight,Paperclip} from 'lucide-react';
import {records,workspace} from '@/lib/workspace';
import {Badge,DateLabel,Empty,SectionHeading} from '@/components/ui';
import {evidenceState} from '@/lib/evidence/formats';
import '@/components/evidence.css';

/** "3 attachments · 1 awaiting security check": evidence status at a glance, separate from verification status. */
function evidenceSummary(items:{kind:'file'|'url';upload_status:string;scan_status:string;withdrawn_at:string|null}[]){
  if(!items.length)return null;const states=items.map(evidenceState);
  const waiting=states.filter(s=>s==='awaiting_scan'||s==='uploading').length;const attention=states.filter(s=>['upload_failed','quarantined','rejected','scan_failed'].includes(s)).length;
  return `${items.length} attachment${items.length===1?'':'s'}${waiting?` · ${waiting} awaiting checks`:''}${attention?` · ${attention} need${attention===1?'s':''} attention`:''}`;
}
export default async function Journey(){
  const [rows,w]=await Promise.all([records(),workspace()]);
  const evidence=w.demo?[]:((await w.db!.from('evidence').select('record_id,kind,upload_status,scan_status,withdrawn_at').eq('user_id',w.user!.id).is('withdrawn_at',null).limit(2000)).data??[]) as {record_id:string;kind:'file'|'url';upload_status:string;scan_status:string;withdrawn_at:string|null}[];
  return <><SectionHeading eyebrow="YOUR WORK, OVER TIME" title="My journey" description="The projects, experiences and contributions that are shaping your future." action={<Link className="button small" href="/workspace/journey/new"><Plus size={15}/>Add a record</Link>}/>
    {rows.length?<div style={{maxWidth:900}}>{rows.map(r=>{const summary=evidenceSummary(evidence.filter(e=>e.record_id===r.id));return <Link className="list-card" href={w.demo?'/workspace/journey/new':`/workspace/journey/${r.id}`} key={r.id}><div className="list-card-top"><span>{r.category} · {w.demo?'Illustrative record':r.visibility}</span><DateLabel date={r.start_date}/></div><h2>{r.title}</h2><p>{r.description}</p><div className="list-card-footer"><Badge status={r.status}/>{summary?<span className="ev-count"><Paperclip size={12}/>{summary}</span>:!w.demo&&<span className="ev-count">No evidence yet</span>}<span>{r.organisation_name}</span><ArrowUpRight size={16} style={{marginLeft:'auto'}}/></div></Link>})}</div>
    :<Empty title="Start with something you’ve done" description="A project, placement, volunteer contribution or course. Every step is part of your professional story." href="/workspace/journey/new" label="Create your first record"/>}</>;
}
