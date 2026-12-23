import type {SupabaseClient} from '@supabase/supabase-js';
import {Badge,DateLabel} from '@/components/ui';
import {ActionForm,Field,PairSelect,SimpleAction,type Option} from '@/components/forms';

export type Affiliation={id:string;institution_name:string;programme:string;start_date:string;end_date:string|null;status:string;
  organisation_id:string|null;requested_at:string|null;decided_at:string|null;decision_note:string|null};
type Verifier={organisation_id:string;organisation_name:string;verifier_id:string;verifier_name:string|null};

/** The signed-in person's education entries, newest first, and the institution verifiers they can ask. */
export async function loadEducation(db:SupabaseClient,userId:string){
  const [{data:rows},{data:people}]=await Promise.all([
    db.from('affiliations').select('id,institution_name,programme,start_date,end_date,status,organisation_id,requested_at,decided_at,decision_note').eq('user_id',userId).order('start_date',{ascending:false}),
    db.rpc('institution_verifier_directory')]);
  const verifiers:Option[]=((people??[]) as Verifier[]).map(v=>({value:`${v.organisation_id}|${v.verifier_id}`,label:v.verifier_name||'Unnamed verifier',group:v.organisation_name}));
  return {affiliations:(rows??[]) as Affiliation[],verifiers};
}

const period=(a:Pick<Affiliation,'start_date'|'end_date'>)=>{const f=(d:string)=>new Date(`${d}T00:00:00Z`).toLocaleDateString('en-NG',{month:'short',year:'numeric',timeZone:'UTC'});return `${f(a.start_date)} – ${a.end_date?f(a.end_date):'present'}`};
const statusHelp:Record<string,string>={Provisional:'Self-reported. Ask your institution to confirm it.',Pending:'Waiting for your institution to confirm.',Verified:'Confirmed by your institution.','Not confirmed':'Your institution could not confirm this entry.'};

export function EducationFields({entry}:{entry?:Affiliation}){return <>
  <Field label="Institution" name="institution_name" placeholder="e.g. University of Lagos" defaultValue={entry?.institution_name} maxLength={200}/>
  <Field label="Programme / discipline" name="programme" placeholder="e.g. BSc Computer Science" defaultValue={entry?.programme} maxLength={200}/>
  <div className="form-grid">
    <Field label="Start date" name="start_date" type="date" defaultValue={entry?.start_date}/>
    <Field label="End date" name="end_date" type="date" required={false} defaultValue={entry?.end_date??undefined} help="Leave empty if you are still studying."/>
  </div>
</>}

export function AddEducation({title='Add education'}:{title?:string}){return <ActionForm action={{action:'affiliation'}} label="Add education" resetOnSuccess>
  <h2>{title}</h2>
  <p className="muted" style={{fontSize:11,marginBottom:20}}>All institutions are welcome. New entries are provisional until your institution confirms them.</p>
  <EducationFields/>
</ActionForm>}

/** One entry with its status and what the holder can do next: edit, ask for confirmation, withdraw or delete. */
export function EducationEntry({entry,verifiers}:{entry:Affiliation;verifiers:Option[]}){
  const pending=entry.status==='Pending';const canRequest=entry.status==='Provisional'||entry.status==='Not confirmed';
  return <article className="education-entry">
    <h3 style={{fontSize:14}}>{entry.institution_name}</h3>
    <p className="muted" style={{fontSize:11,margin:'6px 0 10px'}}>{entry.programme} · {period(entry)}</p>
    <Badge status={entry.status}/>
    <p className="muted" style={{fontSize:11,marginTop:8}}>{statusHelp[entry.status]??''}{pending&&entry.requested_at?<> Requested <DateLabel date={entry.requested_at}/>.</>:null}</p>
    {entry.status==='Not confirmed'&&entry.decision_note?<p style={{fontSize:12,marginTop:8}}><strong>Reason given:</strong> {entry.decision_note}</p>:null}
    {entry.status==='Verified'&&entry.decided_at?<p className="muted" style={{fontSize:11,marginTop:6}}>Confirmed <DateLabel date={entry.decided_at}/>. Editing it will remove the confirmation.</p>:null}
    <div className="toolbar" style={{flexWrap:'wrap',gap:8,marginTop:12}}>
      {pending?<SimpleAction payload={{action:'affiliation_cancel',aid:entry.id}} label="Withdraw request"/>
        :<SimpleAction payload={{action:'affiliation_delete',aid:entry.id}} label="Delete" confirm={`Delete ${entry.institution_name} from your education?`}/>}
    </div>
    {canRequest&&<details style={{marginTop:12}}>
      <summary className="text-link" style={{cursor:'pointer',fontSize:12}}>Ask your institution to confirm</summary>
      <ActionForm action={{action:'affiliation_verify',aid:entry.id}} label="Send request">
        <PairSelect label="Verifier" names={['org','verifier']} options={verifiers} placeholder="Choose your institution’s verifier…"
          help="Only verified institutions on PROVEN are listed. The verifier sees this entry and your name."
          empty="No verified institution on PROVEN can confirm education yet. Your entry stays provisional until yours joins."/>
      </ActionForm>
    </details>}
    {!pending&&<details style={{marginTop:12}}>
      <summary className="text-link" style={{cursor:'pointer',fontSize:12}}>Edit</summary>
      <ActionForm action={{action:'affiliation_update',aid:entry.id}} label="Save changes"><EducationFields entry={entry}/></ActionForm>
    </details>}
  </article>;
}

export function EducationList({affiliations,verifiers,empty}:{affiliations:Affiliation[];verifiers:Option[];empty?:string}){
  return affiliations.length?<>{affiliations.map(a=><EducationEntry key={a.id} entry={a} verifiers={verifiers}/>)}</>
    :<p className="muted" style={{fontSize:12}}>{empty??'No education yet. Your records stay with you when you transfer or graduate.'}</p>;
}
