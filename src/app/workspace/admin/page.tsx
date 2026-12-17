import {workspace} from '@/lib/workspace';
import {SectionHeading,Empty,Badge,DateLabel} from '@/components/ui';
import {ActionForm,Field,SelectField} from '@/components/forms';

type Organisation={id:string;name:string;kind:string;status:string;description:string;created_at:string;registrant_name:string|null;registrant_email:string|null};
const roles:[string,string][]=[['recruiter','Recruiter'],['institution_admin','Institution administrator'],['verifier','Verifier'],['issuer','Credential issuer'],['assessor','Assessor'],['moderator','Moderator']];

export default async function Admin(){
  const w=await workspace();
  if(!w.demo&&!w.roles.includes('platform_admin'))return <><SectionHeading title="Platform administration"/><Empty title="Controlled administrator access required" description="Platform administration is not accessible through student, employer or moderator permissions."/></>;
  // The directory only answers MFA-verified administrators (platform_privileged), so say why it is empty otherwise.
  const [{data:level},{data:rows}]=w.db?await Promise.all([w.db.auth.mfa.getAuthenticatorAssuranceLevel(),w.db.rpc('admin_organisations')]):[{data:null},{data:[]}];
  const verified=w.demo||level?.currentLevel==='aal2';
  const orgs=(rows??[]) as Organisation[];
  const waiting=orgs.filter(o=>['registered','pending'].includes(o.status));
  const options=orgs.map(o=>({value:o.id,label:`${o.name} (${o.status})`,group:['registered','pending'].includes(o.status)?'Awaiting review':'Reviewed'}));
  const grantable=orgs.filter(o=>o.status==='verified').map(o=>({value:o.id,label:o.name}));
  return <>
    <SectionHeading eyebrow="CONTROLLED PRIVILEGED ACCESS" title="Platform administration" description="Privileged operations require a platform administrator membership and an MFA-verified session."/>
    {!verified&&<div className="form-warning" role="note">Your session is not MFA-verified. Verify your authenticator in Settings &amp; privacy to see organisations and make changes.</div>}
    <div className="notice">Every approval and membership grant is audited. Moderator permissions never permit credential issuance.</div>
    {verified&&<div className="panel" style={{marginBottom:22}}><div className="panel-header"><h2>Organisations awaiting review ({waiting.length})</h2></div><div className="panel-body">
      {waiting.length?<ul className="data-list">{waiting.map(o=><li key={o.id}><span><strong>{o.name}</strong> · {o.kind}<br/><small>{o.description}</small></span><span><Badge status={o.status}/><br/><small>Registered by {o.registrant_name||'Unknown'}{o.registrant_email?` (${o.registrant_email})`:''} · <DateLabel date={o.created_at}/></small></span></li>)}</ul>:<p className="muted">No organisations are waiting for review.</p>}
    </div></div>}
    <div className="page-columns">
      <ActionForm endpoint="/api/organisation" action={{action:'review_organisation'}} label="Record organisation review">
        <h2>Review an organisation</h2>
        <SelectField label="Organisation" name="organisation_id" options={options} placeholder="Choose an organisation…" empty={verified?'No organisations have registered yet.':'Verify your authenticator to load organisations.'}/>
        <SelectField label="Review decision" name="status" options={[{value:'verified',label:'Verified'},{value:'rejected',label:'Rejected'},{value:'suspended',label:'Suspended'}]} placeholder="Choose a decision…"/>
        <Field label="Evidence source" name="evidence_source" minLength={3} help="Where you confirmed the organisation, e.g. its CAC registration number or official website."/>
        <Field label="Review rationale" name="reason" type="textarea" minLength={10} help="At least 10 characters. Shown in the audit log."/>
      </ActionForm>
      <ActionForm endpoint="/api/organisation" action={{action:'grant_membership'}} label="Grant scoped membership">
        <h2>Authorise a representative</h2>
        <SelectField label="Organisation" name="organisation_id" options={grantable} placeholder="Choose a verified organisation…" empty={verified?'Verify an organisation first: memberships can only be granted in verified organisations.':'Verify your authenticator to load organisations.'}/>
        <Field label="Representative’s email address" name="email" type="email" autoComplete="off" help="The email they use to sign in to PROVEN. They must already have an account."/>
        <SelectField label="Role" name="role" options={roles.map(([value,label])=>({value,label}))} placeholder="Choose a role…"/>
        <Field label="Credential type (credential issuers only)" name="credential_type" required={false} defaultValue="ProfessionalAchievementCredential" help="Ignored for other roles."/>
      </ActionForm>
    </div>
  </>;
}
