import Link from 'next/link';
import {BadgeCheck,BellRing,ExternalLink} from 'lucide-react';
import {workspace} from '@/lib/workspace';
import {Empty,SectionHeading} from '@/components/ui';
import {ActionForm} from '@/components/forms';
import {SaveOpportunity,DeleteAlert} from '@/components/opportunities';
import {academicLevels,afterCursorFilter,beforeExternalCursorFilter,decodeCursor,decodeExternalCursor,demoOpportunities,encodeCursor,encodeExternalCursor,externalQuery,filterQuery,formatDeadline,hasExternalFilters,hasFilters,listedAgo,opportunityTypes,PAGE_SIZE,readFilters,sourceName,timeLeft,workModes,type ExternalRow,type Filters,type OpportunityRow} from '@/lib/opportunities';
import type {SupabaseClient} from '@supabase/supabase-js';

type Listed=OpportunityRow&{organisations:{name:string}|null};
type Alert={id:string;query:string;type:string;work_mode:string;location:string;discipline:string;academic_level:string};

const alertLabel=(a:Pick<Alert,'query'|'type'|'work_mode'|'location'|'discipline'|'academic_level'>)=>[a.query&&`“${a.query}”`,a.type,a.work_mode,a.location,a.discipline,a.academic_level].filter(Boolean).join(' · ')||'Any new opportunity';
/** The demo filter, matching what the database query does for real postings. */
function demoMatch(o:OpportunityRow,f:Filters){const has=(v:string,q:string)=>v.toLowerCase().includes(q.toLowerCase());return (!f.q||has(o.title+' '+o.description,f.q))&&(!f.type||o.type===f.type)&&(!f.mode||o.work_mode===f.mode)&&(!f.location||has(o.location,f.location))&&(!f.discipline||has(o.discipline,f.discipline))&&(!f.level||o.academic_level===f.level)&&!f.saved}

const EXTERNAL_COLUMNS='id,source,title,company,location,snippet,salary,type,work_mode,url,listed_at';
/** Outside listings matching the filters that apply to them (keywords, type, work mode, location), newest first. */
function externalListings(db:SupabaseClient,f:Filters,cursor:{listed_at:string;id:string}|null,limit:number,count=false){
  let query=db.from('external_opportunities').select(EXTERNAL_COLUMNS,count?{count:'exact'}:undefined);
  if(f.type)query=query.eq('type',f.type);if(f.mode)query=query.eq('work_mode',f.mode);if(f.location)query=query.ilike('location',`%${f.location}%`);
  const text=f.q?`or(title.ilike.%${f.q}%,company.ilike.%${f.q}%,snippet.ilike.%${f.q}%)`:'';const page=cursor?`or(${beforeExternalCursorFilter(cursor)})`:'';
  if(text&&page)query=query.or(`and(${text},${page})`);else if(text||page)query=query.or((text||page).slice(3,-1));
  return query.order('listed_at',{ascending:false}).order('id',{ascending:false}).limit(limit);
}

function ExternalCard({o,compact=false}:{o:ExternalRow;compact?:boolean}){
  const source=sourceName(o.source);
  return <article className="list-card opportunity-card external-card">
    <div className="list-card-top"><span>{o.type||'Opportunity'}</span><span>{listedAgo(o.listed_at)}</span></div>
    <h2><a className="opportunity-card-title" href={o.url} target="_blank" rel="noopener noreferrer nofollow">{o.title}<span className="sr-only"> (opens {source} in a new tab)</span></a></h2>
    <p className="org-line external"><ExternalLink size={15} aria-hidden="true"/>{o.company||'Employer not named'}<span className="source-tag">via {source}</span></p>
    {!compact&&o.snippet&&<p>{o.snippet}</p>}
    <div className="list-card-footer">{o.location&&<span className="chip">{o.location}</span>}{o.work_mode&&o.work_mode.toLowerCase()!==o.location.toLowerCase()&&<span className="chip">{o.work_mode}</span>}{o.salary&&<span>{o.salary}</span>}<span className="apply-out" aria-hidden="true">Apply on {source} ↗</span></div>
  </article>;
}

