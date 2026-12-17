'use client';
import {useState,useRef,useId} from 'react';
import {useRouter} from 'next/navigation';
import {ArrowUpRight,Check,LoaderCircle,RotateCcw,Trash2,Link2} from 'lucide-react';

/** Client side of PROVEN Fit. All scoring happens on the server; these components only send a link or text. */
type Stage='validating'|'retrieving'|'rendering'|'extracting'|'passport'|'evaluating'|'saving';
type Event={type:'stage';stage:Stage}|{type:'retrieval_failed';reason:string;message:string;url:string}|{type:'error';code:string;message:string}|{type:'complete';id:string;status:string};
const stageLabels:Record<Stage,string>={validating:'Validating job link',retrieving:'Retrieving job posting',rendering:'Rendering the job page',extracting:'Extracting role requirements',passport:'Analysing your PROVEN Passport',evaluating:'Evaluating evidence and compatibility',saving:'Preparing your report'};
const MIN_MANUAL=200;

/** Sends one analysis request and reads the server's progress events as they arrive. */
async function stream(body:Record<string,unknown>,onEvent:(e:Event)=>void){
  let response:Response;
  try{response=await fetch('/api/compatibility/analyze',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})}
  catch{throw new Error('Connection failed. Your link has been kept; retry when you are online.')}
  if(!response.ok||!response.body){let message=`The server could not start the analysis (error ${response.status}).`;try{const j=await response.json();if(typeof j.error==='string')message=j.error}catch{/* not JSON */}throw new Error(message)}
  const reader=response.body.getReader();const decoder=new TextDecoder();let buffer='';let finished=false;
  for(;;){
    const {done,value}=await reader.read();
    buffer+=decoder.decode(value??new Uint8Array(),{stream:!done});
    let nl;while((nl=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,nl).trim();buffer=buffer.slice(nl+1);if(!line)continue;try{const e=JSON.parse(line) as Event;if(e.type!=='stage')finished=true;onEvent(e)}catch{/* ignore a malformed line */}}
    if(done)break;
  }
  if(!finished)throw new Error('The connection closed before the analysis finished. Nothing was saved; please try again.');
}

function Progress({stages,active}:{stages:Stage[];active:boolean}){
  if(!stages.length)return null;
  return <ol className="fit-progress" aria-label="Analysis progress">{stages.map((s,i)=>{const current=active&&i===stages.length-1;return <li key={s} className={current?'current':'done'} aria-current={current?'step':undefined}>{current?<LoaderCircle className="spin" size={14}/>:<Check size={14} strokeWidth={3}/>}<span>{stageLabels[s]}</span></li>})}</ol>;
}

