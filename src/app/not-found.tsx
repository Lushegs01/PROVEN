import Link from 'next/link';
export default function NotFound(){return <main id="main" className="empty" style={{maxWidth:650,margin:'100px auto'}}><h1>This page isn’t available.</h1><p>The record may be private, archived or no longer available to you.</p><Link href="/workspace" className="button">Return to your workspace</Link></main>}
