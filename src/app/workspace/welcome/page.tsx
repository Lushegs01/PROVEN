import Link from 'next/link';
import {redirect} from 'next/navigation';
import {workspace} from '@/lib/workspace';
import {SectionHeading} from '@/components/ui';
import {ActionForm,Field,SelectField,SimpleAction} from '@/components/forms';
import {AddEducation,EducationList,loadEducation} from '@/components/education';
import {setupSteps} from '@/lib/onboarding';

export const metadata={title:'Set up your Passport'};

const visibilityOptions=[{value:'private',label:'Private — only me'},{value:'shared',label:'Shared — selected recipients'},{value:'public',label:'Public — anyone with my profile URL'}];
const statusOptions=['Student','Graduate','Professional','Transferring'].map(v=>({value:v,label:v}));

export default async function Welcome(){
  const w=await workspace();if(w.demo)redirect('/workspace');
  const [{affiliations,verifiers},{count:records}]=await Promise.all([loadEducation(w.db!,w.user!.id),
    w.db!.from('journey_records').select('id',{count:'exact',head:true}).eq('user_id',w.user!.id)]);
  const p=w.profile as Record<string,unknown>;
  const steps=setupSteps({profile:p,education:affiliations.length,records:records??0});
  const status=String(p.academic_status||'Student');
  return <>
    <SectionHeading eyebrow="WELCOME TO PROVEN" title="Set up your Passport" description="A few minutes now makes every application easier. You can change all of this later."
      action={p.onboarded_at?<Link className="button secondary small" href="/workspace">Back to overview</Link>:<SimpleAction payload={{action:'onboarding_dismiss'}} label="Skip setup"/>}/>
    <p className="muted" style={{marginBottom:24,fontSize:13}} role="status">{steps.filter(s=>s.done).length} of {steps.length} steps done{p.onboarded_at?' · setup finished':''}</p>
    <ol className="setup-steps" style={{listStyle:'none',padding:0}}>
      <li className="setup-step" data-done={steps[0].done}><span className="setup-step-number" aria-hidden="true">1</span><div>
        <h2>About you</h2><p>How you appear to verifiers and employers.</p>
        <ActionForm action={{action:'onboarding_profile'}} label="Save">
          <Field label="Full name" name="full_name" defaultValue={String(p.full_name||'')} autoComplete="name" maxLength={120}/>
          <Field label="Professional headline" name="headline" required={false} defaultValue={String(p.headline||'')} placeholder="e.g. Computer Science student building data tools" maxLength={160}/>
          <div className="form-grid">
            <Field label="Location" name="location" required={false} defaultValue={String(p.location||'')} placeholder="Lagos, Nigeria" maxLength={120}/>
            <SelectField label="Status" name="academic_status" options={statusOptions} defaultValue={statusOptions.some(o=>o.value===status)?status:'Student'}/>
          </div>
        </ActionForm>
      </div></li>
      <li className="setup-step" data-done={steps[1].done}><span className="setup-step-number" aria-hidden="true">2</span><div>
        <h2>Education</h2><p>Add where you study or studied. Your institution can confirm it once it is on PROVEN.</p>
        <div className="panel" style={{marginBottom:16}}><div className="panel-body"><EducationList affiliations={affiliations} verifiers={verifiers} empty="No education added yet."/></div></div>
        <AddEducation title="Add an institution"/>
      </div></li>
      <li className="setup-step" data-done={steps[2].done}><span className="setup-step-number" aria-hidden="true">3</span><div>
        <h2>Your first record</h2><p>A project, internship, SIWES placement, course or award. Records are what verifiers confirm and employers see.</p>
        {records?<p style={{fontSize:13}}>You have {records} record{records===1?'':'s'}. <Link className="text-link" href="/workspace/journey">View your journey</Link></p>
          :<Link className="button small" href="/workspace/journey/new">Add a record</Link>}
      </div></li>
      <li className="setup-step" data-done={steps[3].done}><span className="setup-step-number" aria-hidden="true">4</span><div>
        <h2>Who can see your profile</h2><p>Private is the safe default. Records you share by link stay visible to that link either way.</p>
        <ActionForm action={{action:'onboarding_finish'}} label="Finish setup" redirect="/workspace">
          <SelectField label="Profile visibility" name="visibility" options={visibilityOptions} defaultValue={String(p.visibility||'private')}/>
          <label className="checkbox-field"><input type="checkbox" name="discoverable" defaultChecked={Boolean(p.discoverable)}/>Allow authorised recruiters to discover my professional introduction</label>
        </ActionForm>
      </div></li>
    </ol>
  </>;
}
