import {
  ArrowRight, ArrowUpRight, Bell, Check, ChevronRight, FileCheck2, Plus, Settings, Shapes, ShieldCheck,
  Sparkles, UserRound, Waypoints, type LucideIcon,
} from 'lucide-react';
import { workspaceLinks } from '@/components/workspace-nav';
import d from './dashboard.module.css';

/*
 * A scaled-down copy of the real workspace overview (app/workspace/page.tsx) as a signed-in student
 * sees it. Keep the layout, wording and status styles in step with that page so the preview shows
 * people what they will actually get. Navigation comes from the same list the real sidebar uses.
 */

const pct = 86;
const ring = 2 * Math.PI * 70;

const stats: { label: string; value: number; note: string; icon: LucideIcon; tone: string; bg: string }[] = [
  { label: 'Journey records', value: 11, note: 'Active professional records', icon: Waypoints, tone: '#0b56ae', bg: '#e8f2fe' },
  { label: 'Evidence attached', value: 18, note: 'The substance behind your story', icon: FileCheck2, tone: '#6d4bd8', bg: '#f0ebfd' },
  { label: 'Verified records', value: 6, note: 'Independently reviewed claims', icon: ShieldCheck, tone: '#11865a', bg: '#e3f6ec' },
  { label: 'Skills documented', value: 14, note: 'Connect skills to your work', icon: Shapes, tone: '#c2690c', bg: '#fff0df' },
];

type BadgeKind = 'verified' | 'pending' | 'plain';
const journey: { category: string; date: string; title: string; contribution: string; status: string; kind: BadgeKind }[] = [
  { category: 'Academic project', date: 'Oct 2026', title: 'Solar-powered irrigation prototype', contribution: 'Designed the sensor circuit and led field testing on two smallholder farms.', status: 'Verified', kind: 'verified' },
  { category: 'Internship', date: 'Aug 2026', title: 'Renewable energy internship', contribution: 'Modelled panel output for three client sites and presented the results.', status: 'Pending verification', kind: 'pending' },
  { category: 'Volunteering', date: 'Mar 2026', title: 'STEM outreach volunteer', contribution: 'Ran weekly electronics clubs for secondary-school students.', status: 'Self-reported', kind: 'plain' },
];

const checklist: [string, boolean][] = [
  ['Introduce yourself', true], ['Add a professional headline', true], ['Tell your story', true], ['Add your location', false],
];

export function HeroDashboard() {
  return (
    <figure className={d.frame} aria-label="Illustrative preview of the PROVEN workspace overview, using sample data">
      <div className={d.window} aria-hidden="true">
        <aside className={d.side}>
          <span className={`logo ${d.logo}`}><span className="logo-icon"><Check size={23} strokeWidth={3} /></span>proven<span className="logo-dot">.</span></span>
          <p className={d.label}>Your professional space</p>
          <nav className={d.nav}>
            {workspaceLinks.map(([label, , Icon], i) => (
              <span key={label} className={`${d.navItem} ${i === 0 ? d.navActive : ''}`}><Icon size={14} />{label}</span>
            ))}
          </nav>
          <div className={d.help}>
            <b>Your next chapter starts here.</b>
            <p>Small steps today. A stronger professional story tomorrow.</p>
            <span>Add to your journey <ArrowUpRight size={10} /></span>
          </div>
          <span className={d.navItem}><Settings size={14} />Settings &amp; privacy</span>
          <div className={d.account}>
            <span className={d.avatar}>AO</span>
            <span><b>Adaeze Okafor</b><small>Personal workspace</small></span>
          </div>
        </aside>

        <div className={d.main}>
          <header className={d.top}>
            <span className={d.crumb}><span className={d.crumbRoot}>My workspace <ChevronRight size={11} /></span><b>Overview</b></span>
            <span className={d.pill}>Illustrative preview</span>
            <Bell size={15} className={d.bell} />
            <span className={d.avatar}>AO</span>
          </header>

          <div className={d.content}>
            <div className={d.heading}>
              <div>
                <p className={d.eyebrow}>Your progress, in perspective</p>
                <p className={d.title}>Welcome back, Adaeze.</p>
                <p className={d.subtitle}>Every experience adds to your story. Make this one count.</p>
              </div>
              <span className={d.button}><Plus size={13} />Add a record</span>
            </div>

            <section className={d.hero}>
              <div>
                <p className={d.heroEyebrow}>Your professional identity starts here</p>
                <p className={d.heroTitle}>Good work deserves more than a line on a CV.</p>
                <p className={d.heroText}>Bring your projects, experiences and skills together. Build a record that grows with you, one achievement at a time.</p>
                <div className={d.heroActions}>
                  <span className={d.heroBtn}>Build your professional profile <ArrowUpRight size={11} /></span>
                  <span className={`${d.heroBtn} ${d.heroGhost}`}>Attach evidence to a record</span>
                </div>
              </div>
              <div className={d.ring}>
                <svg viewBox="0 0 168 168">
                  <circle className={d.track} cx="84" cy="84" r="70" />
                  <circle className={d.value} cx="84" cy="84" r="70" strokeDasharray={ring} strokeDashoffset={ring * (1 - pct / 100)} />
                </svg>
                <span><b>{pct}%</b>Profile<br />complete</span>
              </div>
            </section>

            <section className={d.stats}>
              {stats.map(({ label, value, note, icon: Icon, tone, bg }) => (
                <div key={label} className={d.stat}>
                  <span className={d.statIcon} style={{ color: tone, background: bg }}><Icon size={15} /></span>
                  <b>{value}</b>
                  <span>{label}</span>
                  <small>{note}</small>
                </div>
              ))}
            </section>

            <div className={d.grid}>
              <section className={d.panel}>
                <div className={d.panelHead}><b>Your professional journey</b><span>View journey <ArrowUpRight size={11} /></span></div>
                <ol className={d.timeline}>
                  {journey.map((r) => (
                    <li key={r.title}>
                      <i className={d.dot} />
                      <div className={d.record}>
                        <div className={d.recordMeta}><span>{r.category}</span><span>{r.date}</span></div>
                        <b>{r.title}</b>
                        <p>{r.contribution}</p>
                        <span className={`${d.badge} ${d[r.kind]}`}>{r.kind === 'verified' && <ShieldCheck size={10} />}{r.status}</span>
                      </div>
                    </li>
                  ))}
                </ol>
              </section>

              <section className={d.panel}>
                <div className={d.panelHead}><b>Your profile, taking shape</b><UserRound size={14} className={d.brandIcon} /></div>
                <div className={d.panelBody}>
                  <div className={d.progressHead}><span>Profile introduction</span><b>{pct}%</b></div>
                  <div className={d.progress}><span style={{ width: `${pct}%` }} /></div>
                  <div className={d.checklist}>
                    {checklist.map(([label, done]) => (
                      <span key={label} className={done ? d.done : ''}>
                        <i className={d.check}>{done && <Check size={9} strokeWidth={3} />}</i>
                        <span>{label}</span>
                        <ArrowRight size={11} />
                      </span>
                    ))}
                  </div>
                  <div className={d.tip}><b><Sparkles size={11} />A stronger story starts with specifics.</b>Tell people what you personally contributed, then connect the evidence that shows it.</div>
                </div>
              </section>
            </div>
          </div>
        </div>
      </div>
      <figcaption className={d.caption}>Illustrative preview with sample data, not a real student record.</figcaption>
    </figure>
  );
}
