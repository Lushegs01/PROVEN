import Link from 'next/link';
import {workspace} from '@/lib/workspace';
import {SectionHeading,Empty,DateLabel,Badge} from '@/components/ui';
import {SimpleAction} from '@/components/forms';

type Row={id:string;stage:string;created_at:string;cover_note:string;opportunity_id:string;documents:{name:string;label:string}[];opportunities:{title:string}|null};

export default async function Applications(){
  const w=await workspace();
  const rows=(w.demo?[]:(await w.db!.from('applications').select('id,stage,created_at,cover_note,opportunity_id,documents,opportunities(title)').eq('user_id',w.user!.id).order('created_at',{ascending:false}).limit(50)).data||[]) as unknown as Row[];
  return <>
    <SectionHeading eyebrow="KEEP YOUR NEXT CHAPTER IN VIEW" title="Applications" description="Track your applications and updates from employers."/>
    {rows.length?rows.map(a=><article className="list-card" key={a.id}>
      <div className="list-card-top"><Badge status={a.stage}/><span>Applied <DateLabel date={a.created_at}/></span></div>
      <h2><Link href={`/workspace/opportunities/${a.opportunity_id}`}>{a.opportunities?.title??'Opportunity'}</Link></h2>
      <p>{a.cover_note}</p>
      {a.documents?.length>0&&<p style={{marginTop:10,fontSize:13}}>Documents provided: {a.documents.map(d=>`${d.name} (${d.label})`).join(', ')}</p>}
      <div className="toolbar">{!['Withdrawn','Rejected','Hired'].includes(a.stage)&&<SimpleAction payload={{action:'stage',aid:a.id,next_stage:'Withdrawn',reason:'Withdrawn by the applicant'}} label="Withdraw application" confirm="Withdraw this application and revoke recruitment access to the records and documents you shared?"/>}</div>
    </article>):<Empty title="Your applications will appear here" description="Find an opportunity that fits your ambitions, then share the work that supports your application." href="/workspace/opportunities" label="Explore opportunities"/>}
  </>;
}
