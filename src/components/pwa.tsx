'use client';
import {useEffect,useState,useSyncExternalStore} from 'react';
import {Download,Share,SquarePlus,X,CheckCircle2,Smartphone} from 'lucide-react';

/**
 * Installable-app support: registers the service worker (public/sw.js), keeps the browser's install prompt
 * so PROVEN can offer its own "Install" button, and tells iPhone/iPad users how to add it from Safari.
 */
type InstallEvent=Event&{prompt:()=>Promise<void>;userChoice:Promise<{outcome:'accepted'|'dismissed'}>};
type State={prompt:InstallEvent|null;installed:boolean};
let state:State={prompt:null,installed:false};
const listeners=new Set<()=>void>();
const set=(next:Partial<State>)=>{state={...state,...next};listeners.forEach(l=>l())};
const subscribe=(l:()=>void)=>{listeners.add(l);return()=>{listeners.delete(l)}};
const serverState:State={prompt:null,installed:false};
function useInstall(){return useSyncExternalStore(subscribe,()=>state,()=>serverState)}

const isStandalone=()=>window.matchMedia('(display-mode: standalone)').matches||window.matchMedia('(display-mode: minimal-ui)').matches||(navigator as Navigator&{standalone?:boolean}).standalone===true;
const isIos=()=>/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);

export async function install(){const p=state.prompt;if(!p)return false;await p.prompt();const {outcome}=await p.userChoice;set({prompt:null,installed:outcome==='accepted'});return outcome==='accepted'}

/** Drops pages the app kept for offline use. Call on sign-out so the next person on the device sees nothing. */
export async function clearAppData(){
  try{navigator.serviceWorker?.controller?.postMessage({type:'clear-user-data'});if('caches' in window)await Promise.all((await caches.keys()).filter(k=>k.startsWith('proven-pages')).map(k=>caches.delete(k)))}catch{/* best effort */}
}

const DISMISS_KEY='proven-install-dismissed';
const DISMISS_DAYS=14;

/** Mounted once in the root layout. */
export function AppInstall(){
  const {prompt,installed}=useInstall();
  const [ios,setIos]=useState(false);
  const [hidden,setHidden]=useState(true);
  useEffect(()=>{
    if('serviceWorker' in navigator&&process.env.NODE_ENV==='production')navigator.serviceWorker.register('/sw.js',{scope:'/',updateViaCache:'none'}).then(r=>{
      // Look for a new release whenever the app comes back to the foreground, as a store app would update.
      const check=()=>{if(document.visibilityState==='visible')r.update().catch(()=>{})};document.addEventListener('visibilitychange',check);
    }).catch(()=>{});
    if(isStandalone())set({installed:true});
    const onPrompt=(e:Event)=>{e.preventDefault();set({prompt:e as InstallEvent})};
    const onInstalled=()=>set({prompt:null,installed:true});
    window.addEventListener('beforeinstallprompt',onPrompt);window.addEventListener('appinstalled',onInstalled);
    const dismissed=Number(localStorage.getItem(DISMISS_KEY)||0);
    const recentlyDismissed=Date.now()-dismissed<DISMISS_DAYS*864e5;
    const t=setTimeout(()=>{setIos(isIos()&&!isStandalone());setHidden(recentlyDismissed)},2500);
    return()=>{clearTimeout(t);window.removeEventListener('beforeinstallprompt',onPrompt);window.removeEventListener('appinstalled',onInstalled)};
  },[]);
  const dismiss=()=>{localStorage.setItem(DISMISS_KEY,String(Date.now()));setHidden(true)};
  if(hidden||installed||(!prompt&&!ios))return null;
  return <div className="install-card" role="dialog" aria-label="Install the PROVEN app">
    <img src="/icons/icon-192.png" alt="" width={44} height={44}/>
    <div className="install-copy">
      <strong>Get the PROVEN app</strong>
      {prompt?<p>Install it on your device for full-screen access, faster loading and offline viewing.</p>:<p>Tap <Share size={13} aria-label="Share"/> then <b>Add to Home Screen</b> <SquarePlus size={13} aria-hidden="true"/> to install.</p>}
    </div>
    {prompt&&<button className="button small" onClick={()=>install()}><Download size={14}/>Install</button>}
    <button className="icon-button" onClick={dismiss} aria-label="Not now"><X size={16}/></button>
  </div>;
}

/** Install status and button for the Settings page. */
export function InstallAppPanel(){
  const {prompt,installed}=useInstall();
  const [ios,setIos]=useState(false);
  useEffect(()=>setIos(isIos()),[]);
  return <section className="panel lower-panel"><div className="panel-header"><h2>PROVEN app</h2></div><div className="panel-body install-panel">
    {installed?<p><CheckCircle2 size={15}/> Installed. PROVEN opens from your home screen or app list in its own window.</p>
    :prompt?<><p>Install PROVEN on this device to open it like any other app: its own icon, full screen, quicker start-up and your recent pages offline.</p><button className="button small" onClick={()=>install()}><Download size={14}/>Install app</button></>
    :ios?<p><Smartphone size={15}/> In Safari, tap <Share size={13} aria-label="Share"/> and choose <b>Add to Home Screen</b>.</p>
    :<p><Smartphone size={15}/> Open PROVEN in Chrome, Edge or Samsung Internet and choose <b>Install app</b> (or <b>Add to Home screen</b>) from the browser menu.</p>}
  </div></section>;
}
