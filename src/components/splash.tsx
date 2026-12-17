/**
 * The opening animation: a full-screen blue panel where the PROVEN mark settles in, its tick draws,
 * the wordmark rises and a short loading line fills, before the panel lifts away to reveal the page.
 *
 * It is server-rendered and pure CSS, so it plays from the first paint and never waits on JavaScript;
 * if a script fails it still ends on its own. It plays once per browser session (when the app is
 * opened, not on every page): the inline script below turns it off for later full page loads in the
 * same tab before anything is painted. It never takes a click (pointer-events: none) and is hidden
 * from assistive technology. With reduced motion, the global rule in globals.css ends it at once.
 */
const skipScript=`try{var s=sessionStorage;if(s.getItem('pv-opened'))document.documentElement.dataset.splash='off';else s.setItem('pv-opened','1')}catch(e){}`;

export function Splash(){
  return <>
    {/* Runs before the splash below is parsed, so a repeat visit never shows it even for a frame. */}
    <script dangerouslySetInnerHTML={{__html:skipScript}}/>
    <div className="splash" aria-hidden="true">
      <div className="splash-glow"/>
      <div className="splash-inner">
        <div className="splash-mark">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" pathLength={1}/></svg>
        </div>
        <div className="splash-word"><span>proven</span><i>.</i></div>
        <p className="splash-tag">Your work. Your proof. Your future.</p>
        <div className="splash-line"><span/></div>
      </div>
    </div>
  </>;
}
