import Link from 'next/link';
import {BadgeCheck,BellRing} from 'lucide-react';
import {workspace} from '@/lib/workspace';
import {Empty,SectionHeading} from '@/components/ui';
import {ActionForm} from '@/components/forms';
import {SaveOpportunity,DeleteAlert} from '@/components/opportunities';
import {academicLevels,afterCursorFilter,decodeCursor,demoOpportunities,encodeCursor,filterQuery,formatDeadline,hasFilters,opportunityTypes,PAGE_SIZE,readFilters,timeLeft,workModes,type Filters,type OpportunityRow} from '@/lib/opportunities';

type Listed=OpportunityRow&{organisations:{name:string}|null};
type Alert={id:string;query:string;type:string;work_mode:string;location:string;discipline:string;academic_level:string};

const alertLabel=(a:Pick<Alert,'query'|'type'|'work_mode'|'location'|'discipline'|'academic_level'>)=>[a.query&&`“${a.query}”`,a.type,a.work_mode,a.location,a.discipline,a.academic_level].filter(Boolean).join(' · ')||'Any new opportunity';
/** The demo filter, matching what the database query does for real postings. */
function demoMatch(o:OpportunityRow,f:Filters){const has=(v:string,q:string)=>v.toLowerCase().includes(q.toLowerCase());return (!f.q||has(o.title+' '+o.description,f.q))&&(!f.type||o.type===f.type)&&(!f.mode||o.work_mode===f.mode)&&(!f.location||has(o.location,f.location))&&(!f.discipline||has(o.discipline,f.discipline))&&(!f.level||o.academic_level===f.level)&&!f.saved}

