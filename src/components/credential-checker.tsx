'use client';
import {useCallback,useEffect,useState} from 'react';
type Result={valid?:boolean;error?:string;status?:string;signature?:string;issuer_name?:string|null;issuer_verified?:boolean;holder_name?:string|null;title?:string;valid_from?:string;valid_until?:string|null;credential?:unknown};
const day=(iso?:string|null)=>iso?new Date(iso).toLocaleDateString('en-NG',{day:'numeric',month:'long',year:'numeric',timeZone:'Africa/Lagos'}):'';
const explain:Record<string,string>={Suspended:'The issuer has suspended this credential.',Revoked:'The issuer has revoked this credential. It is permanently invalid.',Expired:'This credential has passed its expiry date.'};
export function CredentialChecker({initialId=''}:{initialId?:string}){
  const [id,setId]=useState(initialId);const [result,setResult]=useState<Result|null>(null);const [busy,setBusy]=useState(false);
  const check=useCallback(async(value:string)=>{const trimmed=value.trim();if(!trimmed)return;setBusy(true);setResult(null);try{const r=await fetch(`/api/credentials/check?id=${encodeURIComponent(trimmed)}`,{cache:'no-store'});const body=await r.json().catch(()=>({}));setResult(r.status===400&&body.fields?{valid:false,error:'That is not a credential ID. Credential IDs look like 5da7bc9d-ca04-4e33-ae03-e186ab57ac01.'}:r.status===404?{valid:false,error:'No credential has this ID. Check that it was copied in full.'}:body)}catch{setResult({valid:false,error:'Connection failed. No verification result is available.'})}finally{setBusy(false)}},[]);
  // A link such as /verify?id=… checks straight away.
  useEffect(()=>{if(initialId)void check(initialId)},[initialId,check]);
  const reason=result&&!result.valid?(result.error??(result.issuer_verified===false?'The issuing organisation is no longer verified on PROVEN.':explain[result.status??'']??'This credential is not currently valid.')):'';
  return <form className="form" onSubmit={e=>{e.preventDefault();void check(id)}}>
    <label className="field">Credential ID<input name="id" required value={id} onChange={e=>setId(e.target.value)} placeholder="e.g. 5da7bc9d-ca04-4e33-ae03-e186ab57ac01" autoComplete="off" spellCheck={false}/></label>
    <button className="button" disabled={busy}>{busy?'Checking…':'Check signature & current status'}</button>
    {result&&<div className={`credential-result ${result.valid?'form-success':'form-error'}`} role="status" aria-live="polite">
      <strong style={{fontSize:16}}>{result.valid?'✓ Valid credential':'✗ Not confirmed valid'}</strong>
      {reason&&<p>{reason}</p>}
      {result.title&&<dl>
        <dt>Achievement</dt><dd>{result.title}</dd>
        {result.holder_name&&<><dt>Holder</dt><dd>{result.holder_name}</dd></>}
        <dt>Issued by</dt><dd>{result.issuer_name??'Unknown organisation'}{result.issuer_verified?' (verified organisation)':' (no longer verified)'}</dd>
        <dt>Issued</dt><dd>{day(result.valid_from)}</dd>
        {result.valid_until&&<><dt>Valid until</dt><dd>{day(result.valid_until)}</dd></>}
        <dt>Current status</dt><dd>{result.status}</dd>
        <dt>Signature</dt><dd>{result.signature==='valid'?'Valid — issued by PROVEN’s configured issuer key':'Not checked'}</dd>
      </dl>}
      {result.credential!=null&&<details><summary>Technical details</summary><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',fontSize:11,marginTop:10}}>{JSON.stringify(result.credential,null,2)}</pre></details>}
    </div>}
  </form>}
