import Link from 'next/link';
import {notFound} from 'next/navigation';
import {ArrowLeft,ArrowUpRight,ShieldCheck,AlertTriangle,CircleHelp,CheckCircle2,Sparkles,ExternalLink} from 'lucide-react';
import {z} from 'zod';
import {workspace} from '@/lib/workspace';
import {loadReport,staleness,type RequirementRow} from '@/lib/fit/report';
import {loadPassportRows,buildPassport} from '@/lib/fit/passport';
import {band} from '@/lib/fit/policy';
import {FitAnalyser,ReanalyseButton,DeleteAnalysisButton} from '@/components/fit';
import {FitDate,Meter,tone} from '../parts';
import {AiDisclosure} from '../disclosure';
import '../fit.css';

export const metadata={title:'PROVEN Fit report'};

const priorityLabels:Record<string,string>={essential:'Essential',preferred:'Preferred',nice_to_have:'Nice to have',eligibility:'Eligibility',informational:'Informational'};
const statusLabels:Record<string,{label:string;cls:string}>={full:{label:'Fully matched',cls:'full'},partial:{label:'Partially matched',cls:'partial'},none:{label:'Not currently evidenced',cls:'none'},unassessable:{label:'Unable to assess',cls:'muted'},eligibility_concern:{label:'Potential eligibility concern',cls:'concern'},eligibility_unknown:{label:'Check yourself',cls:'muted'},eligibility_met:{label:'Condition recorded',cls:'full'},informational:{label:'Informational',cls:'muted'}};
const evidenceLabels:Record<string,string>={verified:'Independently verified',evidence_attached:'Evidence attached, not verified',self_reported:'Self-reported',partial:'Partially supported',expired_invalid:'Expired or invalid',none:'Not evidenced'};
const methodLabels:Record<string,string>={json_ld:'Retrieved from the posting’s structured job data',html:'Retrieved from the posting page',rendered:'Retrieved by rendering the posting page','provider:greenhouse':'Retrieved via the Greenhouse job board','provider:lever':'Retrieved via the Lever job board','provider:ashby':'Retrieved via the Ashby job board',manual:'Job description pasted by you'};

function Requirement({r}:{r:RequirementRow}){
  const s=statusLabels[r.match_status]??{label:r.match_status,cls:'muted'};
  return <li className={`fit-req ${s.cls}`}>
    <div className="fit-req-head"><span className={`fit-status ${s.cls}`}>{s.label}</span><span className="chip">{priorityLabels[r.priority]??r.priority}</span>{r.weight>0&&<span className="fit-weight" title="Share of the compatibility score">{(r.weight*100).toFixed(1)}% of score</span>}</div>
    <h4>{r.description}</h4>
    <p>{r.explanation}</p>
    {r.evidence.length>0&&<ul className="fit-evidence" aria-label="Supporting Passport records">{r.evidence.map(e=><li key={`${e.type}:${e.id}`}><Link href={e.href}>{e.label}</Link><span className={`fit-ev ${e.evidence}`}>{e.evidence==='verified'&&<ShieldCheck size={12}/>}{evidenceLabels[e.evidence]??e.evidence}</span></li>)}</ul>}
    {r.source_quote&&<details className="fit-quote"><summary>From the posting</summary><blockquote>{r.source_quote}</blockquote></details>}
  </li>;
}

