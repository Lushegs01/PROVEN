import Link from 'next/link';
import {Link2,ListChecks,Scale,ShieldCheck,ArrowUpRight} from 'lucide-react';
import {workspace} from '@/lib/workspace';
import {SectionHeading} from '@/components/ui';
import {FitAnalyser} from '@/components/fit';
import {loadHistory,staleness,type HistoryRow} from '@/lib/fit/report';
import {loadPassportRows,buildPassport} from '@/lib/fit/passport';
import {band} from '@/lib/fit/policy';
import {aiConfigured,aiProvider,aiProviderLabel} from '@/lib/fit/ai';
import {FitDate,ScorePill} from './parts';
import './fit.css';

export const metadata={title:'PROVEN Fit'};

export default async function Fit(){
  const w=await workspace();
  let history:(HistoryRow&{outdated:string[]})[]=[];let loadError=false;
  if(!w.demo){
    try{
      const [rows,passport]=await Promise.all([loadHistory(w.db!,w.user!.id),loadPassportRows(w.db!,w.user!.id).then(r=>buildPassport(r))]);
      history=rows.map(r=>({...r,outdated:staleness(r,passport.fingerprint)}));
    }catch(e){loadError=true;console.error('[workspace] fit history failed',{code:(e as {code?:string}).code})}
  }
  const unconfigured=!w.demo&&!aiConfigured();
  return <>
    <SectionHeading eyebrow="PROVEN FIT" title="Find out where you stand." description="See how your PROVEN Passport aligns with any job opportunity before you apply."/>
    <div className="page-columns fit-columns">
      <div>
        {unconfigured&&<div className="notice">Requirement analysis isn’t configured on this deployment yet, so new analyses can’t run. Saved reports remain available.</div>}
        <FitAnalyser/>
        <p className="fit-disclosure"><ShieldCheck size={14} aria-hidden="true"/>Only the job posting’s text is sent to PROVEN’s AI provider, {aiProviderLabel()}, to identify requirements.{aiProvider()==='gemini'?' Google may use text sent through its free tier to improve its products.':''} Your Passport is never sent; it is compared on PROVEN’s servers by fixed, published rules. Reports are private to you.</p>

        <section className="fit-history" aria-labelledby="fit-history-title">
          <div className="fit-history-head"><h2 id="fit-history-title">Your analyses</h2>{history.length>1&&<span className="muted">Compare opportunities side by side</span>}</div>
          {loadError?<p className="form-error" role="alert">Your saved analyses couldn’t be loaded right now. Refresh to try again.</p>
          :history.length?<div className="fit-table-wrap"><table className="fit-table">
            <thead><tr><th scope="col">Opportunity</th><th scope="col">Score</th><th scope="col">Verified coverage</th><th scope="col">Analysed</th><th scope="col">Status</th></tr></thead>
            <tbody>{history.map(h=><tr key={h.id}>
              <th scope="row"><Link href={`/workspace/fit/${h.id}`}><strong>{h.job_title||'Untitled role'}</strong><span>{h.organisation||new URL(h.source_url).hostname}</span></Link></th>
              <td data-label="Score">{h.score==null?<span className="muted">No score</span>:<ScorePill score={h.score} label={band(h.score).label}/>}</td>
              <td data-label="Verified coverage">{h.verified_coverage==null?<span className="muted">—</span>:`${h.verified_coverage}%`}</td>
              <td data-label="Analysed"><FitDate date={h.created_at}/></td>
              <td data-label="Status">{h.status==='insufficient_job_data'?<span className="badge">Not enough job detail</span>:h.outdated.length?<span className="badge pending" title={h.outdated.join(' ')}>Outdated</span>:<span className="badge">Current</span>}</td>
            </tr>)}</tbody>
          </table></div>
          :<div className="fit-how">
            <h3>How PROVEN Fit works</h3>
            <ol>
              <li><span className="fit-how-icon"><Link2 size={16}/></span><div><strong>Paste a link</strong><p>Use any public job posting. PROVEN retrieves the description; if a site blocks that, you can paste the text instead.</p></div></li>
              <li><span className="fit-how-icon"><ListChecks size={16}/></span><div><strong>Requirements are identified</strong><p>Each requirement is labelled essential, preferred, nice to have or an eligibility condition, and quoted from the posting.</p></div></li>
              <li><span className="fit-how-icon"><Scale size={16}/></span><div><strong>Your Passport is compared</strong><p>Every match is traced to a real record in your Passport. You get a 0–100 compatibility score, how much of it is independently verified, and concrete next steps.</p></div></li>
            </ol>
            <p className="muted">The score measures documented alignment between your Passport and the posting. It is not a prediction of interviews or offers. <Link className="text-link" href="/workspace/journey/new">Add to your journey <ArrowUpRight size={13}/></Link></p>
          </div>}
        </section>
      </div>
      <aside className="panel fit-method">
        <div className="panel-header"><h2>How the score is calculated</h2></div>
        <div className="panel-body">
          <p>Each requirement is weighted by its category and priority, then marked fully supported (1), partially supported (½) or not currently evidenced (0) by your records.</p>
          <ul>
            <li><span>Skills</span><b>35%</b></li><li><span>Experience</span><b>20%</b></li><li><span>Projects & achievements</span><b>15%</b></li><li><span>Assessments</span><b>15%</b></li><li><span>Education & certifications</span><b>10%</b></li><li><span>Industry & domain</span><b>5%</b></li>
          </ul>
          <p>Essential requirements count 1.5×, preferred 1×, nice-to-have ½×. Categories a posting doesn’t ask about are left out, not counted against you. Eligibility conditions such as work authorisation are shown separately and never folded into the score.</p>
          <p><strong>Verified Evidence Coverage</strong> is a separate figure: the share of your matched requirements supported by independently verified records, valid credentials or assessor-evaluated results.</p>
        </div>
      </aside>
    </div>
  </>;
}
