'use client';
import {useState,useEffect,ViewTransition} from 'react';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {ShieldCheck,Bell,ChevronRight,X,ArrowUpRight,ArrowLeft,LogOut} from 'lucide-react';
import {Logo,Avatar} from './ui';
import {SoftIcon} from './icons';
import {clearAppData} from './pwa';
import {workspaceLinks as links,workspacePageTitle,tabbarLinks,workspaceParent} from './workspace-nav';

/**
 * The active-item pill is a named view transition: on navigation React captures it in the old and new
 * position and the browser glides it across (see .pill-morph in globals.css).
 */
function Pill({name,className}:{name:string;className:string}){return <ViewTransition name={name} share="pill-morph" default="none"><span className={className} aria-hidden="true"/></ViewTransition>}

export function Shell({children,name,demo,roles,unread=0,userId=null,avatarPath=null}:{children:React.ReactNode;name:string;demo:boolean;roles:string[];unread?:number;userId?:string|null;avatarPath?:string|null}){
  const pathname=usePathname();
  const [open,setOpen]=useState(false);
  const [offline,setOffline]=useState(false);
  useEffect(()=>{const update=()=>setOffline(!navigator.onLine);update();window.addEventListener('online',update);window.addEventListener('offline',update);return()=>{window.removeEventListener('online',update);window.removeEventListener('offline',update)}},[]);
  useEffect(()=>{if(!open)return;const onKey=(e:KeyboardEvent)=>{if(e.key==='Escape')setOpen(false)};window.addEventListener('keydown',onKey);return()=>window.removeEventListener('keydown',onKey)},[open]);
  const current=workspacePageTitle(pathname);
  const isOn=(href:string)=>href==='/workspace'?pathname===href:pathname.startsWith(href);
  const settingsOn=pathname.startsWith('/workspace/settings');
  const parent=workspaceParent(pathname);
  const home=pathname==='/workspace';
  const tabbed=tabbarLinks.some(([,href])=>isOn(href));
  return <div className="app-shell">
    <aside className={`sidebar ${open?'open':''}`}>
      <Logo/>
      <span className="sheet-grip" aria-hidden="true"/>
      <button className="icon-button mobile-menu" onClick={()=>setOpen(false)} aria-label="Close menu"><X size={18}/></button>
      <p className="workspace-label">Your professional space</p>
      <nav aria-label="Workspace">
        {links.map(([label,href,Icon],i)=>{const on=isOn(href);return <Link prefetch={false} key={href} className={`nav-link ${on?'active':''}`} style={{'--i':i} as React.CSSProperties} href={href} aria-current={on?'page':undefined} onClick={()=>setOpen(false)}>{on&&<Pill name="nav-pill" className="nav-pill"/>}<SoftIcon name={Icon} size={19}/>{label}</Link>})}
      </nav>
      {(demo||roles.length>0)&&<details className="role-links"><summary><SoftIcon name="building" size={19}/>Organisation workspaces<ChevronRight size={13} className="role-chev"/></summary>
        <div>
          {(demo||roles.includes('recruiter'))&&<Link prefetch={false} href="/workspace/employer">Employer & recruitment <ArrowUpRight size={12}/></Link>}
          {(demo||roles.some(r=>['verifier','issuer','institution_admin'].includes(r)))&&<Link prefetch={false} href="/workspace/console">Verification & issuance <ArrowUpRight size={12}/></Link>}
          {(demo||roles.includes('assessor'))&&<Link prefetch={false} href="/workspace/assessor">Assessment provider <ArrowUpRight size={12}/></Link>}
          {(demo||roles.includes('platform_admin'))&&<Link prefetch={false} href="/workspace/admin">Platform administration <ArrowUpRight size={12}/></Link>}
        </div>
      </details>}
      <div className="sidebar-bottom">
        <div className="sidebar-help"><strong>Your next chapter starts here.</strong><p>Small steps today. A stronger professional story tomorrow.</p><Link prefetch={false} href="/workspace/journey/new">Add to your journey <ArrowUpRight size={11}/></Link></div>
        <Link prefetch={false} href="/workspace/settings" className={`nav-link ${settingsOn?'active':''}`} aria-current={settingsOn?'page':undefined} style={{marginTop:12}} onClick={()=>setOpen(false)}>{settingsOn&&<Pill name="nav-pill" className="nav-pill"/>}<SoftIcon name="settings" size={19}/>Settings & privacy</Link>
        <div className="account-block"><Avatar id={userId} name={name} path={avatarPath}/><div><strong>{name}</strong><small>{demo?'Illustrative workspace':'Personal workspace'}</small></div>{!demo&&<button className="icon-button" aria-label="Sign out" onClick={async()=>{const r=await fetch('/api/auth',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'logout'})});if(r.ok){await clearAppData();location.href='/login'}}}><LogOut size={14}/></button>}</div>
      </div>
    </aside>
    <div className={`scrim ${open?'open':''}`} onClick={()=>setOpen(false)} aria-hidden="true"/>
    <div className="app-body">
      <header className={`app-header ${home?'on-hero':''}`}>
        <div className="header-lead">
          {parent?<Link prefetch={false} className="icon-button header-back" href={parent} aria-label="Back"><ArrowLeft size={19}/></Link>:<span className="header-logo"><Logo light/></span>}
          <div className="breadcrumb"><span className="crumb-root">My workspace</span><ChevronRight size={12} className="crumb-sep"/><span key={current} className="crumb-current">{current}</span></div>
        </div>
        <div className="header-actions">{demo&&<span className="mode-pill">Illustrative preview</span>}<Link prefetch={false} className={`icon-button bell ${unread?'has-unread':''}`} href="/workspace/notifications" aria-label={unread?`Notifications, ${unread} unread`:'Notifications'}><Bell size={18}/></Link><Link prefetch={false} className="avatar-link" href="/workspace/profile" aria-label="Your profile"><Avatar id={userId} name={name} path={avatarPath} size={44}/></Link></div>
      </header>
      <main id="main" className="workspace-content">
        {demo&&<div className="notice"><ShieldCheck size={15}/><span>This is an illustrative workspace. No demonstration achievement is independently verified. Connect Supabase to create and save your own identity. <Link prefetch={false} href="/register">Create an account ↗</Link></span></div>}
        <ViewTransition key={pathname} enter="page-in" exit="page-out" default="none"><div className="page-stage">{children}</div></ViewTransition>
      </main>
    </div>
    <nav className="tabbar" aria-label="Quick navigation">
      {tabbarLinks.map(([label,href,icon])=>{const on=isOn(href)&&!open;return <Link prefetch={false} key={href} href={href} className={on?'active':undefined} aria-current={isOn(href)?'page':undefined}><SoftIcon name={icon} size={30}/>{label}</Link>})}
      <button type="button" className={open||!tabbed?'active':undefined} aria-expanded={open} onClick={()=>setOpen(true)}><SoftIcon name="more" size={30}/>More</button>
    </nav>
    {offline&&<div className="connection" role="status">You’re offline. Your current form stays here; reconnect before saving.</div>}
  </div>;
}
