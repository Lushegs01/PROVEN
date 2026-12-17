'use client';
import {useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import {Camera,LoaderCircle,Trash2} from 'lucide-react';
import {Avatar} from './ui';

const MAX=10*1024*1024;
const TYPES=['image/jpeg','image/png','image/webp','image/heic','image/heif','image/avif','image/gif'];

/** Lets a person add, change or remove their profile photo. The server crops it to a square and strips metadata. */
export function AvatarUploader({userId,name,path,compact=false}:{userId:string;name:string;path:string|null;compact?:boolean}){
  const router=useRouter();const input=useRef<HTMLInputElement>(null);
  const [current,setCurrent]=useState(path);const [preview,setPreview]=useState<string|null>(null);
  const [busy,setBusy]=useState<'upload'|'remove'|null>(null);const [note,setNote]=useState<{kind:'ok'|'error';text:string}|null>(null);
  async function upload(file:File){
    setNote(null);
    if(file.size>MAX)return setNote({kind:'error',text:'This photo is larger than 10 MB. Choose a smaller one.'});
    if(file.type&&!TYPES.includes(file.type))return setNote({kind:'error',text:'Use a JPEG, PNG or WebP photo.'});
    const local=URL.createObjectURL(file);setPreview(local);setBusy('upload');
    try{
      const body=new FormData();body.set('photo',file);
      const r=await fetch('/api/profile/avatar',{method:'POST',body});const result=await r.json().catch(()=>({}));
      if(!r.ok)throw new Error(result.error||`The photo couldn’t be saved (error ${r.status}). Please retry.`);
      setCurrent(typeof result.path==='string'?result.path:current);
      setNote({kind:'ok',text:'Profile photo saved.'});router.refresh();
    }catch(e){setNote({kind:'error',text:e instanceof Error?e.message:'The photo couldn’t be saved.'})}
    finally{setPreview(null);URL.revokeObjectURL(local);setBusy(null);if(input.current)input.current.value=''}
  }
  async function remove(){
    if(!window.confirm('Remove your profile photo? Your initials will be shown instead.'))return;
    setBusy('remove');setNote(null);
    try{const r=await fetch('/api/profile/avatar',{method:'DELETE'});const result=await r.json().catch(()=>({}));if(!r.ok)throw new Error(result.error||'The photo couldn’t be removed.');setCurrent(null);setNote({kind:'ok',text:'Profile photo removed.'});router.refresh()}
    catch(e){setNote({kind:'error',text:e instanceof Error?e.message:'The photo couldn’t be removed.'})}finally{setBusy(null)}
  }
  return <div className={`avatar-uploader ${compact?'compact':''}`}>
    <div className="avatar-uploader-image">
      {preview?<img className="avatar avatar-photo" src={preview} alt="" width={96} height={96} style={{width:96,height:96}}/>:<Avatar id={userId} name={name||'You'} path={current} size={96}/>}
      {busy==='upload'&&<span className="avatar-uploader-busy"><LoaderCircle className="spin" size={22}/></span>}
    </div>
    <div>
      <strong>Profile photo</strong>
      <p className="muted">A clear photo of your face helps reviewers and recruiters recognise you. JPEG, PNG or WebP, up to 10 MB. We crop it to a square and remove location data.</p>
      <div className="toolbar">
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" hidden onChange={e=>{const f=e.target.files?.[0];if(f)void upload(f)}} aria-label="Choose a profile photo"/>
        <button type="button" className="button small" disabled={busy!==null} onClick={()=>input.current?.click()}><Camera size={15}/>{current?'Change photo':'Upload photo'}</button>
        {current&&<button type="button" className="button secondary small" disabled={busy!==null} onClick={()=>void remove()}><Trash2 size={15}/>Remove</button>}
      </div>
      {note&&<p className={note.kind==='ok'?'form-success':'form-error'} role={note.kind==='ok'?'status':'alert'}>{note.text}</p>}
    </div>
  </div>;
}
