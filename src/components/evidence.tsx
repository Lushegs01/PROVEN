'use client';
import {useCallback,useEffect,useId,useMemo,useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import {AlertTriangle,Camera,Check,Download,ExternalLink,Eye,FileAudio,FileText,FileVideo,Image as ImageIcon,Link2,LoaderCircle,Paperclip,Pencil,RotateCcw,Trash2,Upload,Video,X} from 'lucide-react';
import {ACCEPT_ATTRIBUTE,checkSummary,EVIDENCE_CATEGORIES,REVIEW_OUTCOMES,EVIDENCE_FORMATS,STATE_TEXT,categoryLabel,detectFormat,evidenceState,formatBytes,formatFor,reviewLabel,suggestedCategory,defaultLimits,type EvidenceLimits,type EvidenceFormat,type EvidenceRow,type MediaKind} from '@/lib/evidence/formats';
import {SIGNATURE_BYTES,signatureMatches} from '@/lib/evidence/signature.js';
import './evidence.css';

export type {EvidenceLimits};

type ItemStatus='selected'|'checking'|'uploading'|'finishing'|'failed'|'done';
export type StagedFile={key:string;file:File;format:EvidenceFormat;description:string;category:string;status:ItemStatus;progress:number;error?:string;id?:string;preview?:string;stored?:EvidenceRow;
  /** Refused in the browser (type, size or contents); it can never be uploaded, only removed. */refused?:'type'|'file'};
export type StagedLink={key:string;label:string;url:string;description:string;status:'selected'|'saving'|'failed'|'done';error?:string};
type ApiError={error?:string};

async function api<T>(url:string,init?:RequestInit):Promise<T>{
  let response:Response;
  try{response=await fetch(url,{...init,headers:{'Content-Type':'application/json',...init?.headers}})}catch{throw new Error('Connection failed. Your files are still selected; retry when you are online.')}
  let body:unknown={};try{body=await response.json()}catch{/* not JSON */}
  if(!response.ok)throw Object.assign(new Error((body as ApiError).error||`The server could not complete this request (error ${response.status}). Retry.`),{status:response.status});
  return body as T;
}
const hex=(buffer:ArrayBuffer)=>Array.from(new Uint8Array(buffer),b=>b.toString(16).padStart(2,'0')).join('');
const kindIcon=(kind:MediaKind|'link',size=18)=>kind==='image'?<ImageIcon size={size}/>:kind==='video'?<FileVideo size={size}/>:kind==='audio'?<FileAudio size={size}/>:kind==='link'?<Link2 size={size}/>:<FileText size={size}/>;

/** PUTs the file to its signed storage URL, reporting progress. Cancelling aborts the request. */
function putFile(url:string,file:File,mime:string,onProgress:(p:number)=>void,register:(abort:()=>void)=>void){
  return new Promise<void>((resolve,reject)=>{
    const xhr=new XMLHttpRequest();register(()=>xhr.abort());
    xhr.open('PUT',url);xhr.setRequestHeader('Content-Type',mime);xhr.setRequestHeader('x-upsert','false');xhr.setRequestHeader('cache-control','max-age=3600');
    xhr.timeout=30*60*1000;
    xhr.upload.onprogress=e=>{if(e.lengthComputable)onProgress(Math.min(99,Math.round(e.loaded/e.total*100)))};
    xhr.onload=()=>xhr.status>=200&&xhr.status<300?resolve():reject(new Error(xhr.status===409?'ALREADY_STORED':xhr.status===413?'The file is larger than storage accepts.':'Upload failed. Retry to continue.'));
    xhr.onerror=()=>reject(new Error('Connection interrupted. Retry when you are online; the file is still selected.'));
    xhr.ontimeout=()=>reject(new Error('The upload took too long. Retry on a steadier connection.'));
    xhr.onabort=()=>reject(new Error('Upload cancelled.'));
    xhr.send(file);
  });
}

/** Staged files and links plus the upload pipeline: check → hash → start → upload → finish. */
export function useEvidenceQueue(limits:EvidenceLimits=defaultLimits){
  const [files,setFiles]=useState<StagedFile[]>([]);
  const [links,setLinks]=useState<StagedLink[]>([]);
  const aborts=useRef(new Map<string,()=>void>());
  const filesRef=useRef(files);filesRef.current=files;
  const patch=useCallback((key:string,change:Partial<StagedFile>)=>setFiles(list=>list.map(f=>f.key===key?{...f,...change}:f)),[]);
  useEffect(()=>()=>{filesRef.current.forEach(f=>f.preview&&URL.revokeObjectURL(f.preview))},[]);

  const add=useCallback(async(selected:FileList|File[])=>{
    const additions:StagedFile[]=[];
    for(const file of Array.from(selected)){
      const key=`${file.name}:${file.size}:${file.lastModified}:${Math.random().toString(36).slice(2)}`;
      const format=detectFormat(file.name,file.type);
      const limit=format&&limits.formats.find(f=>f.mime_type===format.mime&&f.enabled);
      const base={key,file,description:'',progress:0} as const;
      if(!format||!limit){additions.push({...base,format:format??EVIDENCE_FORMATS[EVIDENCE_FORMATS.length-1],category:'other',status:'failed',refused:'type',error:'This file type is not accepted.'});continue}
      if(file.size<1){additions.push({...base,format,category:suggestedCategory(format.kind),status:'failed',refused:'file',error:'This file is empty.'});continue}
      if(file.size>limit.max_bytes){additions.push({...base,format,category:suggestedCategory(format.kind),status:'failed',refused:'file',error:`${format.label} files can be up to ${formatBytes(limit.max_bytes)}; this one is ${formatBytes(file.size)}.`});continue}
      const head=new Uint8Array(await file.slice(0,SIGNATURE_BYTES).arrayBuffer());
      if(!signatureMatches(format.mime,head)){additions.push({...base,format,category:suggestedCategory(format.kind),status:'failed',refused:'file',error:`The contents of this file do not match a ${format.label}. Choose the original file.`});continue}
      const preview=['image','video','audio'].includes(format.kind)&&format.mime!=='image/heic'?URL.createObjectURL(file):undefined;
      additions.push({...base,format,category:suggestedCategory(format.kind),status:'selected',preview});
    }
    setFiles(list=>[...list,...additions]);
  },[limits]);

  const removeLocal=useCallback((key:string)=>{aborts.current.get(key)?.();setFiles(list=>{const item=list.find(f=>f.key===key);if(item?.preview)URL.revokeObjectURL(item.preview);return list.filter(f=>f.key!==key)})},[]);
  const update=patch;
  const cancel=useCallback((key:string)=>aborts.current.get(key)?.(),[]);

  const uploadOne=useCallback(async(item:StagedFile,recordId:string):Promise<EvidenceRow|null>=>{
    try{
      patch(item.key,{status:'checking',error:undefined,progress:0});
      const sha256=hex(await crypto.subtle.digest('SHA-256',await item.file.arrayBuffer()));
      const started=await api<{id:string;upload_url?:string;stored?:boolean}>('/api/evidence',{method:'POST',body:JSON.stringify({record_id:recordId,filename:item.file.name,mime_type:item.format.mime,size_bytes:item.file.size,sha256,description:item.description,category:item.category||null})});
      patch(item.key,{status:'uploading',id:started.id});
      if(!started.stored&&started.upload_url){
        try{await putFile(started.upload_url,item.file,item.format.mime,p=>patch(item.key,{progress:p}),abort=>aborts.current.set(item.key,abort))}
        catch(e){if(!(e instanceof Error&&e.message==='ALREADY_STORED'))throw e}
        finally{aborts.current.delete(item.key)}
      }
      patch(item.key,{status:'finishing',progress:100});
      const {data}=await api<{data:EvidenceRow}>('/api/evidence/complete',{method:'POST',body:JSON.stringify({id:started.id})});
      const state=evidenceState(data);
      if(state==='rejected'){patch(item.key,{status:'failed',stored:data,error:STATE_TEXT.rejected.help});return data}
      patch(item.key,{status:'done',stored:data});return data;
    }catch(e){
      // Size or type refused by the server (413/415), or a duplicate, full claim or full quota (409), cannot succeed on retry.
      // The one retryable 409 is an upload that has not reached storage yet.
      const status=(e as {status?:number}).status;const message=e instanceof Error?e.message:'Upload failed. Retry.';
      const final=status===413||status===415||(status===409&&!/not reached storage/.test(message));
      patch(item.key,{status:'failed',error:message,refused:final?'file':undefined});return null}
  },[patch]);

  /** Uploads every selected or failed-but-retryable file, two at a time, then saves staged links. */
  const uploadAll=useCallback(async(recordId:string)=>{
    const pending=filesRef.current.filter(f=>f.status==='selected'||(f.status==='failed'&&retryable(f)));
    const results:(EvidenceRow|null)[]=[];let next=0;
    await Promise.all(Array.from({length:Math.min(2,pending.length)},async()=>{while(next<pending.length){const item=pending[next++];results.push(await uploadOne(item,recordId))}}));
    for(const link of links.filter(l=>l.status==='selected'||l.status==='failed')){
      setLinks(list=>list.map(l=>l.key===link.key?{...l,status:'saving',error:undefined}:l));
      try{await api('/api/evidence/link',{method:'POST',body:JSON.stringify({record_id:recordId,label:link.label,external_url:link.url,description:link.description,category:'published_work'})});setLinks(list=>list.map(l=>l.key===link.key?{...l,status:'done'}:l))}
      catch(e){setLinks(list=>list.map(l=>l.key===link.key?{...l,status:'failed',error:e instanceof Error?e.message:'Could not save'}:l))}
    }
    return results;
  },[links,uploadOne]);

  return {files,links,setLinks,add,removeLocal,update,cancel,uploadOne,uploadAll};
}
export type EvidenceQueue=ReturnType<typeof useEvidenceQueue>;

/** Failures a retry can fix (network, storage) as opposed to files that will never be accepted. */
export const retryable=(f:Pick<StagedFile,'stored'|'refused'>)=>!f.stored&&!f.refused;
const ITEM_TEXT:Record<ItemStatus,string>={selected:'Ready to upload',checking:'Preparing…',uploading:'Uploading',finishing:'Confirming upload…',failed:'Needs attention',done:'Uploaded · awaiting security check'};

/** Drop zone, pickers (files, camera, video) and an external-link form. */
export function EvidencePicker({queue,limits=defaultLimits,disabled,existingCount=0}:{queue:EvidenceQueue;limits?:EvidenceLimits;disabled?:boolean;existingCount?:number}){
  const [dragging,setDragging]=useState(false);const [linkOpen,setLinkOpen]=useState(false);const [linkError,setLinkError]=useState('');
  const fileInput=useRef<HTMLInputElement>(null);const photoInput=useRef<HTMLInputElement>(null);const videoInput=useRef<HTMLInputElement>(null);
  const hintId=useId();
  const remaining=limits.maxItems-existingCount-queue.files.filter(f=>f.status!=='failed'||f.id).length-queue.links.length;
  const enabled=limits.formats.filter(f=>f.enabled);
  const maxOf=(kind:MediaKind)=>Math.max(0,...enabled.filter(f=>formatFor(f.mime_type)?.kind===kind).map(f=>f.max_bytes));
  const take=(list:FileList|null)=>{if(list?.length)void queue.add(list)};
  return <div className="ev-picker">
    <div className={`ev-drop${dragging?' dragging':''}`} onDragOver={e=>{e.preventDefault();if(!disabled)setDragging(true)}} onDragLeave={()=>setDragging(false)}
      onDrop={e=>{e.preventDefault();setDragging(false);if(!disabled)take(e.dataTransfer.files)}}>
      <Upload size={22} aria-hidden/>
      <p><strong>Drop files here</strong> or choose how to add them</p>
      <div className="ev-pick-actions">
        <button type="button" className="button secondary small" disabled={disabled||remaining<=0} onClick={()=>fileInput.current?.click()} aria-describedby={hintId}><Paperclip size={14}/>Choose files</button>
        <button type="button" className="button secondary small ev-coarse" disabled={disabled||remaining<=0} onClick={()=>photoInput.current?.click()}><Camera size={14}/>Take a photo</button>
        <button type="button" className="button secondary small ev-coarse" disabled={disabled||remaining<=0} onClick={()=>videoInput.current?.click()}><Video size={14}/>Record a video</button>
        <button type="button" className="button secondary small" disabled={disabled||remaining<=0} onClick={()=>setLinkOpen(o=>!o)} aria-expanded={linkOpen}><Link2 size={14}/>Add a link</button>
      </div>
      <input ref={fileInput} type="file" multiple accept={ACCEPT_ATTRIBUTE} hidden onChange={e=>{take(e.target.files);e.target.value=''}}/>
      <input ref={photoInput} type="file" accept="image/*" capture="environment" hidden onChange={e=>{take(e.target.files);e.target.value=''}}/>
      <input ref={videoInput} type="file" accept="video/*" capture="environment" hidden onChange={e=>{take(e.target.files);e.target.value=''}}/>
      <p className="ev-hint" id={hintId}>Images (JPEG, PNG, WebP, HEIC) up to {formatBytes(maxOf('image'))} · video (MP4, WebM, MOV) up to {formatBytes(maxOf('video'))} · audio (MP3, WAV, M4A, WebM) up to {formatBytes(maxOf('audio'))} · PDF up to {formatBytes(maxOf('document'))}. Up to {limits.maxItems} items per claim{remaining<limits.maxItems?` (${Math.max(0,remaining)} left)`:''}.</p>
    </div>
    {linkOpen&&<div className="ev-link-form">
      <label className="field">Link name<input id={`${hintId}-label`} placeholder="e.g. Project repository" maxLength={180}/></label>
      <label className="field">HTTPS address<input id={`${hintId}-url`} type="url" inputMode="url" placeholder="https://" maxLength={2000}/></label>
      <label className="field">What does it show? (optional)<input id={`${hintId}-about`} maxLength={1000}/></label>
      {linkError&&<p className="form-error" role="alert">{linkError}</p>}
      <div className="form-actions"><button type="button" className="button small" onClick={()=>{
        const get=(s:string)=>(document.getElementById(`${hintId}-${s}`) as HTMLInputElement|null)?.value.trim()??'';
        const label=get('label'),url=get('url'),description=get('about');
        let ok=false;try{const u=new URL(url);ok=u.protocol==='https:'&&!u.username&&!u.password}catch{/* invalid */}
        if(label.length<3){setLinkError('Give the link a name of at least 3 characters.');return}
        if(!ok){setLinkError('Use a full HTTPS address, for example https://github.com/you/project.');return}
        setLinkError('');queue.setLinks(list=>[...list,{key:Math.random().toString(36).slice(2),label,url,description,status:'selected'}]);setLinkOpen(false);
      }}>Add link</button></div>
    </div>}
    <p className="ev-privacy">Attach only what supports this claim. Cover or remove unrelated personal details (ID numbers, home addresses, other people’s information) before uploading. Location data in photos is not required.</p>
  </div>;
}

/** The files and links selected in this session, with progress, descriptions, retry, cancel and removal. */
export function StagedEvidence({queue,recordId,onUploaded}:{queue:EvidenceQueue;recordId?:string;onUploaded?:()=>void}){
  if(!queue.files.length&&!queue.links.length)return null;
  return <ul className="ev-list" aria-label="Selected evidence">
    {queue.files.map(item=><li key={item.key} className={`ev-item ${item.status}`}>
      <div className="ev-thumb">{item.refused==='type'?kindIcon('document',22):item.preview&&item.format.kind==='image'?<img src={item.preview} alt=""/>:item.preview&&item.format.kind==='video'?<video src={item.preview} muted playsInline preload="metadata"/>:kindIcon(item.format.kind,22)}</div>
      <div className="ev-body">
        <div className="ev-title"><strong title={item.file.name}>{item.file.name}</strong><span className="muted">{item.refused==='type'?'Unsupported file':item.format.label} · {formatBytes(item.file.size)}</span></div>
        {item.format.kind==='audio'&&item.preview&&<audio src={item.preview} controls preload="none"/>}
        {(item.status==='selected'||item.status==='failed')&&!item.stored&&!item.refused&&<div className="ev-fields">
          <label className="field">What does this show? <span className="muted">(recommended)</span><input value={item.description} maxLength={1000} placeholder="e.g. Completion letter signed by my supervisor" onChange={e=>queue.update(item.key,{description:e.target.value})}/></label>
          <label className="field">Type of evidence<select value={item.category} onChange={e=>queue.update(item.key,{category:e.target.value})}>{EVIDENCE_CATEGORIES.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label>
        </div>}
        <div className="ev-status" role="status" aria-live="polite">
          {['checking','uploading','finishing'].includes(item.status)&&<><progress max={100} value={item.status==='uploading'?item.progress:undefined} aria-label={`Upload progress for ${item.file.name}`}/><span>{ITEM_TEXT[item.status]}{item.status==='uploading'?` ${item.progress}%`:''}</span></>}
          {item.status==='done'&&<span className="ev-ok"><Check size={14}/>{ITEM_TEXT.done}</span>}
          {item.status==='failed'&&<span className="ev-bad"><AlertTriangle size={14}/>{item.error}</span>}
        </div>
      </div>
      <div className="ev-actions">
        {item.status==='uploading'&&<button type="button" className="ev-icon" onClick={()=>queue.cancel(item.key)} aria-label={`Cancel upload of ${item.file.name}`}><X size={16}/></button>}
        {item.status==='failed'&&recordId&&retryable(item)&&<button type="button" className="ev-icon" onClick={async()=>{if(await queue.uploadOne(item,recordId))onUploaded?.()}} aria-label={`Retry ${item.file.name}`}><RotateCcw size={16}/></button>}
        {['selected','failed'].includes(item.status)&&<button type="button" className="ev-icon" onClick={async()=>{
          if(item.id){if(!window.confirm(`Remove ${item.file.name} from this claim?`))return;try{await api(`/api/evidence/${item.id}`,{method:'DELETE',body:JSON.stringify({reason:'Removed before submission'})})}catch{/* the sweep expires unfinished uploads */}}
          queue.removeLocal(item.key);
        }} aria-label={`Remove ${item.file.name}`}><Trash2 size={16}/></button>}
      </div>
    </li>)}
    {queue.links.map(link=><li key={link.key} className={`ev-item ${link.status}`}>
      <div className="ev-thumb">{kindIcon('link',22)}</div>
      <div className="ev-body"><div className="ev-title"><strong>{link.label}</strong><span className="muted">{link.url}</span></div>
        <div className="ev-status" role="status">{link.status==='done'?<span className="ev-ok"><Check size={14}/>Link attached</span>:link.status==='failed'?<span className="ev-bad"><AlertTriangle size={14}/>{link.error}</span>:link.status==='saving'?<span>Saving…</span>:<span className="muted">Ready to attach</span>}</div></div>
      <div className="ev-actions">{link.status!=='done'&&link.status!=='saving'&&<button type="button" className="ev-icon" onClick={()=>queue.setLinks(l=>l.filter(x=>x.key!==link.key))} aria-label={`Remove ${link.label}`}><Trash2 size={16}/></button>}</div>
    </li>)}
  </ul>;
}

function StateBadge({row}:{row:EvidenceRow}){const s=evidenceState(row);const t=STATE_TEXT[s];const checked=checkSummary(row);return <span className={`ev-state ${t.tone}`} title={checked?`${t.help} ${checked}`:t.help}>{t.tone==='progress'&&<LoaderCircle size={12} className="spin"/>}{t.label}</span>}

/** Preview of a stored file, fetched through the authorised 60-second link. */
function PreviewDialog({row,onClose}:{row:EvidenceRow;onClose:()=>void}){
  const ref=useRef<HTMLDialogElement>(null);const [failed,setFailed]=useState(false);
  useEffect(()=>{const d=ref.current;if(d&&!d.open)d.showModal();},[]);
  const format=formatFor(row.mime_type);const src=`/api/evidence/${row.id}?mode=preview`;const download=`/api/evidence/${row.id}?mode=download`;
  return <dialog ref={ref} className="ev-dialog" onClose={onClose} aria-label={`Preview of ${row.label}`}>
    <div className="ev-dialog-head"><strong>{row.label}</strong><button type="button" className="ev-icon" onClick={()=>ref.current?.close()} aria-label="Close preview"><X size={18}/></button></div>
    <div className="ev-dialog-body">
      {failed||!format||format.preview==='none'?<p className="muted">This browser cannot preview this file. <a className="text-link" href={download}>Download it instead</a>.</p>
      :format.preview==='image'?<img src={src} alt={row.description||row.label} onError={()=>setFailed(true)}/>
      :format.preview==='video'?<video src={src} controls playsInline preload="metadata" onError={()=>setFailed(true)}/>
      :format.preview==='audio'?<audio src={src} controls preload="metadata" onError={()=>setFailed(true)}/>
      :<iframe src={src} title={row.label}/>}
    </div>
    <div className="ev-dialog-foot"><a className="button secondary small" href={download}><Download size={14}/>Download</a><span className="muted">Links to this file last 60 seconds and are never public.</span></div>
  </dialog>;
}

/** One stored evidence item, with owner actions where permitted. */
export function EvidenceCard({row,owner,onChanged,reviews,children}:{row:EvidenceRow;owner?:boolean;onChanged?:()=>void;reviews?:{id:string;outcome:string;note:string;created_at:string}[];children?:React.ReactNode}){
  const [previewing,setPreviewing]=useState(false);const [editing,setEditing]=useState(false);const [busy,setBusy]=useState(false);const [error,setError]=useState('');
  const [description,setDescription]=useState(row.description);const [category,setCategory]=useState(row.category??'other');
  const state=evidenceState(row);const format=row.kind==='file'?formatFor(row.mime_type):undefined;
  const act=async(run:()=>Promise<unknown>)=>{setBusy(true);setError('');try{await run();onChanged?.()}catch(e){setError(e instanceof Error?e.message:'Could not save')}finally{setBusy(false)}};
  const thumb=state==='available'&&format?.preview==='image'&&row.mime_type!=='image/heic';
  return <li className={`ev-item stored ${state}`}>
    <div className="ev-thumb">{thumb?<img src={`/api/evidence/${row.id}?mode=preview`} alt="" loading="lazy"/>:kindIcon(row.kind==='url'?'link':format?.kind??'document',22)}</div>
    <div className="ev-body">
      <div className="ev-title"><strong title={row.label}>{row.label}</strong><span className="muted">{row.kind==='url'?'External link':`${format?.label??row.mime_type} · ${formatBytes(row.size_bytes??0)}`}{categoryLabel(row.category)?` · ${categoryLabel(row.category)}`:''}</span></div>
      {editing?<div className="ev-fields">
        <label className="field">What does this show?<input value={description} maxLength={1000} onChange={e=>setDescription(e.target.value)}/></label>
        <label className="field">Type of evidence<select value={category} onChange={e=>setCategory(e.target.value)}>{EVIDENCE_CATEGORIES.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label>
        <div className="toolbar"><button type="button" className="button small" disabled={busy} onClick={()=>act(async()=>{await api(`/api/evidence/${row.id}`,{method:'PATCH',body:JSON.stringify({description,category})});setEditing(false)})}>Save details</button><button type="button" className="button secondary small" onClick={()=>setEditing(false)}>Cancel</button></div>
      </div>:row.description?<p className="ev-description">{row.description}</p>:owner&&state!=='withdrawn'?<p className="ev-description muted">No description yet. Tell the reviewer what this shows.</p>:null}
      <div className="ev-meta">
        <StateBadge row={row}/>
        {reviewLabel(row.review_status)&&row.review_status!=='not_reviewed'&&<span className={`ev-state ${row.review_status==='reviewed'?'neutral':'bad'}`}>{reviewLabel(row.review_status)}</span>}
        <span className="muted">Added {new Date(row.created_at).toLocaleDateString('en-NG',{day:'numeric',month:'short',year:'numeric'})}</span>
        {row.withdrawn_at&&<span className="muted">Withdrawn {new Date(row.withdrawn_at).toLocaleDateString('en-NG',{day:'numeric',month:'short',year:'numeric'})}{row.withdrawn_reason?`: ${row.withdrawn_reason}`:''}</span>}
      </div>
      {state!=='available'&&state!=='withdrawn'&&<p className="ev-help">{STATE_TEXT[state].help}</p>}
      {reviews?.length?<div className="ev-reviews">{reviews.map(r=><div key={r.id} className="tip"><strong>{reviewLabel(r.outcome)} · {new Date(r.created_at).toLocaleDateString('en-NG',{day:'numeric',month:'short',year:'numeric'})}</strong>{r.note}</div>)}</div>:null}
      {error&&<p className="form-error" role="alert">{error}</p>}
      {children}
    </div>
    <div className="ev-actions">
      {row.kind==='url'&&row.external_url&&<a className="ev-icon" href={row.external_url} target="_blank" rel="noreferrer noopener" aria-label={`Open ${row.label} in a new tab`}><ExternalLink size={16}/></a>}
      {state==='available'&&row.kind==='file'&&<><button type="button" className="ev-icon" onClick={()=>setPreviewing(true)} aria-label={`Preview ${row.label}`}><Eye size={16}/></button><a className="ev-icon" href={`/api/evidence/${row.id}?mode=download`} aria-label={`Download ${row.label}`}><Download size={16}/></a></>}
      {owner&&state==='scan_failed'&&<button type="button" className="ev-icon" disabled={busy} onClick={()=>act(()=>api(`/api/evidence/${row.id}/retry`,{method:'POST'}))} aria-label={`Retry the security check for ${row.label}`}><RotateCcw size={16}/></button>}
      {owner&&state!=='withdrawn'&&!editing&&<button type="button" className="ev-icon" onClick={()=>setEditing(true)} aria-label={`Edit details of ${row.label}`}><Pencil size={16}/></button>}
      {owner&&state!=='withdrawn'&&<button type="button" className="ev-icon" disabled={busy} onClick={()=>{const reason=window.prompt(`Remove “${row.label}” from this claim? Optionally say why (kept in the claim’s history).`,'');if(reason===null)return;void act(()=>api(`/api/evidence/${row.id}`,{method:'DELETE',body:JSON.stringify({reason})}))}} aria-label={`Remove ${row.label}`}><Trash2 size={16}/></button>}
    </div>
    {previewing&&<PreviewDialog row={row} onClose={()=>setPreviewing(false)}/>}
  </li>;
}

/** Evidence for an existing claim: stored items (polled while checks run) plus adding more. */
export function EvidenceManager({recordId,initial,limits=defaultLimits,reviews={},lockedNotice}:{recordId:string;initial:EvidenceRow[];limits?:EvidenceLimits;reviews?:Record<string,{id:string;outcome:string;note:string;created_at:string}[]>;lockedNotice?:string}){
  const router=useRouter();const queue=useEvidenceQueue(limits);
  const [rows,setRows]=useState(initial);const [showWithdrawn,setShowWithdrawn]=useState(false);const [message,setMessage]=useState('');
  useEffect(()=>setRows(initial),[initial]);
  const refresh=useCallback(async()=>{try{const {data}=await api<{data:EvidenceRow[]}>(`/api/evidence?record_id=${recordId}`);setRows(data)}catch{/* keep showing the last known state */}},[recordId]);
  const waiting=rows.some(r=>['awaiting_scan','processing'].includes(evidenceState(r)));
  useEffect(()=>{if(!waiting)return;let delay=6000,stopped=false;let timer:ReturnType<typeof setTimeout>;const started=Date.now();
    const tick=async()=>{if(stopped)return;await refresh();if(Date.now()-started<15*60*1000){delay=Math.min(30000,delay*1.5);timer=setTimeout(tick,delay)}};
    timer=setTimeout(tick,delay);return()=>{stopped=true;clearTimeout(timer)}},[waiting,refresh]);
  const active=rows.filter(r=>!r.withdrawn_at);const withdrawn=rows.filter(r=>r.withdrawn_at);
  const selected=queue.files.filter(f=>f.status==='selected').length+queue.links.filter(l=>l.status==='selected').length;
  const busy=queue.files.some(f=>['checking','uploading','finishing'].includes(f.status));
  const upload=async()=>{setMessage('');const results=await queue.uploadAll(recordId);const failed=results.filter(r=>!r).length;await refresh();router.refresh();
    setMessage(failed?`${failed} file(s) need attention below. The others were uploaded.`:'Uploaded. Files become available once their security check passes.');
    window.setTimeout(()=>{for(const f of queue.files)if(f.status==='done')queue.removeLocal(f.key);queue.setLinks(l=>l.filter(x=>x.status!=='done'))},1500)};
  const changed=()=>{void refresh();router.refresh()};
  return <section className="ev-section" aria-labelledby={`ev-${recordId}`}>
    <h2 id={`ev-${recordId}`}>Supporting evidence</h2>
    <p className="muted">Attach files, photographs, videos, documents or links that help verify this claim. Evidence supports a claim; it does not verify it.</p>
    {lockedNotice&&<p className="ev-notice"><AlertTriangle size={14}/>{lockedNotice}</p>}
    {active.length?<ul className="ev-list" aria-label="Attached evidence">{active.map(r=><EvidenceCard key={r.id} row={r} owner onChanged={changed} reviews={reviews[r.id]}/>)}</ul>:<p className="ev-empty">No evidence attached yet.</p>}
    <EvidencePicker queue={queue} limits={limits} disabled={busy} existingCount={active.length}/>
    <StagedEvidence queue={queue} recordId={recordId} onUploaded={changed}/>
    {selected>0&&<div className="form-actions"><button type="button" className="button" disabled={busy} aria-busy={busy||undefined} onClick={upload}>{busy?<LoaderCircle className="spin" size={15}/>:<Upload size={15}/>}{busy?'Uploading…':`Upload ${selected} item${selected===1?'':'s'}`}</button></div>}
    {message&&<p className="form-success" role="status">{message}</p>}
    {withdrawn.length>0&&<div className="ev-history"><button type="button" className="text-link" onClick={()=>setShowWithdrawn(s=>!s)} aria-expanded={showWithdrawn}>{showWithdrawn?'Hide':'Show'} withdrawn evidence ({withdrawn.length})</button>
      {showWithdrawn&&<ul className="ev-list" aria-label="Withdrawn evidence">{withdrawn.map(r=><EvidenceCard key={r.id} row={r} reviews={reviews[r.id]}/>)}</ul>}</div>}
  </section>;
}

/** Read-only evidence list for reviewers and people a claim was shared with. */
export function EvidenceViewer({rows,reviews={},addedAfter=[],reviewable=false}:{rows:EvidenceRow[];reviews?:Record<string,{id:string;outcome:string;note:string;created_at:string}[]>;addedAfter?:string[];reviewable?:boolean}){
  const sorted=useMemo(()=>[...rows].sort((a,b)=>Number(Boolean(a.withdrawn_at))-Number(Boolean(b.withdrawn_at))||a.created_at.localeCompare(b.created_at)),[rows]);
  if(!rows.length)return <p className="ev-empty">No evidence is available for this claim.</p>;
  return <ul className="ev-list" aria-label="Attached evidence">{sorted.map(r=><EvidenceCard key={r.id} row={r} reviews={reviews[r.id]}>
    {addedAfter.includes(r.id)&&<p className="ev-notice"><AlertTriangle size={14}/>Added after this verification was requested.</p>}
    {r.kind==='file'&&r.sha256&&<p className="ev-integrity" title="SHA-256 of the file as uploaded; the security worker confirmed the stored file matches it.">SHA-256 {r.sha256.slice(0,16)}…{r.sha256.slice(-8)}</p>}
    {reviewable&&!r.withdrawn_at&&evidenceState(r)==='available'&&<EvidenceReviewForm evidenceId={r.id} label={r.label}/>}
  </EvidenceCard>)}</ul>;
}

/** The assigned verifier's assessment of one item. It informs, but never changes, the claim's verification status. */
export function EvidenceReviewForm({evidenceId,label}:{evidenceId:string;label:string}){
  const router=useRouter();const [open,setOpen]=useState(false);const [outcome,setOutcome]=useState('reviewed');const [note,setNote]=useState('');const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [done,setDone]=useState('');
  if(!open)return <div className="toolbar">{done&&<span className="form-success" role="status">{done}</span>}<button type="button" className="button secondary small" onClick={()=>{setOpen(true);setDone('')}}>Record evidence review</button></div>;
  return <form className="ev-review-form" onSubmit={async e=>{e.preventDefault();setBusy(true);setError('');try{await api(`/api/evidence/${evidenceId}/review`,{method:'POST',body:JSON.stringify({outcome,note})});setOpen(false);setNote('');setDone('Evidence review recorded.');router.refresh()}catch(err){setError(err instanceof Error?err.message:'Could not save')}finally{setBusy(false)}}}>
    <label className="field">Assessment of {label}<select value={outcome} onChange={e=>setOutcome(e.target.value)}>{REVIEW_OUTCOMES.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label>
    <label className="field">Note for the student<textarea value={note} required minLength={10} maxLength={2000} onChange={e=>setNote(e.target.value)} placeholder="What you checked, and what (if anything) they should add."/></label>
    {error&&<p className="form-error" role="alert">{error}</p>}
    <div className="toolbar"><button className="button small" disabled={busy} aria-busy={busy||undefined}>{busy?'Saving…':'Save evidence review'}</button><button type="button" className="button secondary small" onClick={()=>setOpen(false)}>Cancel</button></div>
  </form>;
}
