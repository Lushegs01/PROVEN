'use client';
import {useEffect} from 'react';
import {RotateCw} from 'lucide-react';
// The service worker sends people here with ?from=<the page they asked for>; only same-site paths are followed.
const target=()=>{const from=new URLSearchParams(location.search).get('from');return from&&from.startsWith('/')&&!from.startsWith('//')?from:'/workspace'};
export function Retry(){
  const retry=()=>location.replace(target());
  // Come back on our own once the connection returns.
  useEffect(()=>{window.addEventListener('online',retry);return()=>window.removeEventListener('online',retry)},[]);
  return <button className="button" onClick={retry}><RotateCw size={15}/>Try again</button>;
}
