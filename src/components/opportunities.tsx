'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {Bookmark,BookmarkCheck,LoaderCircle,X} from 'lucide-react';
import {submit} from './forms';
import './opportunities.css';

/** Save or unsave an opportunity. Saved postings get one reminder 48 hours before they close. */
export function SaveOpportunity({id,saved,disabled}:{id:string;saved:boolean;disabled?:boolean}){
  const [on,setOn]=useState(saved);const [busy,setBusy]=useState(false);const [error,setError]=useState('');const router=useRouter();
  const label=on?'Saved':'Save';
  return <span className="save-opportunity">
    <button type="button" className={`button secondary small${on?' is-saved':''}`} aria-pressed={on} disabled={busy||disabled} title={disabled?'Saving is available once PROVEN is connected.':on?'Remove from saved opportunities':'Save, and get a reminder 48 hours before it closes'}
      onClick={async()=>{setBusy(true);setError('');try{await submit('/api/workflow',{action:on?'unsave_opportunity':'save_opportunity',oid:id});setOn(!on);router.refresh()}catch(e){setError(e instanceof Error?e.message:'Unable to save')}finally{setBusy(false)}}}>
      {busy?<LoaderCircle className="spin" size={15}/>:on?<BookmarkCheck size={15}/>:<Bookmark size={15}/>}{label}
    </button>
    {error&&<small role="alert" className="field-error">{error}</small>}
  </span>;
}

/** Remove a saved opportunity alert. */
export function DeleteAlert({id,label}:{id:string;label:string}){
  const [busy,setBusy]=useState(false);const [error,setError]=useState('');const router=useRouter();
  return <>
    <button type="button" className="icon-button" aria-label={`Delete the alert for ${label}`} disabled={busy}
      onClick={async()=>{setBusy(true);setError('');try{await submit('/api/workflow',{action:'alert_delete',id});router.refresh()}catch(e){setError(e instanceof Error?e.message:'Unable to delete');setBusy(false)}}}>
      {busy?<LoaderCircle className="spin" size={14}/>:<X size={14}/>}
    </button>
    {error&&<small role="alert" className="field-error">{error}</small>}
  </>;
}
