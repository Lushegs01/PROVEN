'use client';
// retry() re-fetches the server-rendered page; reset() alone would re-render the same failed result.
export default function ErrorPage({error,retry}:{error:Error&{digest?:string};retry:()=>void}){return <div className="empty"><h2 style={{fontSize:25}}>We couldn’t load this workspace.</h2><p>Something went wrong on our side. Your saved work is safe. Please try again.</p>{error?.digest&&<p className="muted" style={{fontSize:11}}>Reference: {error.digest}</p>}<button className="button" onClick={()=>retry()}>Try again</button></div>}
