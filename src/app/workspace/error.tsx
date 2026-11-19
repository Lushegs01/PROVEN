'use client';
export default function ErrorPage({reset}:{reset:()=>void}){return <div className="empty"><h2 style={{fontSize:25}}>We couldn’t load this workspace.</h2><p>No changes were confirmed. Check your connection and try again.</p><button className="button" onClick={reset}>Try again</button></div>}