export default async function Opportunities({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
  const w=await workspace();const params=await searchParams;const f=readFilters(params);const cursor=decodeCursor(Array.isArray(params.after)?params.after[0]:params.after);
  let rows:Listed[]=[];let more=false;let saved=new Set<string>();let alerts:Alert[]=[];
  if(w.demo){rows=demoOpportunities.filter(o=>demoMatch(o,f)).map(o=>({...o,organisations:{name:'Illustrative employer'}}))}
  else{
    const [s,a]=await Promise.all([w.db!.from('saved_opportunities').select('opportunity_id').eq('user_id',w.user!.id).limit(200),w.db!.from('opportunity_alerts').select('id,query,type,work_mode,location,discipline,academic_level').eq('user_id',w.user!.id).order('created_at')]);
    saved=new Set((s.data??[]).map(r=>r.opportunity_id as string));alerts=(a.data??[]) as Alert[];
    if(!f.saved||saved.size){
      // Only open postings of organisations that are verified right now (the inner join drops the rest).
      let query=w.db!.from('opportunities').select('*,organisations!inner(name,status)').eq('status','published').eq('organisations.status','verified').gt('deadline',new Date().toISOString());
      if(f.type)query=query.eq('type',f.type);if(f.mode)query=query.eq('work_mode',f.mode);if(f.level)query=query.eq('academic_level',f.level);
      if(f.location)query=query.ilike('location',`%${f.location}%`);if(f.discipline)query=query.ilike('discipline',`%${f.discipline}%`);
      if(f.saved)query=query.in('id',[...saved]);
      const text=f.q?`or(title.ilike.%${f.q}%,description.ilike.%${f.q}%)`:'';const page=cursor?`or(${afterCursorFilter(cursor)})`:'';
      if(text&&page)query=query.or(`and(${text},${page})`);else if(text||page)query=query.or((text||page).slice(3,-1));
      const {data,error}=await query.order('deadline').order('id').limit(PAGE_SIZE+1);if(error)throw error;
      rows=(data??[]) as unknown as Listed[];more=rows.length>PAGE_SIZE;rows=rows.slice(0,PAGE_SIZE);
    }
  }
  const filtered=hasFilters(f);const next=more?filterQuery(f,encodeCursor(rows[rows.length-1])):null;
  const alertFilters={query:f.q,type:f.type,work_mode:f.mode,location:f.location,discipline:f.discipline,academic_level:f.level};
  const alertExists=alerts.some(a=>a.query===f.q&&a.type===f.type&&a.work_mode===f.mode&&a.location===f.location&&a.discipline===f.discipline&&a.academic_level===f.level);
  return <>
    <SectionHeading eyebrow="WHAT COMES NEXT" title="Opportunities" description="Placements, internships and early career opportunities from verified organisations."/>
    {w.demo&&<div className="notice" role="note">These are illustrative examples, not real opportunities. Connect Supabase and onboard verified employers to publish genuine ones.</div>}
    <form className="opportunity-filters" role="search" aria-label="Filter opportunities">
      <label className="wide">Keywords<input name="q" defaultValue={f.q} placeholder="Title or description" maxLength={80}/></label>
      <label>Type<select name="type" defaultValue={f.type}><option value="">Any type</option>{opportunityTypes.map(t=><option key={t}>{t}</option>)}</select></label>
      <label>Work mode<select name="mode" defaultValue={f.mode}><option value="">Any work mode</option>{workModes.map(m=><option key={m}>{m}</option>)}</select></label>
      <label>Location<input name="location" defaultValue={f.location} placeholder="e.g. Lagos" maxLength={120}/></label>
      <label>Discipline<input name="discipline" defaultValue={f.discipline} placeholder="e.g. Engineering" maxLength={120}/></label>
      <label className="wide">Academic level<select name="level" defaultValue={f.level}><option value="">Any level</option>{academicLevels.map(l=><option key={l}>{l}</option>)}</select></label>
      <div className="filter-actions">
        <label className="check"><input type="checkbox" name="saved" value="1" defaultChecked={f.saved}/>Saved only</label>
        {filtered&&<Link className="text-link" href="/workspace/opportunities">Clear filters</Link>}
        <button className="button small">Search</button>
      </div>
    </form>
    {!w.demo&&<div className="panel" style={{marginBottom:22}}><div className="panel-header"><h2><BellRing size={18} style={{verticalAlign:'-3px',marginRight:8}}/>Opportunity alerts</h2></div><div className="panel-body">
      {alerts.length?<ul className="alert-list" aria-label="Your alerts">{alerts.map(a=><li key={a.id}>{alertLabel(a)}<DeleteAlert id={a.id} label={alertLabel(a)}/></li>)}</ul>:<p className="muted" style={{fontSize:13}}>No alerts yet. Search for what you want, then get notified when a matching opportunity is published.</p>}
      {!alertExists&&alerts.length<10&&<div style={{marginTop:14}}><ActionForm action={{action:'alert_create',...alertFilters}} label={f.q||f.type||f.mode||f.location||f.discipline||f.level?'Alert me about this search':'Alert me about every new opportunity'}><p className="form-note" style={{margin:0}}>Alert for: <strong>{alertLabel(alertFilters)}</strong>. You get one notification per matching opportunity when it is published.</p></ActionForm></div>}
    </div></div>}
    <p className="result-summary" aria-live="polite"><span>{rows.length?`Showing ${rows.length}${more||cursor?' on this page':''} · closing soonest first`:''}</span>{f.saved&&<span>Saved opportunities get one reminder 48 hours before they close.</span>}</p>
    {rows.length?rows.map(o=>{const left=timeLeft(o.deadline);const soon=new Date(o.deadline).getTime()-Date.now()<3*864e5;return <article key={o.id} className="list-card opportunity-card">
      <div className="list-card-top"><span>{o.type}</span><span className={soon?'closing-soon':undefined}>Closes {formatDeadline(o.deadline)}{left?` · ${left}`:''}</span></div>
      <h2><Link className="opportunity-card-title" href={`/workspace/opportunities/${o.id}`}>{o.title}</Link></h2>
      <p className="org-line"><BadgeCheck size={15} aria-hidden="true"/>{o.organisations?.name??'Verified organisation'}<span className="sr-only"> (verified organisation)</span></p>
      <p>{o.description.length>220?`${o.description.slice(0,220).trimEnd()}…`:o.description}</p>
      <div className="list-card-footer">{o.location.toLowerCase()!==o.work_mode.toLowerCase()&&<span className="chip">{o.location}</span>}<span className="chip">{o.work_mode}</span>{o.academic_level&&<span className="chip">{o.academic_level}</span>}{o.discipline&&<span className="chip">{o.discipline}</span>}<span>{o.compensation}</span><span style={{marginLeft:'auto'}}><SaveOpportunity id={o.id} saved={saved.has(o.id)} disabled={w.demo}/></span></div>
    </article>}):<Empty title={f.saved?'No saved opportunities are open':filtered?'No matching opportunities':'Your next chapter is ahead'} description={f.saved?'Save opportunities from the list to keep them here. Closed ones drop off automatically.':filtered?'No open opportunities match these filters. Try a broader search, or set an alert to hear about new matches.':'No open opportunities right now. Set an alert to hear when one is published.'}/>}
    {(cursor||next)&&<nav className="pager" aria-label="Pages">{cursor?<Link className="button secondary small" href={`/workspace/opportunities${filterQuery(f)}`}>Back to first page</Link>:<span/>}{next&&<Link className="button secondary small" href={`/workspace/opportunities${next}`}>Next page</Link>}</nav>}
  </>;
}
