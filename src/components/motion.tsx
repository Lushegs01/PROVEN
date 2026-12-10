'use client';
/**
 * Motion primitives shared by every page.
 * - RouteProgress: a thin top bar that starts the moment an internal link is clicked and completes when the new route renders.
 * - PointerGlow: feeds the pointer position to cards (CSS vars --mx/--my) so they can draw a soft spotlight under the cursor.
 * - CountUp: eases a number up from zero the first time it scrolls into view.
 * All of them do nothing (or render the final state) when the user prefers reduced motion.
 */
import {useEffect,useRef,useState} from 'react';
import {usePathname,useSearchParams} from 'next/navigation';

const reduced=()=>typeof window!=='undefined'&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function RouteProgress(){
  const pathname=usePathname();
  const search=useSearchParams();
  const [state,setState]=useState<'idle'|'loading'|'done'>('idle');
  const started=useRef(false);
  useEffect(()=>{
    const onClick=(e:MouseEvent)=>{
      if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
      const a=(e.target as Element|null)?.closest?.('a[href]') as HTMLAnchorElement|null;
      if(!a||a.target&&a.target!=='_self'||a.hasAttribute('download'))return;
      const url=new URL(a.href,location.href);
      if(url.origin!==location.origin||url.pathname.startsWith('/api/'))return;
      if(url.pathname===location.pathname&&url.search===location.search)return;
      started.current=true;setState('loading');
    };
    document.addEventListener('click',onClick,true);
    return()=>document.removeEventListener('click',onClick,true);
  },[]);
  useEffect(()=>{
    if(!started.current)return;
    started.current=false;setState('done');
    const t=setTimeout(()=>setState('idle'),520);
    return()=>clearTimeout(t);
  },[pathname,search]);
  return <div className="route-progress" data-state={state} aria-hidden="true"><span/></div>;
}

const glowTargets='[data-glow],.panel,.dash-stat,.list-card,.form,.auth-card';
export function PointerGlow(){
  useEffect(()=>{
    if(reduced()||!matchMedia('(hover: hover)').matches)return;
    let frame=0;let last:PointerEvent|null=null;
    const run=()=>{frame=0;const e=last;if(!e)return;const el=(e.target as Element|null)?.closest?.(glowTargets) as HTMLElement|null;if(!el)return;const r=el.getBoundingClientRect();el.style.setProperty('--mx',`${e.clientX-r.left}px`);el.style.setProperty('--my',`${e.clientY-r.top}px`)};
    const move=(e:PointerEvent)=>{last=e;if(!frame)frame=requestAnimationFrame(run)};
    document.addEventListener('pointermove',move,{passive:true});
    return()=>{document.removeEventListener('pointermove',move);cancelAnimationFrame(frame)};
  },[]);
  return null;
}

export function CountUp({value,duration=1100}:{value:number;duration?:number}){
  const ref=useRef<HTMLSpanElement>(null);
  const [shown,setShown]=useState(value);
  useEffect(()=>{
    const el=ref.current;
    if(!el||reduced()||value===0){setShown(value);return}
    let raf=0;
    const io=new IntersectionObserver(([entry])=>{
      if(!entry.isIntersecting)return;io.disconnect();
      const start=performance.now();
      const tick=(now:number)=>{const t=Math.min(1,(now-start)/duration);setShown(Math.round(value*(1-Math.pow(2,-10*t))));if(t<1)raf=requestAnimationFrame(tick);else setShown(value)};
      setShown(0);raf=requestAnimationFrame(tick);
    });
    io.observe(el);
    return()=>{io.disconnect();cancelAnimationFrame(raf)};
  },[value,duration]);
  return <span ref={ref}><span className="sr-only">{value}</span><span aria-hidden="true">{shown}</span></span>;
}
