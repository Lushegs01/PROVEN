import Link from 'next/link';
import {ArrowUpRight,ArrowRight,Plus,Waypoints,FileCheck2,ShieldCheck,Shapes,Check,Sparkles,BriefcaseBusiness,LockKeyhole,UserRound} from 'lucide-react';
import {workspace,records} from '@/lib/workspace';
import {completion} from '@/lib/domain';
import {Badge,DateLabel,Empty} from '@/components/ui';
export default async function Overview(){const w=await workspace();const journey=await records();let evidence=0,verified=0,skills=0,opportunities:{id:string;title:string;location:string;type:string;work_mode:string}[]=[];if(!w.demo){const [e,v,s,o]=await Promise.all([w.db!.from('evidence').select('id',{head:true,count:'exact'}).eq('user_id',w.user!.id),w.db!.from('journey_records').select('id',{head:true,count:'exact'}).eq('user_id',w.user!.id).eq('status','Verified').is('archived_at',null),w.db!.from('profile_skills').select('skill_id',{head:true,count:'exact'}).eq('user_id',w.user!.id),w.db!.from('opportunities').select('id,title,location,type,work_mode').eq('status','published').gt('deadline',new Date().toISOString()).limit(3)]);evidence=e.count||0;verified=v.count||0;skills=s.count||0;opportunities=o.data||[]}const pct=w.demo?0:completion(w.profile);
  const firstName=String(w.profile.full_name||'').split(' ')[0]||'there';
  const ring=2*Math.PI*70;
  const stats=[
    {label:'Journey records',value:journey.length,icon:Waypoints,note:w.demo?'Your work, documented':'Active professional records',tone:'#0b56ae',bg:'#e8f2fe',href:'/workspace/journey'},
    {label:'Evidence attached',value:evidence,icon:FileCheck2,note:'The substance behind your story',tone:'#6d4bd8',bg:'#f0ebfd',href:'/workspace/evidence'},
    {label:'Verified records',value:verified,icon:ShieldCheck,note:'Independently reviewed claims',tone:'#11865a',bg:'#e3f6ec',href:'/workspace/verification'},
    {label:'Skills documented',value:skills,icon:Shapes,note:'Connect skills to your work',tone:'#c2690c',bg:'#fff0df',href:'/workspace/skills'},
  ];
  const checklist=[['Introduce yourself','full_name'],['Add a professional headline','headline'],['Tell your story','bio'],['Add your location','location']] as const;
  return <>
    <div className="section-heading">
      <div>
        <p className="eyebrow">YOUR PROGRESS, IN PERSPECTIVE</p>
        <h1>{w.demo?'A future worth documenting.':`Welcome back, ${firstName}.`}</h1>
        <p className="muted">Every experience adds to your story. Make this one count.</p>
      </div>
      <Link className="button small" href="/workspace/journey/new"><Plus size={16}/>Add a record</Link>
    </div>

    <section className="dash-hero" aria-labelledby="dash-hero-title">
      <div>
        <p className="eyebrow">YOUR PROFESSIONAL IDENTITY STARTS HERE</p>
        <h2 id="dash-hero-title">Good work deserves more than a line on a CV.</h2>
        <p>Bring your projects, experiences and skills together. Build a record that grows with you, one achievement at a time.</p>
        <div className="dash-hero-actions">
          <Link className="button small" href="/workspace/profile">Build your professional profile <ArrowUpRight size={15}/></Link>
          <Link className="button small ghost" href="/workspace/journey">Attach evidence to a record</Link>
        </div>
      </div>
      <div className="dash-ring" role="img" aria-label={`Profile ${pct}% complete`}>
        <svg viewBox="0 0 168 168" aria-hidden="true">
          <circle className="track" cx="84" cy="84" r="70"/>
          <circle className="value" cx="84" cy="84" r="70" strokeDasharray={ring} strokeDashoffset={ring*(1-pct/100)}/>
        </svg>
        <div className="dash-ring-label"><strong>{pct}%</strong><span>Profile<br/>complete</span></div>
      </div>
    </section>

    <section className="dash-stats" aria-label="Your professional record">
      {stats.map(s=><Link className="dash-stat" key={s.label} href={s.href} style={{'--tone':s.tone,'--tone-bg':s.bg} as React.CSSProperties}>
        <span className="dash-stat-icon"><s.icon size={20}/></span>
        <strong className={w.demo?'empty-value':undefined}>{w.demo?'—':s.value}</strong>
        <span>{s.label}</span>
        <small>{s.note}</small>
      </Link>)}
    </section>

    <div className="dash-grid">
      <div className="dash-col">
        <section className="panel">
          <div className="panel-header"><h2>Your professional journey</h2><Link href="/workspace/journey">View journey <ArrowUpRight size={14}/></Link></div>
          <div className="panel-body">
            {journey.length?<ol className="dash-timeline">{journey.slice(0,3).map(r=><li key={r.id}>
              <span className="dash-timeline-dot" aria-hidden="true"/>
              <Link className="dash-record" href={w.demo?'/workspace/journey':`/workspace/journey/${r.id}`}>
                <div className="dash-record-meta"><span>{r.category.toUpperCase()}</span><DateLabel date={r.start_date}/></div>
                <h3>{r.title}</h3>
                <p>{r.contribution}</p>
                <div className="timeline-tags"><Badge status={r.status}/>{w.demo&&<span className="chip">Illustrative record</span>}</div>
              </Link>
            </li>)}</ol>:<Empty title="Your journey starts with one record" description="A class project, an internship, a contribution. You already have a place to begin." href="/workspace/journey/new" label="Add your first record"/>}
          </div>
        </section>

        <section className="panel">
          <div className="panel-header"><h2>Make your next move</h2><Link href="/workspace/opportunities">Explore opportunities <ArrowUpRight size={14}/></Link></div>
          <div className="panel-body">
            {opportunities.length?opportunities.map(o=><Link className="dash-opportunity" href={`/workspace/opportunities/${o.id}`} key={o.id}>
              <span className="company-icon"><BriefcaseBusiness size={18}/></span>
              <div><h3>{o.title}</h3><p>{o.location} · {o.work_mode}</p></div>
              <span className="chip">{o.type}</span>
              <ArrowUpRight size={16}/>
            </Link>):<div className="dash-placeholder">
              <span className="company-icon"><BriefcaseBusiness size={20}/></span>
              <div><h3>Your next opportunity is ahead.</h3><p>{w.demo?'Connect the platform to discover published opportunities.':'No open opportunities right now. Check back soon.'}</p></div>
            </div>}
          </div>
        </section>
      </div>

      <div className="dash-col">
        <section className="panel">
          <div className="panel-header"><h2>Your profile, taking shape</h2><UserRound size={18} color="#0b56ae"/></div>
          <div className="panel-body">
            <p className="dash-profile-intro">Help people understand the person behind the work.</p>
            <div className="dash-progress-head"><span>Profile introduction</span><strong>{pct}%</strong></div>
            <div className="progress-bar" role="progressbar" aria-label="Profile completion" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><span style={{width:`${pct}%`}}/></div>
            <div className="dash-checklist">
              {checklist.map(([label,key])=>{const done=Boolean(w.profile[key])&&!w.demo;return <Link key={key} className={done?'done':''} href="/workspace/profile">
                <span className="dash-check" aria-hidden="true">{done&&<Check size={12} strokeWidth={3}/>}</span>
                <span>{label}</span>{done&&<span className="sr-only"> (done)</span>}
                <ArrowRight size={14}/>
              </Link>})}
            </div>
            <Link className="button secondary small dash-full" href="/workspace/profile">Complete your profile <ArrowRight size={14}/></Link>
            <div className="tip"><strong><Sparkles size={14}/>A stronger story starts with specifics.</strong>Tell people what you personally contributed, then connect the evidence that shows it.</div>
          </div>
        </section>

        <section className="panel dash-trust">
          <div className="panel-body">
            <span className="dash-trust-icon"><LockKeyhole size={20}/></span>
            <p className="eyebrow">TRUST, BY DESIGN</p>
            <h3>You decide who sees what.</h3>
            <p>Your profile starts private. Share selected records, set an expiry and stay in control.</p>
            <Link className="text-link" href="/workspace/settings">Manage privacy & sharing <ArrowUpRight size={14}/></Link>
          </div>
        </section>
      </div>
    </div>
  </>}
