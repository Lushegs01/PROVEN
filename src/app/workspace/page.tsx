import Link from 'next/link';
import {ViewTransition} from 'react';
import {ChevronRight,Plus,ArrowUpRight} from 'lucide-react';
import {workspace,records} from '@/lib/workspace';
import {completion} from '@/lib/domain';
import {Avatar,DateLabel,Empty} from '@/components/ui';
import {SoftIcon,type SoftIconName} from '@/components/icons';
import {CountUp} from '@/components/motion';
import {SimpleAction} from '@/components/forms';

/** The active filter pill glides between tabs (a shared view transition, see .pill-morph in globals.css). */
const SegPill=()=><ViewTransition name="seg-pill" share="pill-morph" default="none"><span className="seg-pill" aria-hidden="true"/></ViewTransition>;

// Journey filter tabs on the overview. Each record category belongs to exactly one group.
const groups:{key:string;label:string;icon:SoftIconName;tone:string;categories:string[]}[]=[
  {key:'projects',label:'Projects',icon:'folder',tone:'blue',categories:['Personal project','Academic project','Hackathon','Competition','Research','Open-source contribution','Entrepreneurship']},
  {key:'experience',label:'Experience',icon:'briefcase',tone:'violet',categories:['Internship','SIWES','Employment','Volunteering','Leadership','Community work']},
  {key:'learning',label:'Learning',icon:'award',tone:'cyan',categories:['Course','Training','Certification','Award','Publication']},
];
const groupOf=(category:string)=>groups.find(g=>g.categories.includes(category));

/** Quick actions, shown as floating chips like a services row. */
const services:[string,string,SoftIconName][]=[
  ['Add a record','/workspace/journey/new','receipt'],
  ['Upload evidence','/workspace/evidence','download'],
  ['Request verification','/workspace/verification','shield'],
  ['Check a job','/workspace/fit','target'],
  ['Opportunities','/workspace/opportunities','navigate'],
  ['Skills','/workspace/skills','shapes'],
  ['Credentials','/workspace/credentials','card'],
  ['Privacy & sharing','/workspace/settings','lock'],
];

const checklist=['full_name','avatar_path','headline','bio','location'] as const;

/** A rolled sheet of paper, the hero card's quiet illustration. */
function Scroll(){return <svg className="home-scroll" viewBox="0 0 132 112" aria-hidden="true">
  <defs>
    <linearGradient id="scroll-sheet" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#eef0f5"/><stop offset="1" stopColor="#e3e6ee"/></linearGradient>
    <linearGradient id="scroll-roll" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f4f5f9"/><stop offset=".55" stopColor="#dfe2ea"/><stop offset="1" stopColor="#cfd3de"/></linearGradient>
    <radialGradient id="scroll-end" cx=".4" cy=".35" r=".7"><stop offset="0" stopColor="#fafbfd"/><stop offset="1" stopColor="#d4d8e2"/></radialGradient>
  </defs>
  <path d="M34 0h80a6 6 0 0 1 6 6v82H34Z" fill="url(#scroll-sheet)"/>
  <rect x="46" y="22" width="44" height="4" rx="2" fill="#fff"/><rect x="46" y="32" width="26" height="4" rx="2" fill="#fff"/><rect x="78" y="32" width="18" height="4" rx="2" fill="#fff"/><rect x="46" y="42" width="34" height="4" rx="2" fill="#fff"/>
  <rect x="0" y="72" width="124" height="34" rx="17" fill="url(#scroll-roll)"/>
  <ellipse cx="115" cy="89" rx="13" ry="17" fill="url(#scroll-end)"/>
</svg>}

