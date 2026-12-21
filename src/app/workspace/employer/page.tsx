import Link from 'next/link';
import {workspace} from '@/lib/workspace';
import {SectionHeading,Empty,Badge,Avatar} from '@/components/ui';
import {ActionForm,Field,SelectField,DateTimeField} from '@/components/forms';
import {nextStages} from '@/lib/domain';
import {formatDeadline} from '@/lib/opportunities';
import {OpportunityForm} from './opportunity-form';

type Org={value:string;label:string};
type Talent={id:string;slug:string;full_name:string;headline:string;location:string;avatar_path:string|null};
type Application={id:string;stage:string;user_id:string;cover_note:string;documents:unknown[];profiles:{full_name:string;avatar_path:string|null}|null;opportunities:{title:string}|null};
type Managed={id:string;title:string;status:string;deadline:string;organisation_id:string;applications:{count:number}[]};

function OrganisationForm(){return <ActionForm endpoint="/api/organisation" action={{action:'register'}} label="Register organisation"><h2>Organisation registration</h2><Field label="Organisation name" name="name" minLength={3}/><label className="field">Organisation type<select name="kind"><option value="employer">Employer</option><option value="institution">Institution</option><option value="issuer">Credential issuer</option><option value="assessment_provider">Assessment provider</option><option value="student_organisation">Student organisation</option></select></label><Field label="Organisation description and verification information" name="description" type="textarea" minLength={20} help="At least 20 characters. Include details an administrator can check, such as a registration number or website."/></ActionForm>}

const statusLabel=(o:Managed)=>o.status==='published'&&new Date(o.deadline)<=new Date()?'Deadline passed':o.status[0].toUpperCase()+o.status.slice(1);