export default async function Opportunities({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
  const w=await workspace();const params=await searchParams;const f=readFilters(params);const after=Array.isArray(params.after)?params.after[0]:params.after;
  const external=(Array.isArray(params.source)?params.source[0]:params.source)==='external';
  if(external)return <ExternalView demo={w.demo} db={w.db} f={f} cursor={decodeExternalCursor(after)}/>;
  const cursor=decodeCursor(after);
  let rows:Listed[]=[];let more=false;let saved=new Set<string>();let alerts:Alert[]=[];let outside:ExternalRow[]=[];let outsideCount=0;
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
    // A short preview of matching outside listings under the first page of PROVEN results.
    if(!cursor&&!f.saved){const {data,count}=await externalListings(w.db!,f,null,3,true);outside=(data??[]) as unknown as ExternalRow[];outsideCount=count??outside.length}
  }
  const filtered=hasFilters(f);const next=more?filterQuery(f,encodeCursor(rows[rows.length-1])):null;
  const alertFilters={query:f.q,type:f.type,work_mode:f.mode,location:f.location,discipline:f.discipline,academic_level:f.level};
  const alertExists=alerts.some(a=>a.query===f.q&&a.type===f.type&&a.work_mode===f.mode&&a.location===f.location&&a.discipline===f.discipline&&a.academic_level===f.level);
  return <>
    <SectionHeading eyebrow="WHAT COMES NEXT" title="Opportunities" description="Placements, internships and early career opportunities from verified organisations, and from other sites."/>
    <SourceTabs f={f} external={false}/>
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
    {outside.length>0&&<section className="outside-preview" aria-labelledby="outside-heading">
      <div className="outside-preview-head"><h2 id="outside-heading">From other sites</h2><Link className="text-link" href={`/workspace/opportunities${externalQuery(f)}`}>See all {outsideCount} from other sites</Link></div>
      {outside.map(o=><ExternalCard key={o.id} o={o} compact/>)}
    </section>}
  </>;
}

function SourceTabs({f,external}:{f:Filters;external:boolean}){
  return <nav className="source-tabs" aria-label="Where opportunities come from">
    <Link href={`/workspace/opportunities${filterQuery(f)}`} aria-current={external?undefined:'page'}>On PROVEN</Link>
    <Link href={`/workspace/opportunities${externalQuery(f)}`} aria-current={external?'page':undefined}>From other sites</Link>
  </nav>;
}

async function ExternalView({demo,db,f,cursor}:{demo:boolean;db:SupabaseClient|null|undefined;f:Filters;cursor:{listed_at:string;id:string}|null}){
  let rows:ExternalRow[]=[];let more=false;let updated:string|null=null;let synced=false;
  if(!demo&&db){
    const [{data,error},sources]=await Promise.all([externalListings(db,f,cursor,PAGE_SIZE+1),db.from('external_sources').select('source,last_success_at,item_count')]);
    if(error)throw error;rows=(data??[]) as unknown as ExternalRow[];more=rows.length>PAGE_SIZE;rows=rows.slice(0,PAGE_SIZE);
    const times=(sources.data??[]).map(s=>s.last_success_at as string|null).filter((t):t is string=>Boolean(t)).sort();
    synced=times.length>0;updated=times.at(-1)??null;
  }
  const filtered=hasExternalFilters(f);const next=more?externalQuery(f,encodeExternalCursor(rows[rows.length-1])):null;
  return <>
    <SectionHeading eyebrow="WHAT COMES NEXT" title="Opportunities" description="Placements, internships and early career opportunities from verified organisations, and from other sites."/>
    <SourceTabs f={f} external/>
    <div className="notice" role="note">These listings come from other job sites. PROVEN has not verified these employers: check an opportunity on the original site before you apply, and never pay to apply for a job.{updated&&<> Updated {formatDeadline(updated)}.</>}</div>
    <form className="opportunity-filters" role="search" aria-label="Filter opportunities from other sites">
      <input type="hidden" name="source" value="external"/>
      <label className="wide">Keywords<input name="q" defaultValue={f.q} placeholder="Title, company or description" maxLength={80}/></label>
      <label>Type<select name="type" defaultValue={f.type}><option value="">Any type</option>{opportunityTypes.map(t=><option key={t}>{t}</option>)}</select></label>
      <label>Work mode<select name="mode" defaultValue={f.mode}><option value="">Any work mode</option>{workModes.map(m=><option key={m}>{m}</option>)}</select></label>
      <label className="wide">Location<input name="location" defaultValue={f.location} placeholder="e.g. Lagos" maxLength={120}/></label>
      <div className="filter-actions">
        {filtered&&<Link className="text-link" href="/workspace/opportunities?source=external">Clear filters</Link>}
        <button className="button small">Search</button>
      </div>
    </form>
    <p className="result-summary" aria-live="polite"><span>{rows.length?`Showing ${rows.length}${more||cursor?' on this page':''} · newest first`:''}</span><span>Types are worked out from each listing's wording and may not be exact.</span></p>
    {rows.length?rows.map(o=><ExternalCard key={o.id} o={o}/>):<Empty title={filtered?'No matching listings from other sites':'No listings from other sites yet'} description={filtered?'Nothing from other sites matches these filters. Try a broader search.':demo?'Outside listings appear here once the app is connected to Supabase and a listings source is set up.':synced?'The last refresh found no listings. New ones are fetched a few times a day.':'Listings from other sites appear here after the first refresh, a few times a day once a listings source is set up.'}/>}
    {(cursor||next)&&<nav className="pager" aria-label="Pages">{cursor?<Link className="button secondary small" href={`/workspace/opportunities${externalQuery(f)}`}>Back to first page</Link>:<span/>}{next&&<Link className="button secondary small" href={`/workspace/opportunities${next}`}>Next page</Link>}</nav>}
  </>;
}
