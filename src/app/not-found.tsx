import Link from 'next/link';
import {ArrowLeft,Compass} from 'lucide-react';
import {Logo} from '@/components/ui';
export default function NotFound(){return <main id="main" className="empty not-found"><Logo/><p className="not-found-code" aria-hidden="true">404</p><div className="empty-mark" aria-hidden="true"><Compass size={24}/></div><h1>This page isn’t <em>available.</em></h1><p>The record may be private, archived or no longer available to you.</p><div style={{display:'flex',gap:10,justifyContent:'center',flexWrap:'wrap'}}><Link href="/workspace" className="button">Return to your workspace</Link><Link href="/" className="button secondary"><ArrowLeft size={15}/>Home</Link></div></main>}
