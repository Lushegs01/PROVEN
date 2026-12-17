'use client';
import {useCallback,useEffect,useState} from 'react';
import {useRouter} from 'next/navigation';
type Factor={id:string;status:string;friendly_name?:string};
type Note={kind:'ok'|'error';text:string};
async function call(init?:RequestInit){const r=await fetch('/api/mfa',init);const result=await r.json().catch(()=>({}));if(!r.ok)throw new Error(result.fields?.code||result.error||`The server could not complete this request (error ${r.status}). Please retry.`);return result}
const post=(body:Record<string,string>)=>call({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
/** Verifies a 6-digit code for a factor. Shared by Settings and the sign-in step. */
export function CodeForm({factorId,onVerified,label='Verify code'}:{factorId:string;onVerified:()=>void;label?:string}){const [busy,setBusy]=useState(false);const [error,setError]=useState('');return <form className="mfa-code" onSubmit={async e=>{e.preventDefault();setBusy(true);setError('');try{await post({action:'verify',factor_id:factorId,code:String(new FormData(e.currentTarget).get('code'))});onVerified()}catch(err){setError(err instanceof Error?err.message:'Unable to verify')}finally{setBusy(false)}}}><label className="field">6-digit code<input name="code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" required autoFocus aria-invalid={error?true:undefined}/></label>{error&&<p role="alert" className="form-error">{error}</p>}<button className="button small" disabled={busy}>{busy?'Checking…':label}</button></form>}
export function Mfa(){
  const router=useRouter();
  const [factors,setFactors]=useState<Factor[]>([]);const [verified,setVerified]=useState(false);const [loaded,setLoaded]=useState(false);
  const [enrolment,setEnrolment]=useState<{id:string;qr:string;secret:string}|null>(null);
  const [chosen,setChosen]=useState('');const [note,setNote]=useState<Note|null>(null);const [busy,setBusy]=useState(false);
  const load=useCallback(async()=>{try{const result=await call();const ready=(result.factors as Factor[]).filter(f=>f.status==='verified');setFactors(ready);setVerified(Boolean(result.verified));setChosen(c=>c||ready[0]?.id||'')}catch(e){setNote({kind:'error',text:e instanceof Error?e.message:'Unable to load your authenticators.'})}finally{setLoaded(true)}},[]);
  useEffect(()=>{void load()},[load]);
  const done=(text:string)=>{setNote({kind:'ok',text});setEnrolment(null);void load();router.refresh()};
  return <section className="panel lower-panel"><div className="panel-header"><h2>Authenticator & privileged access</h2></div><div className="panel-body">
    <p className="muted" style={{fontSize:11,marginBottom:15}}>Administrator, verifier and issuer actions need a session confirmed with an authenticator app. MFA confirms your session; it never grants a role.</p>
    {loaded&&<p role="status" className={verified?'form-success':'muted'} style={{fontSize:12}}>{verified?'This session is verified with your authenticator.':factors.length?'This session is not verified yet. Enter a code below.':'You have not set up an authenticator yet.'}</p>}
    {factors.length>0&&!verified&&!enrolment&&<>
      {factors.length>1&&<label className="field">Authenticator<select value={chosen} onChange={e=>setChosen(e.target.value)}>{factors.map(f=><option key={f.id} value={f.id}>{f.friendly_name||'Authenticator'}</option>)}</select></label>}
      {chosen&&<CodeForm factorId={chosen} onVerified={()=>done('Authenticator verified for this session. Your assigned permissions still apply.')}/>}
    </>}
    {!enrolment&&<div className="toolbar"><button type="button" className="button secondary small" disabled={busy} onClick={async()=>{setBusy(true);setNote(null);try{const r=await post({action:'enroll'});setEnrolment({id:r.id,qr:r.qr_code,secret:r.secret})}catch(e){setNote({kind:'error',text:e instanceof Error?e.message:'Unable to start setup.'})}finally{setBusy(false)}}}>{factors.length?'Add another authenticator':'Set up an authenticator'}</button></div>}
    {enrolment&&<div className="mfa-enrol">
      <p style={{fontSize:12}}>1. Scan this code with an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password…). Keep it private.</p>
      <img src={enrolment.qr.startsWith('data:')?enrolment.qr:`data:image/svg+xml;charset=utf-8,${encodeURIComponent(enrolment.qr)}`} alt="Private authenticator setup QR code" width={180} height={180}/>
      <p style={{fontSize:12}}>On this phone? Add the account by hand with this setup key:</p>
      <p className="mfa-secret"><code>{enrolment.secret.replace(/(.{4})/g,'$1 ').trim()}</code> <button type="button" className="button secondary small" onClick={()=>{void navigator.clipboard?.writeText(enrolment.secret).then(()=>setNote({kind:'ok',text:'Setup key copied.'}))}}>Copy key</button></p>
      <p style={{fontSize:12}}>2. Enter the 6-digit code the app shows.</p>
      <CodeForm factorId={enrolment.id} label="Finish setup" onVerified={()=>done('Authenticator set up and verified for this session.')}/>
      <button type="button" className="text-link" style={{marginTop:10}} onClick={()=>setEnrolment(null)}>Cancel setup</button>
    </div>}
    {note&&<p className={note.kind==='ok'?'form-success':'form-error'} role={note.kind==='ok'?'status':'alert'}>{note.text}</p>}
  </div></section>}
