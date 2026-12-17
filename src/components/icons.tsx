/**
 * PROVEN soft icons: solid glyphs with a light sheen and white cut-outs, drawn for the tab bar,
 * navigation and quick actions. Each glyph is painted in currentColor, then overlaid with the shared
 * #pv-sheen gradient (declared once in app/layout.tsx), then its cut-outs. Line icons for actions
 * (arrows, chevrons, close) still come from lucide-react.
 */
type Glyph={body:React.ReactNode;cut?:React.ReactNode};
const circle=(cx:number,cy:number,r:number)=><circle cx={cx} cy={cy} r={r}/>;
const rect=(x:number,y:number,w:number,h:number,r:number)=><rect x={x} y={y} width={w} height={h} rx={r}/>;
const line=(d:string)=><path d={d} fill="none" stroke="#fff" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round"/>;

const glyphs={
  home:{body:rect(3,4,18,17,4.5),cut:<>{rect(3,12.4,18,1.3,0)}{rect(8,7.6,8,2.4,1.2)}</>},
  folder:{body:<path d="M2.8 7.2A3.2 3.2 0 0 1 6 4h3.5a2 2 0 0 1 1.5.7L12.5 6.4H18a3.2 3.2 0 0 1 3.2 3.2v8.2A3.2 3.2 0 0 1 18 21H6a3.2 3.2 0 0 1-3.2-3.2Z"/>,cut:<path d="M2.8 10.3h18.4v1.3H2.8Z" fill="#fff" opacity=".75"/>},
  shield:{body:<path d="M12 2.3 4.4 5.2a1.4 1.4 0 0 0-.9 1.3v4.9c0 4.7 3.3 8.8 8 10.3a1.6 1.6 0 0 0 1 0c4.7-1.5 8-5.6 8-10.3V6.5a1.4 1.4 0 0 0-.9-1.3Z"/>,cut:line('m8.6 12.2 2.4 2.4 4.6-4.8')},
  award:{body:<><path d="M8.3 13.6 6.6 21a.6.6 0 0 0 .9.6l4.5-2.4 4.5 2.4a.6.6 0 0 0 .9-.6l-1.7-7.4Z"/>{circle(12,9.2,6.8)}</>,cut:<circle cx="12" cy="9.2" r="3.4" fill="none" stroke="#fff" strokeWidth={1.9}/>},
  gift:{body:<>{rect(3.5,9.5,17,4,1.8)}{rect(5,13,14,8.5,2.2)}<path d="M12 9.4c-1-3-2.6-5.6-4.6-5.6a2.5 2.5 0 0 0 0 5 9 9 0 0 0 4.6.6Zm0 0c1-3 2.6-5.6 4.6-5.6a2.5 2.5 0 0 1 0 5 9 9 0 0 1-4.6.6Z"/></>,cut:<path d="M11.2 9.5h1.6v12h-1.6Z" fill="#fff"/>},
  more:{body:<>{circle(12,6.6,4)}{circle(6.6,16.4,4)}{circle(17.4,16.4,4)}</>},
  briefcase:{body:<><path d="M8.8 7V5.6A1.8 1.8 0 0 1 10.6 3.8h2.8a1.8 1.8 0 0 1 1.8 1.8V7h-1.9V5.8h-2.6V7Z"/>{rect(2.8,6.8,18.4,14,4)}</>,cut:<>{rect(2.8,12.4,18.4,1.3,0)}{rect(10.3,11.2,3.4,3.6,1.2)}</>},
  user:{body:<>{circle(12,7.8,4.4)}<path d="M4.4 19.8c.7-4 3.8-6.5 7.6-6.5s6.9 2.5 7.6 6.5a1.2 1.2 0 0 1-1.2 1.4H5.6a1.2 1.2 0 0 1-1.2-1.4Z"/></>},
  receipt:{body:<path d="M5 4.6A2.6 2.6 0 0 1 7.6 2h8.8A2.6 2.6 0 0 1 19 4.6V21l-2.3-1.6-2.4 1.6-2.3-1.6-2.3 1.6-2.4-1.6L5 21Z"/>,cut:<>{rect(8,6.4,8,1.7,.85)}{rect(8,10,8,1.7,.85)}{rect(8,13.6,4.6,1.7,.85)}</>},
  document:{body:<path d="M6.6 2.2h6.6l5.6 5.6v11.6a2.6 2.6 0 0 1-2.6 2.6H6.6A2.6 2.6 0 0 1 4 19.4V4.8a2.6 2.6 0 0 1 2.6-2.6Z"/>,cut:<><path d="M13.2 2.2v3.9a1.7 1.7 0 0 0 1.7 1.7h3.9" fill="#fff" opacity=".55"/>{rect(7.4,12,9.2,1.7,.85)}{rect(7.4,15.6,6,1.7,.85)}</>},
  download:{body:<><path d="M12 2.6a1.5 1.5 0 0 1 1.5 1.5v7.4l2.2-2.2a1.5 1.5 0 0 1 2.1 2.1l-4.7 4.8a1.5 1.5 0 0 1-2.2 0l-4.7-4.8a1.5 1.5 0 0 1 2.1-2.1l2.2 2.2V4.1A1.5 1.5 0 0 1 12 2.6Z"/>{rect(3.4,17.6,17.2,3.6,1.8)}</>},
  navigate:{body:circle(12,12,9.6),cut:<path d="m7.3 11.4 9.5-4.2-4.2 9.5-1.3-4Z" fill="#fff"/>},
  chat:{body:<path d="M12 2.9c5.1 0 9.2 3.7 9.2 8.4s-4.1 8.4-9.2 8.4a10 10 0 0 1-3-.4L4.6 21l1.2-3.8a8 8 0 0 1-3-5.9C2.8 6.6 6.9 2.9 12 2.9Z"/>,cut:line('m7.4 13.3 3-3.2 2.6 2.2 3.6-3.7')},
  target:{body:circle(12,12,9.6),cut:<><circle cx="12" cy="12" r="5.4" fill="none" stroke="#fff" strokeWidth={1.8}/>{circle(12,12,1.9)}</>},
  shapes:{body:<>{rect(3,13,8,8,2.2)}{circle(17,17,4.2)}<path d="M7 2.8a1 1 0 0 1 1.7 0l3.8 6.6a1 1 0 0 1-.9 1.5H4.1a1 1 0 0 1-.9-1.5Z"/>{rect(13,3,8,8,4)}</>},
  clipboard:{body:<>{rect(4.2,4,15.6,18,3.4)}{rect(8.4,2.2,7.2,4,1.8)}</>,cut:line('m8.7 13.4 2.3 2.3 4.3-4.5')},
  send:{body:<path d="M20.3 2.7a.7.7 0 0 1 .9.9l-6.5 17a.8.8 0 0 1-1.5 0l-2.6-6.9-6.9-2.6a.8.8 0 0 1 0-1.5Z"/>,cut:line('m10.8 13.2 4.6-4.6')},
  settings:{body:<>{circle(12,12,7)}{[0,45,90,135,180,225,270,315].map(a=><rect key={a} x={10.3} y={1.9} width={3.4} height={4.6} rx={1.3} transform={`rotate(${a} 12 12)`}/>)}</>,cut:circle(12,12,2.9)},
  bell:{body:<><path d="M12 2.8a6.2 6.2 0 0 1 6.2 6.2v3.5l1.7 2.8a1.1 1.1 0 0 1-1 1.7H5.1a1.1 1.1 0 0 1-1-1.7l1.7-2.8V9A6.2 6.2 0 0 1 12 2.8Z"/>{circle(12,19.6,2.3)}</>},
  pin:{body:<path d="M12 2.2a7.2 7.2 0 0 1 7.2 7.2c0 5.2-6 11.2-6.6 11.9a.8.8 0 0 1-1.2 0C10.8 20.6 4.8 14.6 4.8 9.4A7.2 7.2 0 0 1 12 2.2Z"/>,cut:circle(12,9.4,2.6)},
  clock:{body:circle(12,12,9.6),cut:line('M12 7.4V12l3 2')},
  check:{body:circle(12,12,9.6),cut:line('m8 12.2 2.8 2.8 5.2-5.4')},
  lock:{body:<><path d="M7.6 10V7.6a4.4 4.4 0 0 1 8.8 0V10h-2.3V7.6a2.1 2.1 0 0 0-4.2 0V10Z"/>{rect(4.4,9.6,15.2,12,3.6)}</>,cut:<>{circle(12,14.6,1.8)}{rect(11.2,15,1.6,3.2,.8)}</>},
  building:{body:rect(4.2,2.6,15.6,18.8,3.4),cut:<>{rect(7.6,6.4,3,2.6,.8)}{rect(13.4,6.4,3,2.6,.8)}{rect(7.6,11,3,2.6,.8)}{rect(13.4,11,3,2.6,.8)}{rect(10.3,16,3.4,5.4,1)}</>},
  plus:{body:circle(12,12,9.6),cut:line('M12 7.8v8.4M7.8 12h8.4')},
  share:{body:<>{circle(17.6,5.6,3.4)}{circle(6.4,12,3.4)}{circle(17.6,18.4,3.4)}<path d="m8.9 10.6 6.4-3.6.9 1.6-6.4 3.6Zm0 2.8.9-1.6 6.4 3.6-.9 1.6Z"/></>},
  search:{body:<>{circle(10.6,10.6,7.6)}<rect x={15.2} y={14} width={3.6} height={8} rx={1.8} transform="rotate(-45 17 18)"/></>,cut:circle(10.6,10.6,4.2)},
  card:{body:rect(2.6,5,18.8,14,3.6),cut:<>{rect(2.6,8.4,18.8,2.4,0)}{rect(5.8,14.2,5,1.8,.9)}</>},
} satisfies Record<string,Glyph>;

export type SoftIconName=keyof typeof glyphs;

/** A filled PROVEN icon. Decorative by default: label the control that holds it. */
export function SoftIcon({name,size=22,className,title}:{name:SoftIconName;size?:number;className?:string;title?:string}){
  const g:Glyph=glyphs[name];
  return <svg className={`soft-icon ${className??''}`} width={size} height={size} viewBox="0 0 24 24" role={title?'img':undefined} aria-label={title} aria-hidden={title?undefined:true} focusable="false">
    <g fill="currentColor">{g.body}</g>
    <g fill="url(#pv-sheen)" className="soft-icon-sheen">{g.body}</g>
    {g.cut&&<g fill="#fff" className="soft-icon-cut">{g.cut}</g>}
  </svg>;
}

/** Shared gradients for SoftIcon. Rendered once, in the root layout. */
export function SoftIconDefs(){
  return <svg width="0" height="0" aria-hidden="true" focusable="false" style={{position:'absolute'}}>
    <defs>
      <linearGradient id="pv-sheen" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".5"/><stop offset=".6" stopColor="#fff" stopOpacity=".06"/><stop offset="1" stopColor="#fff" stopOpacity="0"/></linearGradient>
    </defs>
  </svg>;
}
