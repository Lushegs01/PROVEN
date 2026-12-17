import Link from 'next/link';
import {ViewTransition} from 'react';
import {ArrowUpRight,ArrowRight,Plus,Waypoints,FileCheck2,ShieldCheck,Shapes,Check,Sparkles,BriefcaseBusiness,LockKeyhole,UserRound,FolderKanban,GraduationCap,ChevronRight,Target,type LucideIcon} from 'lucide-react';
import {workspace,records} from '@/lib/workspace';
import {completion} from '@/lib/domain';
import {Badge,DateLabel,Empty} from '@/components/ui';
import {CountUp} from '@/components/motion';

/** The active filter pill glides between tabs (a shared view transition, see .pill-morph in globals.css). */
const SegPill=()=><ViewTransition name="seg-pill" share="pill-morph" default="none"><span className="seg-pill" aria-hidden="true"/></ViewTransition>;

// Journey filter tabs on the overview. Each record category belongs to exactly one group.
const groups:{key:string;label:string;icon:LucideIcon;categories:string[]}[]=[
  {key:'projects',label:'Projects',icon:FolderKanban,categories:['Personal project','Academic project','Hackathon','Competition','Research','Open-source contribution','Entrepreneurship']},
  {key:'experience',label:'Experience',icon:BriefcaseBusiness,categories:['Internship','SIWES','Employment','Volunteering','Leadership','Community work']},
  {key:'learning',label:'Learning',icon:GraduationCap,categories:['Course','Training','Certification','Award','Publication']},
];
const groupOf=(category:string)=>groups.find(g=>g.categories.includes(category));

