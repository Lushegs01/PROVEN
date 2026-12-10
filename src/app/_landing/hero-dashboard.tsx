import {
  ArrowUpRight, Bell, BriefcaseBusiness, Check, ChevronRight, FileCheck2, FolderKanban, GraduationCap, HeartHandshake,
  Plus, Settings, Shapes, ShieldCheck, Sparkles, UserRound, Waypoints, type LucideIcon,
} from 'lucide-react';
import { workspaceLinks } from '@/components/workspace-nav';
import d from './dashboard.module.css';

/*
 * A scaled-down copy of the real workspace overview (app/workspace/page.tsx) as a signed-in student
 * sees it. Keep the layout, wording and status styles in step with that page so the preview shows
 * people what they will actually get. Navigation comes from the same list the real sidebar uses.
 */

const pct = 75;
const ring = 2 * Math.PI * 60;

const stats: { label: string; value: number; note: string; icon: LucideIcon; tone: string; bg: string }[] = [
  { label: 'Journey records', value: 11, note: 'Active professional records', icon: Waypoints, tone: '#1a6cf0', bg: '#eaf2ff' },
  { label: 'Evidence attached', value: 18, note: 'The substance behind your story', icon: FileCheck2, tone: '#7a4be0', bg: '#f1ebfd' },
  { label: 'Verified records', value: 6, note: 'Independently reviewed claims', icon: ShieldCheck, tone: '#17924f', bg: '#e6f6ed' },
  { label: 'Skills documented', value: 14, note: 'Connect skills to your work', icon: Shapes, tone: '#c2650a', bg: '#fff3e4' },
];

type BadgeKind = 'verified' | 'pending' | 'plain';
const journey: { category: string; date: string; title: string; status: string; kind: BadgeKind; icon: LucideIcon }[] = [
  { category: 'Academic project', date: 'Oct 2026', title: 'Solar-powered irrigation prototype', status: 'Verified', kind: 'verified', icon: FolderKanban },
  { category: 'Internship', date: 'Aug 2026', title: 'Renewable energy internship', status: 'Pending verification', kind: 'pending', icon: BriefcaseBusiness },
  { category: 'Course', date: 'Jun 2026', title: 'Data analysis short course', status: 'Verified', kind: 'verified', icon: GraduationCap },
  { category: 'Volunteering', date: 'Mar 2026', title: 'STEM outreach volunteer', status: 'Self-reported', kind: 'plain', icon: HeartHandshake },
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
                <p className={d.eyebrow}>Your professional identity starts here</p>
                <p className={d.heroTitle}>Good work deserves more than <em>a line on a CV.</em></p>
                <p className={d.heroText}>Bring your projects, experiences and skills together. Build a record that grows with you, one achievement at a time.</p>
                <div className={d.heroActions}>
                  <span className={d.button}>Build your professional profile <ArrowUpRight size={11} /></span>
                  <span className={`${d.button} ${d.ghost}`}>Attach evidence to a record</span>
                </div>
              </div>
              <div className={d.ring}>
                <svg viewBox="0 0 140 140">
                  <defs><linearGradient id="mock-ring" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#7fd3ff" /><stop offset=".5" stopColor="#6ea8ff" /><stop offset="1" stopColor="#b79bff" /></linearGradient></defs>
                  <circle className={d.track} cx="70" cy="70" r="60" />
                  <circle className={d.value} cx="70" cy="70" r="60" strokeDasharray={ring} strokeDashoffset={ring * (1 - pct / 100)} />
                </svg>
                <span><b>{pct}%</b>Profile<br />complete</span>
              </div>
            </section>

            <section className={d.stats}>
              {stats.map(({ label, value, note, icon: Icon, tone, bg }) => (
                <div key={label} className={d.stat}>
                  <span className={d.statTop}><span>{label}</span><span className={d.statIcon} style={{ color: tone, background: bg }}><Icon size={12} /></span></span>
                  <b>{value}</b>
                  <small>{note}</small>
                </div>
              ))}
            </section>

            <div className={d.grid}>
              <section className={d.panel}>
                <div className={d.panelHead}><b>Your professional journey</b><span>View all <ArrowUpRight size={11} /></span></div>
                <div className={d.segmented}><span className={d.segOn}>All</span><span>Projects</span><span>Experience</span><span>Learning</span></div>
                <ul className={d.rows}>
                  {journey.map(({ category, date, title, status, kind, icon: Icon }) => (
                    <li key={title}>
                      <span className={d.rowIcon}><Icon size={14} /></span>
                      <span className={d.rowText}><b>{title}</b><small>{category} · {date}</small></span>
                      <span className={`${d.badge} ${d[kind]}`}>{status}</span>
                    </li>
                  ))}
                </ul>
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
                        <ChevronRight size={11} />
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