export default async function Employer({searchParams}:{searchParams:Promise<{q?:string}>}){
  const w=await workspace();const {q=''}=await searchParams;const allowed=w.roles.includes('recruiter');
  let talent:Talent[]=[],applications:Application[]=[],opportunities:Managed[]=[],orgs:Org[]=[],registered:{id:string;name:string;status:string}[]=[];
  if(!w.demo)registered=(await w.db!.from('organisations').select('id,name,status').eq('created_by',w.user!.id).order('created_at',{ascending:false})).data||[];
  if(!w.demo&&allowed){
    const m=await w.db!.from('memberships').select('organisation_id,organisations(name,status)').eq('user_id',w.user!.id).eq('role','recruiter').eq('active',true);
    orgs=((m.data||[]) as unknown as {organisation_id:string;organisations:{name:string;status:string}|null}[]).filter(x=>x.organisations?.status==='verified').map(x=>({value:x.organisation_id,label:x.organisations!.name}));
    const managedIds=orgs.map(o=>o.value);
    const [t,a,o]=await Promise.all([
      w.db!.from('profiles').select('id,slug,full_name,headline,location,avatar_path').eq('discoverable',true).ilike('headline',`%${q.replace(/[%_]/g,'').slice(0,80)}%`).limit(30),
      w.db!.from('applications').select('id,stage,user_id,cover_note,documents,profiles(full_name,avatar_path),opportunities(title)').order('created_at',{ascending:false}).limit(30),
      // Only postings of organisations this person recruits for; published postings of others are visible to everyone but not theirs to manage.
      managedIds.length?w.db!.from('opportunities').select('id,title,status,deadline,organisation_id,applications(count)').in('organisation_id',managedIds).order('created_at',{ascending:false}).limit(50):Promise.resolve({data:[]}),
    ]);
    talent=t.data||[];applications=(a.data||[]) as unknown as Application[];opportunities=(o.data||[]) as unknown as Managed[];
  }
  const orgEmpty='Your recruiter membership is not in a verified organisation yet.';
  const orgName=(id:string)=>orgs.find(o=>o.value===id)?.label??'';
  const orgList=registered.length?<div className="panel" style={{marginBottom:22}}><div className="panel-header"><h2>Organisations you registered</h2></div><div className="panel-body"><ul className="data-list">{registered.map(o=><li key={o.id}><strong>{o.name}</strong><span><Badge status={o.status}/></span></li>)}</ul><p className="muted" style={{fontSize:11}}>A platform administrator reviews each registration. Once verified, they grant staff roles such as recruiter.</p></div></div>:null;
  return <>
    <SectionHeading eyebrow="SEE THE WORK BEHIND THE CANDIDATE" title="Employer workspace" description="Discover permitted professional introductions, publish opportunities and manage recruitment. Hiring decisions remain yours."/>
    {!allowed&&!w.demo?<><Empty title="A verified employer membership is required" description="Register your organisation below. Privileged recruiting access is granted only after organisation review and explicit staff authorisation."/><div style={{marginTop:25}}>{orgList}<OrganisationForm/></div></>:<>
      <section className="stats-grid">{[['Your opportunities',opportunities.length],['Accessible applications',applications.length],['Search results',talent.length]].map(([label,value])=><div className="stat" key={label}><div>{label}</div><strong>{w.demo?'—':value}</strong><small>Counts reflect the current permitted query</small></div>)}</section>
      <div className="page-columns"><div>
        <h2 style={{fontSize:23,marginBottom:20}}>Talent discovery</h2>
        <form className="filters"><input name="q" defaultValue={q} aria-label="Professional headline keywords" placeholder="Search professional headline…"/><button className="button small">Search</button></form>
        <p className="muted" style={{fontSize:11,marginBottom:20}}>Results match the headline text. Only people who opted into discovery appear. No automated ranking or hiring recommendation is applied.</p>
        {talent.length?talent.map(t=><article className="list-card" key={t.id}><div className="person-line"><Avatar id={t.id} name={t.full_name} path={t.avatar_path} size={40}/><h2>{t.full_name}</h2></div><p>{t.headline} · {t.location}</p><div className="toolbar"><Link className="text-link" href={`/workspace/candidate/${t.id}`}>Review permitted profile ↗</Link></div><ActionForm endpoint="/api/organisation" action={{action:'shortlist',user_id:t.id}} label="Add to shortlist"><SelectField label="Shortlist for" name="organisation_id" options={orgs} placeholder="Choose your organisation…" empty={orgEmpty}/><Field label="Recruitment notes" name="notes" type="textarea" required={false}/></ActionForm></article>):<Empty title="Discover talent with permission" description="Opted-in professional introductions matching your search will appear here."/>}
        <h2 style={{fontSize:23,margin:'30px 0 20px'}}>Recruitment pipeline</h2>
        {applications.length?applications.map(a=><article key={a.id} className="list-card"><div className="list-card-top"><span>{a.stage}</span><span>{a.opportunities?.title||'Opportunity'}</span></div><div className="person-line"><Avatar id={a.user_id} name={a.profiles?.full_name||'?'} path={a.profiles?.avatar_path} size={40}/><h2>{a.profiles?.full_name||'Candidate (name not shared)'}</h2></div><p>{a.cover_note}</p><div className="toolbar"><Link className="text-link" href={`/workspace/employer/applications/${a.id}`}>Open application{a.documents?.length?` and ${a.documents.length} document${a.documents.length===1?'':'s'}`:''} ↗</Link></div>{nextStages(a.stage).filter(st=>st!=='Interview invited').length>0?<ActionForm action={{action:'stage',aid:a.id}} label="Update stage"><SelectField label="Move to" name="next_stage" options={nextStages(a.stage).filter(st=>st!=='Interview invited').map(st=>({value:st,label:st}))} placeholder="Choose the next stage…"/><Field label="Recruitment rationale" name="reason" type="textarea" minLength={10} help="At least 10 characters. The candidate can see the stage change."/></ActionForm>:<p className="muted" style={{fontSize:12}}>{['Hired','Rejected','Withdrawn'].includes(a.stage)?'This application is closed.':'Next step: send an interview invitation below.'}</p>}{a.stage==='Shortlisted'&&<div style={{marginTop:20}}><ActionForm action={{action:'interview',aid:a.id}} label="Send interview invitation"><DateTimeField label="Interview date and time" name="at_time"/><Field label="Location or meeting URL" name="place" minLength={3}/><Field label="Invitation message" name="invitation" type="textarea" minLength={10} help="At least 10 characters."/></ActionForm></div>}</article>):<Empty title="No permitted applications yet" description="Applications to opportunities managed by your verified organisation will appear here."/>}
        <h2 style={{fontSize:23,margin:'30px 0 20px'}}>Your opportunities</h2>
        {opportunities.length?opportunities.map(o=><article className="list-card" key={o.id}><div className="list-card-top"><span>{orgName(o.organisation_id)}</span><span>{statusLabel(o)}</span></div><h2>{o.title}</h2><p>Closes {formatDeadline(o.deadline)} · {o.applications?.[0]?.count??0} application{(o.applications?.[0]?.count??0)===1?'':'s'}</p><div className="toolbar"><Link className="button secondary small" href={`/workspace/employer/opportunities/${o.id}`}>Edit</Link><Link className="text-link" href={`/workspace/opportunities/${o.id}`}>View as candidates see it ↗</Link></div></article>):<Empty title="No opportunities yet" description={w.demo?'Opportunities you publish will appear here once PROVEN is connected.':'Create your first opportunity with the form on this page. You can save it as a draft first.'}/>}
      </div>
      <aside style={{position:"static"}}><OpportunityForm organisations={orgs} orgEmpty={orgEmpty}/><div className="toolbar"><Link className="button secondary small" href="/workspace/shortlists">Shortlists ↗</Link><Link className="button secondary small" href="/workspace/interviews">Interviews ↗</Link></div></aside>
      </div>
    </>}
  </>;
}
