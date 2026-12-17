import {workspace} from '@/lib/workspace';
import {SectionHeading,Empty,DateLabel} from '@/components/ui';
import {ActionForm,Field,SelectField,RubricBuilder} from '@/components/forms';

type Submission={id:string;submission_url:string;notes:string;created_at:string;assigned_to:string|null;user_id:string;assessment_versions:{version:number;assessments:{title:string;organisation_id:string}|null}|null};
const titleOf=(s:Submission)=>`${s.assessment_versions?.assessments?.title??'Assessment'} (version ${s.assessment_versions?.version??1})`;

export default async function Assessor(){
  const w=await workspace();
  if(!w.demo&&!w.roles.includes('assessor'))return <><SectionHeading title="Assessment provider"/><Empty title="Assessor authority required" description="Only authorised provider memberships can create assessments or evaluate assigned submissions."/></>;
  const select='id,submission_url,notes,created_at,assigned_to,user_id,assessment_versions(version,assessments(title,organisation_id))';
  const [mine,unassigned,memberships]=w.demo?[[],[],[]]:await Promise.all([
    w.db!.from('assessment_submissions').select(select).eq('assigned_to',w.user!.id).order('created_at').limit(50).then(r=>(r.data??[]) as unknown as Submission[]),
    w.db!.from('assessment_submissions').select(select).is('assigned_to',null).order('created_at').limit(100).then(r=>(r.data??[]) as unknown as Submission[]),
    w.db!.from('memberships').select('organisation_id,organisations(name,status)').eq('user_id',w.user!.id).eq('role','assessor').eq('active',true).then(r=>(r.data??[]) as unknown as {organisation_id:string;organisations:{name:string;status:string}|null}[]),
  ]);
  const orgs=memberships.filter(m=>m.organisations?.status==='verified').map(m=>({value:m.organisation_id,label:m.organisations!.name}));
  // Assessors of each provider; a submission can't go to the person who made it (assign_assessor).
  const staff=new Map<string,{user_id:string;full_name:string}[]>();
  for(const o of orgs){const {data}=await w.db!.rpc('organisation_staff',{org:o.value,wanted_role:'assessor'});staff.set(o.value,(data??[]) as {user_id:string;full_name:string}[])}
  const orgName=new Map(orgs.map(o=>[o.value,o.label]));
  const queue=unassigned.filter(s=>s.user_id!==w.user?.id&&staff.has(s.assessment_versions?.assessments?.organisation_id??''));
  const assessorOptions=(s:Submission)=>(staff.get(s.assessment_versions?.assessments?.organisation_id??'')??[]).filter(p=>p.user_id!==s.user_id).map(p=>({value:p.user_id,label:p.user_id===w.user?.id?`${p.full_name||'Unnamed'} (you)`:p.full_name||'Unnamed assessor'}));
  return <>
    <SectionHeading eyebrow="DEFINED PROCESS. ACCOUNTABLE EVALUATION." title="Assessment provider" description="Create versioned assessments and evaluate only work assigned to you."/>
    <ActionForm endpoint="/api/organisation" action={{action:'assessment'}} label="Publish assessment">
      <h2>Create an assessment</h2>
      <SelectField label="Assessment provider" name="organisation_id" options={orgs} placeholder="Choose your organisation…" empty={w.demo?'Connect Supabase to publish assessments.':'Your assessor membership is not in a verified organisation yet.'}/>
      <Field label="Assessment title" name="title" minLength={3}/>
      <SelectField label="Format" name="kind" options={[{value:'practical',label:'Practical assignment'},{value:'quiz',label:'Quiz'},{value:'portfolio',label:'Portfolio review'}]} defaultValue="practical"/>
      <Field label="Instructions" name="instructions" type="textarea" minLength={20} help="At least 20 characters. Candidates see these before they submit."/>
      <RubricBuilder/>
    </ActionForm>
    <h2 style={{fontSize:23,margin:'30px 0 20px'}}>Assigned to you</h2>
    {mine.length?mine.map(s=><article className="list-card" key={s.id}>
      <div className="list-card-top"><span>Submitted <DateLabel date={s.created_at}/></span></div>
      <h2>{titleOf(s)}</h2>
      <a className="text-link" href={s.submission_url} target="_blank" rel="noreferrer">Inspect submitted work ↗</a>
      <p style={{margin:'15px 0'}}>{s.notes}</p>
      <ActionForm action={{action:'evaluate',sid:s.id}} label="Record evaluation"><Field label="Score (0–100)" name="result_score" type="number" min={0} max={100}/><Field label="Feedback against rubric" name="result_feedback" type="textarea" minLength={10} help="At least 10 characters. The candidate sees this feedback."/></ActionForm>
    </article>):<Empty title="No assigned submissions" description="Submissions assigned to you within your verified organisation appear here. Self-assessment is prohibited."/>}
    <h2 style={{fontSize:23,margin:'30px 0 20px'}}>Waiting for an assessor ({queue.length})</h2>
    {queue.length?queue.map(s=><article className="list-card" key={s.id}>
      <div className="list-card-top"><span>{orgName.get(s.assessment_versions?.assessments?.organisation_id??'')}</span><span>Submitted <DateLabel date={s.created_at}/></span></div>
      <h2>{titleOf(s)}</h2>
      <ActionForm endpoint="/api/organisation" action={{action:'assign_assessor',submission_id:s.id}} label="Assign assessor"><SelectField label="Assessor" name="assessor_id" options={assessorOptions(s)} placeholder="Choose an assessor…" empty="No other assessor in this organisation can take this submission."/></ActionForm>
    </article>):<p className="muted">No submissions are waiting for an assessor.</p>}
  </>;
}
