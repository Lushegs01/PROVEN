import Link from 'next/link';
import {ArrowUpRight,Check,ShieldCheck} from 'lucide-react';
import {statusDescriptions,statuses} from '@/lib/domain';
import {avatarUrl} from '@/lib/avatar-url';
export function Logo({light=false}:{light?:boolean}){return <Link prefetch={false} href="/" className={`logo ${light?'light':''}`} aria-label="Proven home"><span className="logo-icon"><Check size={23} strokeWidth={3}/></span>proven<span className="logo-dot">.</span></Link>}
export function Badge({status}:{status:string}){const known=statuses.includes(status as typeof statuses[number]);return <span className={`badge ${status==='Verified'?'verified':status.includes('Pending')?'pending':''}`} title={known?statusDescriptions[status as typeof statuses[number]]:undefined}>{status==='Verified'&&<ShieldCheck size={13}/>}<span>{status}</span></span>}
export function SectionHeading({eyebrow,title,description,action}:{eyebrow?:string;title:string;description?:string;action?:React.ReactNode}){return <div className="section-heading"><div>{eyebrow&&<p className="eyebrow">{eyebrow}</p>}<h1>{title}</h1>{description&&<p className="muted">{description}</p>}</div>{action}</div>}
export function Empty({title,description,href,label}:{title:string;description:string;href?:string;label?:string}){return <div className="empty"><div className="empty-mark"><ShieldCheck size={26}/></div><h3>{title}</h3><p>{description}</p>{href&&<Link className="button secondary" href={href}>{label}<ArrowUpRight size={16}/></Link>}</div>}
export function DateLabel({date}:{date:string}){return <time dateTime={date}>{new Intl.DateTimeFormat('en-NG',{month:'short',year:'numeric',timeZone:'Africa/Lagos'}).format(new Date(date))}</time>}

const initialsOf=(name:string)=>name.trim().split(/\s+/).filter(Boolean).map(n=>n[0]).slice(0,2).join('').toUpperCase()||'?';
/** A person's profile photo, or their initials when they have none. Decorative: show the name beside it. */
export function Avatar({id,name,path,size=34,className=''}:{id?:string|null;name:string;path?:string|null;size?:number;className?:string}){const src=avatarUrl(id,path);const style={width:size,height:size,fontSize:Math.max(11,Math.round(size*0.36))};return src?<img className={`avatar avatar-photo ${className}`} src={src} alt="" width={size} height={size} style={style} loading="lazy" decoding="async"/>:<span className={`avatar ${className}`} style={style} aria-hidden="true">{initialsOf(name)}</span>}