export default async function Overview({searchParams}:{searchParams:Promise<{journey?:string}>}){
  const w=await workspace();
  // The overview is a summary: one failing source must not take the whole page down.
  // records() logs the underlying database error, so it stays visible in the server logs.
  const journey=await records().catch(()=>[] as Awaited<ReturnType<typeof records>>);
  let evidence=0,verified=0,skills=0,opportunities:{id:string;title:string;location:string;type:string;work_mode:string}[]=[];
  if(!w.demo){const [e,v,s,o]=await Promise.all([w.db!.from('evidence').select('id',{head:true,count:'exact'}).eq('user_id',w.user!.id).is('withdrawn_at',null),w.db!.from('journey_records').select('id',{head:true,count:'exact'}).eq('user_id',w.user!.id).eq('status','Verified').is('archived_at',null),w.db!.from('profile_skills').select('skill_id',{head:true,count:'exact'}).eq('user_id',w.user!.id),w.db!.from('opportunities').select('id,title,location,type,work_mode').eq('status','published').gt('deadline',new Date().toISOString()).limit(3)]);
    [['evidence',e],['verified records',v],['profile skills',s],['opportunities',o]].forEach(([name,r])=>{const err=(r as {error:{code?:string;message:string}|null}).error;if(err)console.error(`[workspace] overview ${name} query failed`,{code:err.code,message:err.message})});
    evidence=e.count||0;verified=v.count||0;skills=s.count||0;opportunities=o.data||[]}
  const pct=w.demo?0:completion(w.profile);
  const firstName=String(w.profile.full_name||'').split(' ')[0]||'there';
  const ring=2*Math.PI*60;
  const {journey:filter}=await searchParams;
  const active=groups.find(g=>g.key===filter);
  const shown=(active?journey.filter(r=>active.categories.includes(r.category)):journey).slice(0,4);
  const stats=[
    {label:'Journey records',value:journey.length,icon:Waypoints,note:w.demo?'Your work, documented':'Active professional records',tone:'#1a6cf0',bg:'#eaf2ff',href:'/workspace/journey'},
    {label:'Evidence attached',value:evidence,icon:FileCheck2,note:'The substance behind your story',tone:'#7a4be0',bg:'#f1ebfd',href:'/workspace/evidence'},
    {label:'Verified records',value:verified,icon:ShieldCheck,note:'Independently reviewed claims',tone:'#17924f',bg:'#e6f6ed',href:'/workspace/verification'},
    {label:'Skills documented',value:skills,icon:Shapes,note:'Connect skills to your work',tone:'#c2650a',bg:'#fff3e4',href:'/workspace/skills'},
  ];
  const checklist=[['Introduce yourself','full_name'],['Add a profile photo','avatar_path'],['Add a professional headline','headline'],['Tell your story','bio'],['Add your location','location']] as const;
  return <>
    <div className="section-heading">
      <div>
        <p className="eyebrow">YOUR PROGRESS, IN PERSPECTIVE</p>
        <h1>{w.demo?<>A future worth <em>documenting.</em></>:<>Welcome back, <em>{firstName}.</em></>}</h1>
        <p className="muted">Every experience adds to your story. Make this one count.</p>
      </div>
      <Link className="button small" href="/workspace/journey/new"><Plus size={16}/>Add a record</Link>
    </div>

    <section className="dash-hero" aria-labelledby="dash-hero-title">
      <span className="dash-orb one" aria-hidden="true"/><span className="dash-orb two" aria-hidden="true"/>
      <div>
        <p className="eyebrow">YOUR PROFESSIONAL IDENTITY STARTS HERE</p>
        <h2 id="dash-hero-title">Good work deserves more than <em>a line on a CV.</em></h2>
        <p>Bring your projects, experiences and skills together. Build a record that grows with you, one achievement at a time.</p>
        <div className="dash-hero-actions">
          <Link className="button small" href="/workspace/profile">Build your professional profile <ArrowUpRight size={15}/></Link>
          <Link className="button small secondary" href="/workspace/journey">Attach evidence to a record</Link>
        </div>
      </div>
      <div className="dash-ring" role="img" aria-label={`Profile ${pct}% complete`}>
        <svg viewBox="0 0 140 140" aria-hidden="true">
          <defs><linearGradient id="ring-gradient" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#7fd3ff"/><stop offset=".5" stopColor="#6ea8ff"/><stop offset="1" stopColor="#b79bff"/></linearGradient></defs>
          <circle className="track" cx="70" cy="70" r="60"/>
          {pct>0&&<circle className="value" cx="70" cy="70" r="60" strokeDasharray={ring} strokeDashoffset={ring*(1-pct/100)} style={{'--len':ring} as React.CSSProperties}/>}
          <circle className="orbit" cx="70" cy="10" r="2.5"/>
        </svg>
        <div className="dash-ring-label"><strong><CountUp value={pct}/>%</strong><span>Profile<br/>complete</span></div>
      </div>
    </section>

    <section className="dash-stats" aria-label="Your professional record">
      {stats.map(s=><Link className="dash-stat" key={s.label} href={s.href} style={{'--tone':s.tone,'--tone-bg':s.bg} as React.CSSProperties}>
        <span className="dash-stat-top"><span>{s.label}</span><span className="dash-stat-icon"><s.icon size={15}/></span></span>
        <strong className={w.demo?'empty-value':undefined}>{w.demo?'—':<CountUp value={s.value}/>}</strong>
        <small>{s.note}</small>
      </Link>)}
    </section>

    <div className="dash-grid">
      <div className="dash-col">
        <section className="panel">
          <div className="panel-header"><h2>Your professional journey</h2><Link href="/workspace/journey">View all <ArrowUpRight size={14}/></Link></div>
          {journey.length>0&&<nav className="segmented" aria-label="Filter journey records">
            <Link href="/workspace" scroll={false} className={active?undefined:'active'} aria-current={active?undefined:'true'}>{!active&&<SegPill/>}All</Link>
            {groups.map(g=><Link key={g.key} href={`/workspace?journey=${g.key}`} scroll={false} className={active?.key===g.key?'active':undefined} aria-current={active?.key===g.key?'true':undefined}>{active?.key===g.key&&<SegPill/>}{g.label}</Link>)}
          </nav>}
          <div className="panel-body">
            {journey.length?(shown.length?<ul className="rows dash-list" key={active?.key||'all'}>{shown.map(r=>{const Icon=groupOf(r.category)?.icon||Waypoints;return <li key={r.id}>
              <Link href={w.demo?'/workspace/journey':`/workspace/journey/${r.id}`}>
                <span className="row-icon" aria-hidden="true"><Icon size={17}/></span>
                <div className="row-text"><h3>{r.title}</h3><p>{r.category} · <DateLabel date={r.start_date}/>{w.demo&&' · Illustrative record'}</p></div>
                <Badge status={r.status}/>
              </Link>
            </li>})}</ul>:<p className="dash-empty-filter" key={active?.key}><Sparkles size={15} color="var(--brand)"/>No {active?.label.toLowerCase()} records yet.</p>)
            :<Empty title="Your journey starts with one record" description="A class project, an internship, a contribution. You already have a place to begin." href="/workspace/journey/new" label="Add your first record"/>}
          </div>
        </section>

        <section className="panel">
          <div className="panel-header"><h2>Make your next move</h2><Link href="/workspace/opportunities">Explore <ArrowUpRight size={14}/></Link></div>
          <div className="panel-body">
            {opportunities.length?<ul className="rows">{opportunities.map(o=><li key={o.id}><Link href={`/workspace/opportunities/${o.id}`}>
              <span className="row-icon" aria-hidden="true"><BriefcaseBusiness size={17}/></span>
              <div className="row-text"><h3>{o.title}</h3><p>{o.location} · {o.work_mode}</p></div>
              <span className="chip">{o.type}</span>
            </Link></li>)}</ul>:<div className="dash-placeholder">
              <span className="company-icon"><BriefcaseBusiness size={18}/></span>
              <div><h3>Your next opportunity is ahead.</h3><p>{w.demo?'Connect the platform to discover published opportunities.':'No open opportunities right now. Check back soon.'}</p></div>
            </div>}
          </div>
        </section>
      </div>

      <div className="dash-col">
        <section className="panel">
          <div className="panel-header"><h2>Your profile, taking shape</h2><UserRound size={18} color="var(--brand)"/></div>
          <div className="panel-body">
            <p className="dash-profile-intro">Help people understand the person behind the work.</p>
            <div className="dash-progress-head"><span>Profile introduction</span><strong>{pct}%</strong></div>
            <div className="progress-bar" role="progressbar" aria-label="Profile completion" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><span style={{width:`${pct}%`}}/></div>
            <div className="dash-checklist">
              {checklist.map(([label,key])=>{const done=Boolean(w.profile[key])&&!w.demo;return <Link key={key} className={done?'done':''} href="/workspace/profile">
                <span className="dash-check" aria-hidden="true">{done&&<Check size={12} strokeWidth={3}/>}</span>
                <span>{label}</span>{done&&<span className="sr-only"> (done)</span>}
                <ChevronRight size={15}/>
              </Link>})}
            </div>
            <Link className="button secondary small dash-full" href="/workspace/profile">Complete your profile <ArrowRight size={14}/></Link>
            <div className="tip"><strong><Sparkles size={14}/>A stronger story starts with specifics.</strong>Tell people what you personally contributed, then connect the evidence that shows it.</div>
          </div>
        </section>

        <section className="panel dash-trust">
          <div className="panel-body">
            <span className="dash-trust-icon"><Target size={19}/></span>
            <p className="eyebrow">PROVEN FIT</p>
            <h3>Know where you stand before you apply.</h3>
            <p>Paste a job posting link and see how your Passport aligns with it, requirement by requirement.</p>
            <Link className="text-link" href="/workspace/fit">Check a job posting <ArrowUpRight size={14}/></Link>
          </div>
        </section>

        <section className="panel dash-trust">
          <div className="panel-body">
            <span className="dash-trust-icon"><LockKeyhole size={19}/></span>
            <p className="eyebrow">TRUST, BY DESIGN</p>
            <h3>You decide who sees what.</h3>
            <p>Your profile starts private. Share selected records, set an expiry and stay in control.</p>
            <Link className="text-link" href="/workspace/settings">Manage privacy & sharing <ArrowUpRight size={14}/></Link>
          </div>
        </section>
      </div>
    </div>
  </>}
