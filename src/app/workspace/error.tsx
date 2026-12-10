'use client';
import {RotateCcw,ArrowLeft} from 'lucide-react';
import Link from 'next/link';
// retry() re-fetches the server-rendered page; reset() alone would re-render the same failed result.
export default function ErrorPage({error,retry}:{error:Error&{digest?:string};retry:()=>void}){return <div className="empty state-card"><div className="empty-mark warn" aria-hidden="true"><RotateCcw size={24}/></div><h2 style={{fontSize:26}}>We couldn’t load this workspace.</h2><p>Something went wrong on our side. Your saved work is safe. Please try again.</p>{error?.digest&&<p className="muted mono" style={{fontSize:11}}>Reference: {error.digest}</p>}<div style={{display:'flex',gap:10,justifyContent:'center',flexWrap:'wrap'}}><button className="button" onClick={()=>retry()}>Try again <RotateCcw size={15}/></button><Link className="button secondary" href="/workspace"><ArrowLeft size={15}/>Overview</Link></div></div>}
