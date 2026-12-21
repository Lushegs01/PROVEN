import {ActionForm,Field,SelectField,DateTimeField,type Option} from '@/components/forms';
import {academicLevels,MAX_DOCUMENTS,opportunityTypes,workModes,type OpportunityRow} from '@/lib/opportunities';

const options=(list:readonly string[])=>list.map(v=>({value:v,label:v}));

/** Create (with an organisation choice) or edit a posting. Required documents are read-only once someone has applied. */
export function OpportunityForm({organisations,existing,documentsLocked=false,orgEmpty}:{organisations?:Option[];existing?:OpportunityRow;documentsLocked?:boolean;orgEmpty?:string}){
  const editing=Boolean(existing);
  return <ActionForm endpoint="/api/organisation" action={editing?{action:'opportunity_update',id:existing!.id}:{action:'opportunity'}} label={editing?'Save changes':'Save opportunity'}>
    {!editing&&<h2>Create an opportunity</h2>}
    {!editing&&<SelectField label="Organisation" name="organisation_id" options={organisations??[]} placeholder="Choose your organisation…" empty={orgEmpty}/>}
    <Field label="Title" name="title" minLength={3} maxLength={180} defaultValue={existing?.title}/>
    <SelectField label="Type" name="type" options={options(opportunityTypes)} defaultValue={existing?.type??'Internship'}/>
    <Field label="Description" name="description" type="textarea" minLength={20} maxLength={10000} defaultValue={existing?.description} help="At least 20 characters. What the opportunity is and what the person will gain."/>
    <Field label="Responsibilities" name="responsibilities" type="textarea" required={false} maxLength={10000} defaultValue={existing?.responsibilities} help="Optional. What the person will do day to day."/>
    <Field label="Eligibility" name="eligibility" type="textarea" minLength={10} maxLength={5000} defaultValue={existing?.eligibility} help="At least 10 characters. Applicants confirm they meet it; you remain responsible for checking."/>
    <SelectField label="Academic level" name="academic_level" options={[{value:'',label:'Any level'},...options(academicLevels)]} required={false} defaultValue={existing?.academic_level??''}/>
    <Field label="Discipline" name="discipline" required={false} maxLength={120} defaultValue={existing?.discipline} placeholder="e.g. Engineering, or leave blank for any"/>
    <Field label="Location" name="location" minLength={2} maxLength={120} defaultValue={existing?.location}/>
    <SelectField label="Work mode" name="work_mode" options={options(workModes)} defaultValue={existing?.work_mode??'Onsite'}/>
    <Field label="Compensation" name="compensation" minLength={2} maxLength={200} defaultValue={existing?.compensation} placeholder="e.g. ₦150,000 / month, or Not disclosed"/>
    <DateTimeField label="Application deadline" name="deadline" defaultDaysAhead={editing?undefined:30} defaultValue={existing?.deadline} futureOnly={!editing}/>
    {documentsLocked
      ?<div className="field">Required documents<ul className="document-list" style={{margin:'6px 0'}}>{existing!.documents.length?existing!.documents.map(d=><li key={d}>{d}</li>):<li>None</li>}</ul><small>People have already applied, so this list is fixed.</small><textarea name="documents" defaultValue={existing!.documents.join('\n')} hidden readOnly aria-hidden="true"/></div>
      :<Field label="Required documents" name="documents" type="textarea" required={false} maxLength={2000} defaultValue={existing?.documents.join('\n')} placeholder={'CV\nSIWES placement letter'} help={`Optional. One per line, at most ${MAX_DOCUMENTS}. Applicants attach one of their checked evidence items for each. The list is fixed once someone applies.`}/>}
    <Field label="Application instructions" name="instructions" type="textarea" required={false} maxLength={5000} defaultValue={existing?.instructions} help="Optional. Anything applicants should cover in their note."/>
    <SelectField label="Status" name="status" options={editing?[{value:'draft',label:'Draft: only your team can see it'},{value:'published',label:'Published: open to applicants'},{value:'closed',label:'Closed: no new applications'}]:[{value:'published',label:'Publish now'},{value:'draft',label:'Save as a draft'}]} defaultValue={existing?.status??'published'} help="Publishing needs a deadline in the future."/>
  </ActionForm>;
}
