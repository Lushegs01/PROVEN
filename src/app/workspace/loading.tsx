import {ViewTransition} from 'react';
// Mirrors the overview home screen (mesh hero with its card, service chips, story cards) so content lands where the skeleton was.
// When the real page arrives the skeleton blurs away and the content rises in (see .skeleton-out / .content-in).
const Bar=({w,h=14,dark=false,style}:{w:string|number;h?:number;dark?:boolean;style?:React.CSSProperties})=><div className={`skeleton${dark?' dark':''}`} style={{width:w,height:h,...style}}/>;
export default function Loading(){return <ViewTransition exit="skeleton-out" default="none"><div className="loading-stage" role="status" aria-label="Loading workspace">
  <div className="loading-hero" style={{maxWidth:640}}>
    <div style={{display:'grid',justifyItems:'center',gap:12,marginBottom:56}}><Bar w={140} h={16} dark/><Bar w="62%" h={42} dark/></div>
    <Bar w="100%" h={62} dark style={{marginBottom:10}}/>
    <div className="loading-card" style={{borderRadius:30}}><Bar w="58%" h={24}/><Bar w="40%" style={{margin:'14px 0 52px'}}/><div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}><Bar w={90} h={20}/><Bar w={170} h={52}/></div></div>
  </div>
  <Bar w={140} h={26} style={{margin:'34px 0 18px'}}/>
  <div style={{display:'flex',flexWrap:'wrap',gap:12}}>{[150,200,180,140,170].map((w,i)=><Bar key={i} w={w} h={50}/>)}</div>
  <Bar w={160} h={26} style={{margin:'34px 0 18px'}}/>
  <div style={{display:'flex',gap:18,overflow:'hidden'}}>{[0,1,2].map(i=><Bar key={i} w={300} h={330} style={{borderRadius:34,flexShrink:0}}/>)}</div>
  <span className="loading-label"><span className="loader-mark" aria-hidden="true"/>Loading your workspace…</span>
</div></ViewTransition>}