export default async function FitReport({params}:{params:Promise<{id:string}>}){
  const {id}=await params;
  if(!z.uuid().safeParse(id).success)notFound();
  const w=await workspace();if(w.demo)notFound();
  const [report,passport]=await Promise.all([loadReport(w.db!,w.user!.id,id),loadPassportRows(w.db!,w.user!.id).then(r=>buildPassport(r)).catch(()=>null)]);
  if(!report)notFound();
  const a=report.analysis;const meta=a.job_metadata;
  const outdated=staleness(a,passport?.fingerprint??null);
  const completed=a.status==='completed'&&a.score!=null;
  const b=completed?band(a.score!):null;
  const scored=report.requirements.filter(r=>r.fulfilment!=null);
  const others=report.requirements.filter(r=>r.fulfilment==null&&!r.match_status.startsWith('eligibility'));
  const concerns=a.eligibility.filter(e=>e.status!=='met');
  const counts=a.passport_snapshot.counts;
  const thinPassport=counts&&(counts.experience+counts.project+counts.learning+counts.credential+counts.assessment)===0;
  const host=(()=>{try{return new URL(a.source_url).hostname}catch{return a.source_url}})();
  const method=String(a.retrieval?.method??a.job_source);
  return <>
    <Link href="/workspace/fit" className="text-link fit-back"><ArrowLeft size={14}/>All analyses</Link>
    <header className="fit-report-head">
      <div>
        <p className="eyebrow">PROVEN FIT REPORT</p>
        <h1>{a.job_title||'Untitled role'}</h1>
        <p className="muted">{[a.organisation,meta.location,meta.employment_type,meta.work_arrangement].filter(Boolean).join(' · ')||host}</p>
        <p className="fit-source"><a href={a.source_url} target="_blank" rel="noopener noreferrer nofollow" className="text-link">{host}<ExternalLink size={12}/></a><span>Analysed <FitDate date={a.created_at} withTime/></span><span>Methodology {a.scoring_policy_version}</span></p>
      </div>
      <div className="fit-report-actions"><ReanalyseButton id={a.id}/><DeleteAnalysisButton id={a.id} redirect="/workspace/fit"/></div>
    </header>

    {outdated.length>0&&<div className="notice"><AlertTriangle size={15}/><span>{outdated.join(' ')} This report is kept exactly as it was. Choose <b>Reanalyse</b> to score the same requirements against your Passport as it is now.</span></div>}
    {a.reanalysis_of&&<p className="muted fit-lineage">Reanalysis of <Link className="text-link" href={`/workspace/fit/${a.reanalysis_of}`}>an earlier report</Link>, using the same extracted requirements.</p>}
    {thinPassport&&<div className="notice"><CircleHelp size={15}/><span>Your Passport has no journey records, credentials or assessment results yet, so most requirements can only show as “not currently evidenced”. <Link href="/workspace/journey/new">Add your projects and experience</Link> to get a meaningful comparison.</span></div>}

    {completed?<section className="fit-score-card" aria-labelledby="fit-score-title">
      <div className="fit-score-main">
        <h2 id="fit-score-title">Your Compatibility Score</h2>
        <p className={`fit-score-value ${tone(a.score!)}`}><strong>{a.score}</strong><span>/ 100</span></p>
        <Meter value={a.score!} label={`Compatibility ${a.score} out of 100`}/>
        <p className="fit-band">{b!.label}</p>
        <p>{b!.summary}</p>
      </div>
      <div className="fit-score-side">
        <h3>Verified Evidence Coverage</h3>
        {a.verified_coverage==null?<p className="muted">No requirements are matched yet, so there is nothing to verify.</p>:<>
          <p className="fit-coverage-value"><strong>{a.verified_coverage}%</strong></p>
          <Meter value={a.verified_coverage} variant="coverage" label={`Verified evidence coverage ${a.verified_coverage} percent`}/>
          <p className="muted">of your matched alignment is supported by independently verified records, valid credentials or assessor-evaluated results.</p>
        </>}
      </div>
      <p className="fit-disclaimer">This score measures documented alignment between your PROVEN Passport and the job requirements. It is not a probability of receiving an interview or job offer.</p>
    </section>:<section className="fit-score-card insufficient">
      <div className="fit-score-main"><h2>No score for this posting</h2><p>{report.requirements.length?`PROVEN identified ${report.requirements.length} requirement${report.requirements.length===1?'':'s'}, but too few of them could be checked against Passport records to produce a fair score.`:'PROVEN could not identify assessable requirements in this job description.'} If the description PROVEN analysed is incomplete, correct it below.</p></div>
    </section>}

    {a.eligibility.length>0&&<section className="panel fit-section" aria-labelledby="fit-elig">
      <div className="panel-header"><h2 id="fit-elig">Eligibility conditions</h2><span className="muted">Shown separately; not part of the score</span></div>
      <div className="panel-body"><ul className="fit-elig-list">{[...concerns,...a.eligibility.filter(e=>e.status==='met')].map((e,i)=><li key={i} className={e.status}>{e.status==='concern'?<AlertTriangle size={16}/>:e.status==='met'?<CheckCircle2 size={16}/>:<CircleHelp size={16}/>}<div><strong>{e.description}</strong><p>{e.explanation}</p></div></li>)}</ul></div>
    </section>}

    {completed&&a.category_breakdown.length>0&&<section className="panel fit-section" aria-labelledby="fit-cats">
      <div className="panel-header"><h2 id="fit-cats">Where the score comes from</h2></div>
      <div className="panel-body"><ul className="fit-cats">{a.category_breakdown.map(c=><li key={c.dimension}>
        <div><span>{c.label}</span><b>{c.points} <small>of {c.maxPoints} points</small></b></div>
        <Meter value={c.maxPoints?c.points/c.maxPoints*100:0} variant="category" label={`${c.label}: ${c.points} of ${c.maxPoints} points`}/>
        <small className="muted">{c.requirements} requirement{c.requirements===1?'':'s'}</small>
      </li>)}</ul>
      {a.category_breakdown.length<6&&<p className="muted fit-note">Categories this posting doesn’t ask about are left out and their weight is shared among the others.</p>}</div>
    </section>}

    <div className="fit-two">
      <section className="panel fit-section" aria-labelledby="fit-strengths">
        <div className="panel-header"><h2 id="fit-strengths">Where Your Passport Stands Out</h2><Sparkles size={17} color="var(--brand)"/></div>
        <div className="panel-body">{a.strengths.length?<ul className="fit-strengths">{a.strengths.map(s=><li key={s.requirement_id}><strong>{s.description}</strong><p>{s.explanation}</p>{s.evidence.length>0&&<p className="fit-records">{s.evidence.slice(0,3).map(e=><Link key={e.id} href={e.href}>{e.label}</Link>)}</p>}</li>)}</ul>:<p className="muted">No requirement is fully supported by your current records yet.</p>}</div>
      </section>
      <section className="panel fit-section" aria-labelledby="fit-improve">
        <div className="panel-header"><h2 id="fit-improve">What Could Make Your Passport Stronger</h2></div>
        <div className="panel-body">{a.recommendations.length?<ul className="fit-recs">{a.recommendations.map((r,i)=><li key={i}><strong>{r.title}</strong><p>{r.detail}</p><p className="fit-actions">{r.actions.map(x=><Link key={x.label} className="text-link" href={x.href}>{x.label}<ArrowUpRight size={12}/></Link>)}</p></li>)}</ul>:<p className="muted">No specific gaps were found for this posting.</p>}
        <p className="muted fit-note">Only add work you have genuinely done. PROVEN records are evidence-based, and verification checks them.</p></div>
      </section>
    </div>

    <section className="fit-section" aria-labelledby="fit-reqs">
      <h2 id="fit-reqs" className="fit-h2">Requirement by requirement</h2>
      {scored.length>0&&<ul className="fit-reqs">{scored.map(r=><Requirement key={r.position} r={r}/>)}</ul>}
      {others.length>0&&<details className="fit-more"><summary>{others.length} requirement{others.length===1?'':'s'} not scored</summary><ul className="fit-reqs">{others.map(r=><Requirement key={r.position} r={r}/>)}</ul></details>}
    </section>

    <section className="panel fit-section" aria-labelledby="fit-job">
      <div className="panel-header"><h2 id="fit-job">The opportunity analysed</h2></div>
      <div className="panel-body">
        <dl className="fit-job">
          {[['Job title',a.job_title],['Organisation',a.organisation],['Location',meta.location],['Employment type',meta.employment_type],['Experience level',meta.experience_level],['Work arrangement',meta.work_arrangement],['Posted',meta.date_posted],['Application deadline',meta.application_deadline],['Salary',meta.salary],['Source',methodLabels[method]??method]].filter(([,v])=>v).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
        </dl>
        {meta.truncated&&<p className="muted fit-note">The posting was very long, so only the first 40,000 characters were analysed.</p>}
        {meta.requirements_dropped?.ungrounded>0&&<p className="muted fit-note">{meta.requirements_dropped.ungrounded} suggested requirement{meta.requirements_dropped.ungrounded===1?' was':'s were'} discarded because {meta.requirements_dropped.ungrounded===1?'it':'they'} could not be found in the posting text.</p>}
        <details className="fit-description"><summary>View the job description PROVEN analysed</summary><div>{a.job_description}</div></details>
        <details className="fit-correct"><summary>Correct or supplement the job description</summary><FitAnalyser correction initialUrl={a.source_url} initialDescription={a.job_description} initialTitle={a.job_title} initialOrganisation={a.organisation}/><AiDisclosure/></details>
      </div>
    </section>
  </>;
}