export function FitAnalyser({initialUrl='',initialDescription='',initialTitle='',initialOrganisation='',correction=false}:{initialUrl?:string;initialDescription?:string;initialTitle?:string;initialOrganisation?:string;correction?:boolean}){
  const router=useRouter();const ids=useId();
  const [url,setUrl]=useState(initialUrl);
  const [manual,setManual]=useState(correction);
  const [description,setDescription]=useState(initialDescription);
  const [title,setTitle]=useState(initialTitle);const [organisation,setOrganisation]=useState(initialOrganisation);
  const [busy,setBusy]=useState(false);const [stages,setStages]=useState<Stage[]>([]);
  const [error,setError]=useState('');const [failure,setFailure]=useState<{reason:string;message:string}|null>(null);
  const manualRef=useRef<HTMLTextAreaElement>(null);
  async function run(e:React.FormEvent){
    e.preventDefault();if(busy)return;
    setBusy(true);setError('');setStages([]);if(!manual)setFailure(null);
    const body:Record<string,unknown>={url:url.trim()};
    if(manual){body.description=description;if(title.trim())body.title=title.trim();if(organisation.trim())body.organisation=organisation.trim()}
    try{await stream(body,ev=>{
      if(ev.type==='stage')setStages(s=>s.includes(ev.stage)?s:[...s,ev.stage]);
      else if(ev.type==='retrieval_failed'){setFailure({reason:ev.reason,message:ev.message});setManual(true);setTimeout(()=>manualRef.current?.focus(),50)}
      else if(ev.type==='error')setError(ev.message);
      else if(ev.type==='complete'){router.push(`/workspace/fit/${ev.id}`);router.refresh()}
    })}catch(err){setError(err instanceof Error?err.message:'The analysis could not be completed.')}finally{setBusy(false)}
  }
  const tooShort=manual&&description.trim().length<MIN_MANUAL;
  return <form className="form fit-form" onSubmit={run} aria-busy={busy||undefined}>
    {!correction&&<label className="field fit-url-field" htmlFor={`${ids}-url`}>Paste a job posting link
      <span className="fit-url-input"><Link2 size={17} aria-hidden="true"/><input id={`${ids}-url`} name="url" type="url" inputMode="url" autoComplete="url" required maxLength={2048} placeholder="https://company.com/careers/software-engineer-intern" value={url} onChange={e=>{setUrl(e.target.value);setError('');if(failure){setFailure(null);setManual(false)}}} onInvalid={e=>{e.preventDefault();setError(e.currentTarget.validity.valueMissing?'Paste the link to the job posting.':'Enter the full link, starting with https://.')}} aria-invalid={error&&!busy?true:undefined} disabled={busy}/></span>
    </label>}
    {!correction&&!manual&&<p className="muted fit-help">Paste a public job posting URL. PROVEN will retrieve the available job description and compare its requirements with your Professional Passport.</p>}
    {failure&&<div className="form-error" role="alert"><strong>PROVEN could not access the job description.</strong><span>{failure.message} You can paste the description below instead; the original link is kept with your report.</span></div>}
    {manual&&<div className="fit-manual">
      {correction?<p className="muted fit-help">Correct or supplement the job description PROVEN analysed. A new report is created; the original stays unchanged in your history.</p>:!failure&&<p className="muted fit-help">Paste the job description exactly as the employer published it.</p>}
      <div className="form-grid">
        <label className="field">Job title <small>(optional)</small><input value={title} maxLength={300} onChange={e=>setTitle(e.target.value)} disabled={busy}/></label>
        <label className="field">Organisation <small>(optional)</small><input value={organisation} maxLength={300} onChange={e=>setOrganisation(e.target.value)} disabled={busy}/></label>
      </div>
      <label className="field">Job description<textarea ref={manualRef} rows={10} value={description} onChange={e=>setDescription(e.target.value)} maxLength={40000} required disabled={busy} aria-describedby={`${ids}-count`}/><small id={`${ids}-count`}>{description.trim().length<MIN_MANUAL?`At least ${MIN_MANUAL} characters (${description.trim().length} so far).`:`${description.trim().length.toLocaleString()} characters.`}</small></label>
    </div>}
    <Progress stages={stages} active={busy}/>
    {error&&<p className="form-error" role="alert">{error}</p>}
    <div className="form-actions">
      <button className="button" disabled={busy||!url.trim()||tooShort}>{busy?<LoaderCircle className="spin" size={15}/>:null}{busy?'Analysing…':correction?'Analyse corrected description':'Analyse my compatibility'}<ArrowUpRight size={15}/></button>
      {!correction&&!busy&&(manual?<button type="button" className="text-button" onClick={()=>{setManual(false);setFailure(null)}}>Retrieve from the link instead</button>:<button type="button" className="text-button" onClick={()=>setManual(true)}>Paste the description instead</button>)}
    </div>
  </form>;
}

export function ReanalyseButton({id,label='Reanalyse'}:{id:string;label?:string}){
  const router=useRouter();const [busy,setBusy]=useState(false);const [stages,setStages]=useState<Stage[]>([]);const [error,setError]=useState('');
  return <div className="fit-inline-action">
    <button className="button small" disabled={busy} onClick={async()=>{setBusy(true);setError('');setStages([]);try{await stream({reanalyse_of:id},ev=>{if(ev.type==='stage')setStages(s=>[...s,ev.stage]);else if(ev.type==='error')setError(ev.message);else if(ev.type==='complete'){router.push(`/workspace/fit/${ev.id}`);router.refresh()}})}catch(e){setError(e instanceof Error?e.message:'Reanalysis failed.')}finally{setBusy(false)}}}>{busy?<LoaderCircle className="spin" size={14}/>:<RotateCcw size={14}/>}{busy?'Reanalysing…':label}</button>
    <Progress stages={stages} active={busy}/>
    {error&&<p className="form-error" role="alert">{error}</p>}
  </div>;
}

export function DeleteAnalysisButton({id,redirect}:{id:string;redirect?:string}){
  const router=useRouter();const [busy,setBusy]=useState(false);const [error,setError]=useState('');
  return <><button className="button secondary small" disabled={busy} onClick={async()=>{if(!window.confirm('Delete this analysis from your history? This cannot be undone.'))return;setBusy(true);setError('');try{const r=await fetch(`/api/compatibility/${id}`,{method:'DELETE'});if(!r.ok){let m=`Could not delete (error ${r.status}).`;try{const j=await r.json();if(j.error)m=j.error}catch{/* not JSON */}throw new Error(m)}if(redirect)router.push(redirect);router.refresh()}catch(e){setError(e instanceof Error?e.message:'Could not delete.')}finally{setBusy(false)}}} aria-label="Delete this analysis"><Trash2 size={14}/>{busy?'Deleting…':'Delete'}</button>{error&&<p className="form-error" role="alert">{error}</p>}</>;
}
