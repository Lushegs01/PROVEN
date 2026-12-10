import {ViewTransition} from 'react';
// Mirrors the overview layout (heading, feature card, four tiles, two columns) so content lands where the skeleton was.
// When the real page arrives the skeleton blurs away and the content rises in (see .skeleton-out / .content-in).
const Bar=({w,h=14,dark=false,style}:{w:string|number;h?:number;dark?:boolean;style?:React.CSSProperties})=><div className={`skeleton${dark?' dark':''}`} style={{width:w,height:h,...style}}/>;
export default function Loading(){return <ViewTransition exit="skeleton-out" default="none"><div className="loading-stage" role="status" aria-label="Loading workspace">
  <div style={{marginBottom:28}}><Bar w={150} h={12}/><Bar w="44%" h={36} style={{margin:'14px 0 12px',borderRadius:12}}/><Bar w="32%"/></div>
  <div className="loading-hero"><Bar w={180} h={12} dark/><Bar w="46%" h={30} dark style={{margin:'18px 0 10px',borderRadius:10}}/><Bar w="38%" h={30} dark style={{borderRadius:10}}/><div style={{display:'flex',gap:10,marginTop:30}}><Bar w={190} h={40} dark style={{borderRadius:99}}/><Bar w={160} h={40} dark style={{borderRadius:99}}/></div></div>
  <div className="dash-stats">{[0,1,2,3].map(i=><div key={i} className="loading-card" style={{borderRadius:22,padding:18}}><div style={{display:'flex',justifyContent:'space-between'}}><Bar w="55%" h={12}/><Bar w={32} h={32} style={{borderRadius:10}}/></div><Bar w="40%" h={34} style={{margin:'14px 0 10px',borderRadius:10}}/><Bar w="70%" h={10}/></div>)}</div>
  <div className="loading-grid">
    <div className="loading-card"><Bar w="45%" h={18} style={{marginBottom:18}}/>{[0,1,2,3].map(i=><div className="loading-row" key={i}><Bar w={40} h={40} style={{borderRadius:12,flexShrink:0}}/><div style={{flex:1}}><Bar w={`${70-i*9}%`}/><Bar w="40%" h={10} style={{marginTop:8}}/></div><Bar w={80} h={22} style={{borderRadius:99}}/></div>)}</div>
    <div className="loading-card"><Bar w="60%" h={18} style={{marginBottom:18}}/><Bar w="100%" h={8} style={{borderRadius:99,marginBottom:18}}/>{[0,1,2,3].map(i=><Bar key={i} w="100%" h={44} style={{borderRadius:14,marginBottom:6}}/>)}</div>
  </div>
  <span className="loading-label"><span className="loader-mark" aria-hidden="true"/>Loading your workspace…</span>
</div></ViewTransition>}
