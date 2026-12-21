import Link from 'next/link';
import {notFound} from 'next/navigation';
import {workspace} from '@/lib/workspace';
import {SectionHeading,Empty} from '@/components/ui';
import {formatDeadline,type OpportunityRow} from '@/lib/opportunities';
import {OpportunityForm} from '../../opportunity-form';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Edit a posting. Row-level security lets only recruiters of its (verified) organisation change it. */
export default async function EditOpportunity({params}:{params:Promise<{id:string}>}){
  const w=await workspace();const {id}=await params;
  if(w.demo||!w.roles.includes('recruiter'))return <><SectionHeading title="Edit opportunity"/><Empty title="Recruiter access required" description="Only recruiters of a verified organisation can edit its opportunities."/></>;
  if(!uuid.test(id))notFound();
  const {data,error}=await w.db!.from('opportunities').select('*,applications(count)').eq('id',id).maybeSingle();if(error)throw error;
  if(!data)notFound();
  const o=data as unknown as OpportunityRow&{applications:{count:number}[]};
  const {count}=await w.db!.from('memberships').select('id',{head:true,count:'exact'}).eq('user_id',w.user!.id).eq('organisation_id',o.organisation_id).eq('role','recruiter').eq('active',true);
  if(!count)return <><SectionHeading title="Edit opportunity"/><Empty title="Not your organisation’s opportunity" description="You can edit opportunities only for organisations you recruit for." href="/workspace/employer" label="Back to the employer workspace"/></>;
  const applied=o.applications?.[0]?.count??0;
  return <>
    <SectionHeading eyebrow={`EDIT · ${o.status.toUpperCase()}`} title={o.title} description={`Closes ${formatDeadline(o.deadline)} · ${applied} application${applied===1?'':'s'}`} action={<Link className="button secondary small" href={`/workspace/opportunities/${o.id}`}>Candidate view</Link>}/>
    {applied>0&&<div className="notice" role="note">People have applied, so the required documents are fixed. Changes to the other details are shown to applicants with a “last updated” date.</div>}
    <div style={{maxWidth:760}}><OpportunityForm existing={o} documentsLocked={applied>0}/></div>
  </>;
}