export default async function Overview({searchParams}:{searchParams:Promise<{journey?:string}>}){
  const w=await workspace();
  // The overview is a summary: one failing source must not take the whole page down.
  // records() logs the underlying database error, so it stays visible in the server logs.
  const journey=await records().catch(()=>[] as Awaited<ReturnType<typeof records>>);
  // records() is capped at 50, so the alert's counts come from exact database totals, not that list.
  let evidence=0,verified=0,pending=journey.filter(r=>r.status==='Pending verification').length,unverified=journey.filter(r=>r.status==='Self-reported'||r.status==='Evidence submitted').length,opportunities:{id:string;title:string;location:string;type:string;work_mode:string}[]=[];
  if(!w.demo){const own=()=>w.db!.from('journey_records').select('id',{head:true,count:'exact'}).eq('user_id',w.user!.id).is('archived_at',null);
    const [e,v,p,u,o]=await Promise.all([w.db!.from('evidence').select('id',{head:true,count:'exact'}).eq('user_id',w.user!.id).is('withdrawn_at',null),own().eq('status','Verified'),own().eq('status','Pending verification'),own().in('status',['Self-reported','Evidence submitted']),w.db!.from('opportunities').select('id,title,location,type,work_mode').eq('status','published').gt('deadline',new Date().toISOString()).limit(3)]);
    [['evidence',e],['verified records',v],['pending records',p],['unverified records',u],['opportunities',o]].forEach(([name,r])=>{const err=(r as {error:{code?:string;message:string}|null}).error;if(err)console.error(`[workspace] overview ${name} query failed`,{code:err.code,message:err.message})});
    evidence=e.count||0;verified=v.count||0;opportunities=o.data||[];
    // Fall back to the loaded list's counts if a count query failed.
    if(!p.error)pending=p.count||0;if(!u.error)unverified=u.count||0}
  const pct=w.demo?0:completion(w.profile);
  const stepsLeft=w.demo?checklist.length:checklist.filter(k=>!w.profile[k as keyof typeof w.profile]).length;
  const name=w.demo?'Explore PROVEN':String(w.profile.full_name||'').trim()||'Welcome';
  const {journey:filter}=await searchParams;
  const active=groups.find(g=>g.key===filter);
  const shown=(active?journey.filter(r=>active.categories.includes(r.category)):journey).slice(0,8);
  const alert=pending?{n:String(pending),text:`You have ${pending} record${pending===1?'':'s'} in review`}
    :unverified?{n:String(unverified),text:`${unverified} record${unverified===1?'':'s'} ready to verify`}
    :{n:'+',text:journey.length?'Add your next achievement':'Add your first journey record'};
  const alertHref=pending||unverified?'/workspace/verification':'/workspace/journey/new';
  const workspaceId=w.demo?'PV-PREVIEW-0000':`PV-${w.user!.id.replace(/-/g,'').slice(0,10).toUpperCase()}`;
  const visibility=String(w.profile.visibility||'private');

  const setup=!w.demo&&!w.profile.onboarded_at;
  return <>{setup&&<section className="setup-banner" aria-labelledby="setup-title">
    <div><h2 id="setup-title">Finish setting up your Passport</h2><p>Four short steps: about you, your education, your first record and who can see your profile.</p></div>
    <div className="setup-banner-actions"><Link className="button small" href="/workspace/welcome">Continue setup</Link><SimpleAction payload={{action:'onboarding_dismiss'}} label="Not now"/></div>
  </section>}<div className="home">
    <section className="home-hero" aria-labelledby="home-name">
      <div className="home-hello">
        <p>Welcome back</p>
        <h1 id="home-name">{name}</h1>
      </div>
      <Link className="home-alert" href={alertHref}>
        <span className="home-alert-badge" aria-hidden="true"><SoftIcon name="receipt" size={40}/><b>{alert.n}</b></span>
        <span className="home-alert-text">{alert.text}</span>
        <ChevronRight size={18}/>
      </Link>
      <div className="home-card">
        <div className="home-card-top">
          <div>
            <h2>Profile <CountUp value={pct}/>% complete</h2>
            <p><SoftIcon name="clock" size={18}/>{stepsLeft?`${stepsLeft} step${stepsLeft===1?'':'s'} left to finish`:'Your introduction is complete'}</p>
          </div>
          <Scroll/>
        </div>
        <div className="home-card-foot">
          <span className="home-card-figure">{w.demo?'—':<CountUp value={journey.length}/>}<small>{journey.length===1?'record':'records'}{!w.demo&&<> · {evidence} evidence · {verified} verified</>}</small></span>
          <Link className="button" href="/workspace/profile">{pct===100?'View profile':'Complete profile'}</Link>
        </div>
      </div>
    </section>

    <section className="home-section home-services" aria-labelledby="services-title">
      <h2 id="services-title" className="home-h">Services</h2>
      <div className="home-chips">
        {services.map(([label,href,icon])=><Link key={href} href={href} className="home-chip"><SoftIcon name={icon} size={22}/>{label}</Link>)}
      </div>
    </section>

    <section className="home-section home-journey" aria-labelledby="journey-title">
      <div className="home-h-row">
        <h2 id="journey-title" className="home-h">Your journey</h2>
        <Link className="home-more" href="/workspace/journey">View all <ArrowUpRight size={14}/></Link>
      </div>
      {journey.length>0&&<nav className="segmented" aria-label="Filter journey records">
        <Link href="/workspace" scroll={false} className={active?undefined:'active'} aria-current={active?undefined:'true'}>{!active&&<SegPill/>}All</Link>
        {groups.map(g=><Link key={g.key} href={`/workspace?journey=${g.key}`} scroll={false} className={active?.key===g.key?'active':undefined} aria-current={active?.key===g.key?'true':undefined}>{active?.key===g.key&&<SegPill/>}{g.label}</Link>)}
      </nav>}
      {journey.length?(shown.length?<ul className="home-rail" key={active?.key||'all'}>
        {shown.map(r=>{const g=groupOf(r.category);return <li key={r.id}>
          <Link className={`home-story tone-${g?.tone||'slate'}`} href={w.demo?'/workspace/journey':`/workspace/journey/${r.id}`}>
            <span className="home-story-art" aria-hidden="true"><SoftIcon name={g?.icon||'folder'} size={120}/></span>
            <span className="home-story-tag">{r.category}</span>
            <span className="home-story-body">
              <h3>{r.title}</h3>
              <span><DateLabel date={r.start_date}/> · {r.status}{w.demo&&' · Illustrative'}</span>
            </span>
          </Link>
        </li>})}
        <li><Link className="home-story home-story-add" href="/workspace/journey/new"><span className="home-story-plus" aria-hidden="true"><Plus size={22}/></span><span>Add a record</span></Link></li>
      </ul>:<p className="home-empty-filter" key={active?.key}>No {active?.label.toLowerCase()} records yet.</p>)
      :<Empty title="Your journey starts with one record" description="A class project, an internship, a contribution. You already have a place to begin." href="/workspace/journey/new" label="Add your first record"/>}
    </section>

    <section className="home-section home-ids" aria-labelledby="ids-title">
      <h2 id="ids-title" className="home-h">Proven ID</h2>
      <div className="home-id-rail">
        <Link className="home-id" href="/workspace/profile">
          <span className="home-id-number">{workspaceId}</span>
          <span className="home-id-person">
            <Avatar id={w.demo?null:w.user!.id} name={name} path={w.demo?null:(w.profile as {avatar_path?:string|null}).avatar_path??null} size={58}/>
            <span><strong>{name}</strong><small>{w.demo?'Illustrative workspace':'Personal workspace'}</small></span>
          </span>
        </Link>
        <Link className="home-id home-id-alt" href="/workspace/settings">
          <span className="home-id-number">{visibility==='public'?'Public profile':visibility==='shared'?'Shared profile':'Private profile'}</span>
          <span className="home-id-person">
            <span className="home-id-lock" aria-hidden="true"><SoftIcon name="lock" size={26}/></span>
            <span><strong>You decide who sees what</strong><small>Manage privacy & sharing</small></span>
          </span>
        </Link>
      </div>
    </section>

    <section className="home-section home-opps" aria-labelledby="opps-title">
      <div className="home-h-row">
        <h2 id="opps-title" className="home-h">Opportunities</h2>
        <Link className="home-more" href="/workspace/opportunities">Explore <ArrowUpRight size={14}/></Link>
      </div>
      {opportunities.length?<ul className="home-places">{opportunities.map((o,i)=><li key={o.id}><Link className="home-place" href={`/workspace/opportunities/${o.id}`}>
        <span className={`home-place-thumb tone-${['blue','violet','cyan'][i%3]}`} aria-hidden="true"><SoftIcon name="briefcase" size={34}/></span>
        <span className="home-place-text"><span className="home-tag">{o.type}</span><h3>{o.title}</h3><span className="home-place-meta"><SoftIcon name="pin" size={17}/>{o.location} · {o.work_mode}</span></span>
      </Link></li>)}</ul>
      :<div className="home-place home-place-empty">
        <span className="home-place-thumb tone-slate" aria-hidden="true"><SoftIcon name="briefcase" size={34}/></span>
        <span className="home-place-text"><span className="home-tag grey">Coming up</span><h3>Your next opportunity is ahead.</h3><span className="home-place-meta">{w.demo?'Connect the platform to discover published opportunities.':'No open opportunities right now. Check back soon.'}</span></span>
      </div>}
    </section>

    <section className="home-section home-fit" aria-labelledby="fit-title">
      <h2 id="fit-title" className="home-h">PROVEN Fit</h2>
      <Link className="home-consult" href="/workspace/fit">
        <span className="home-consult-top">
          <span className="home-consult-avatar" aria-hidden="true"><SoftIcon name="target" size={34}/></span>
          <span><h3>Know where you stand</h3><span className="home-consult-tags"><span className="home-tag solid">Job check</span><span className="home-tag white">Requirement by requirement</span></span></span>
        </span>
        <span className="home-consult-list">
          <span><SoftIcon name="check" size={18}/><span>Paste a job posting link to score it against your Passport</span></span>
          <span><SoftIcon name="check" size={18}/><span>Verified evidence coverage <em>(shown separately)</em></span></span>
        </span>
      </Link>
    </section>
  </div></>}
