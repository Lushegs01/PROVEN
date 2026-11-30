import {
  BadgeCheck, Bell, Briefcase, Check, ChevronDown, ChevronRight, ChevronsUpDown, CircleHelp, FileCheck2,
  FileText, FolderKanban, GraduationCap, HeartHandshake, Info, LayoutGrid, Mail, PanelLeftClose, Plus,
  Route, Search, Settings, Share2, ShieldCheck, Sparkles, type LucideIcon,
} from 'lucide-react';
import { Avatar, Status, type StatusKind } from './mock-ui';
import d from './dashboard.module.css';

const menu: { group: string; items: [string, LucideIcon, number?][] }[] = [
  { group: 'Main menu', items: [['Overview', LayoutGrid], ['Journey', Route], ['Evidence', FileText], ['Verification', ShieldCheck, 3], ['Credentials', BadgeCheck]] },
  { group: 'Identity', items: [['Skills', Sparkles], ['Sharing', Share2], ['Opportunities', Briefcase]] },
  { group: 'General', items: [['Settings & privacy', Settings]] },
];

const journey: { title: string; org: string; date: string; status: StatusKind; icon: LucideIcon }[] = [
  { title: 'Solar-powered irrigation prototype', org: 'Final-year project · Faculty of Engineering', date: 'Oct 2026', status: 'verified', icon: FolderKanban },
  { title: 'Renewable energy internship', org: 'Work experience · Engineering firm', date: 'Aug 2026', status: 'pending', icon: Briefcase },
  { title: 'Data analysis short course', org: 'Credential · Course provider', date: 'Jun 2026', status: 'signed', icon: GraduationCap },
  { title: 'STEM outreach volunteer', org: 'Contribution · Campus outreach club', date: 'Mar 2026', status: 'self', icon: HeartHandshake },
];

const activity: { title: string; detail: string; when: string; icon: LucideIcon; tone: string }[] = [
  { title: 'Verification approved', detail: 'Solar irrigation prototype', when: '2h ago', icon: ShieldCheck, tone: d.toneBlue },
  { title: 'Evidence uploaded', detail: 'Field test report.pdf · integrity checked', when: 'Yesterday', icon: FileCheck2, tone: d.tonePlain },
  { title: 'Share link created', detail: '2 records · expires in 14 days', when: 'Mon', icon: Share2, tone: d.tonePlain },
  { title: 'Skill added', detail: 'Circuit design · linked to 2 records', when: 'Sep 28', icon: Sparkles, tone: d.tonePlain },
];

/** Large illustrative product preview shown beneath the hero copy. Static, server-rendered. */
export function HeroDashboard() {
  return (
    <figure className={d.frame} aria-label="Illustrative preview of the PROVEN workspace overview, using sample data">
      <div className={d.window} aria-hidden="true">
        <aside className={d.side}>
          <div className={d.brand}>
            <span className={d.brandMark}><Check size={14} strokeWidth={3} /></span>
            proven
            <PanelLeftClose size={15} className={d.collapse} />
          </div>
          <div className={d.search}><Search size={13} />Search<kbd>⌘ K</kbd></div>
          {menu.map(({ group, items }) => (
            <div key={group} className={d.menuGroup}>
              <p className={d.group}>{group}</p>
              {items.map(([label, Icon, count], i) => (
                <span key={label} className={`${d.navItem} ${group === 'Main menu' && i === 0 ? d.navActive : ''}`}>
                  <Icon size={14} />{label}{count && <b className={d.count}>{count}</b>}
                </span>
              ))}
            </div>
          ))}
        </aside>

        <div className={d.main}>
          <header className={d.top}>
            <p className={d.welcome}>Welcome back, Adaeze</p>
            <span className={d.preview}>Illustrative preview</span>
            <div className={d.topIcons}>
              <span className={d.iconBtn}><CircleHelp size={14} /></span>
              <span className={d.iconBtn}><Mail size={14} /></span>
              <span className={d.iconBtn}><Bell size={14} /><i className={d.ping} /></span>
            </div>
            <div className={d.user}>
              <Avatar initials="AO" tone="sand" size={30} />
              <span><b>Adaeze Okafor</b><small>Mechanical Engineering</small></span>
              <ChevronsUpDown size={13} className={d.faint} />
            </div>
          </header>

          <div className={d.grid}>
            <section className={d.card}>
              <div className={d.cardHead}>Identity overview <Info size={12} className={d.faint} /><span className={d.select}>This term <ChevronDown size={12} /></span></div>
              <div className={d.big}>86%<span className={d.delta}>+12% ↑</span></div>
              <p className={d.sub}>Profile complete · 11 journey records documented</p>
              <div className={d.chart}>
                <span className={d.tooltip}>May 2026<b>7 records</b></span>
                <svg viewBox="0 0 600 150" preserveAspectRatio="none">
                  <defs>
                    <linearGradient id="dash-area" x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0" stopColor="#2376e8" stopOpacity="0.22" />
                      <stop offset="1" stopColor="#2376e8" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  {[30, 70, 110].map((y) => <line key={y} x1="0" x2="600" y1={y} y2={y} className={d.gridLine} />)}
                  <line x1="480" x2="480" y1="32" y2="150" className={d.guide} />
                  <path d="M0,102 C60,102 60,74 120,74 C180,74 180,88 240,88 C300,88 300,60 360,60 C420,60 420,32 480,32 C540,32 540,74 600,74 L600,150 L0,150 Z" fill="url(#dash-area)" />
                  <path d="M0,102 C60,102 60,74 120,74 C180,74 180,88 240,88 C300,88 300,60 360,60 C420,60 420,32 480,32 C540,32 540,74 600,74" className={d.line} />
                </svg>
                <span className={d.dot} />
              </div>
              <div className={d.axis}>{['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'].map((m) => <span key={m}>{m}</span>)}</div>
            </section>

            <section className={d.card}>
              <div className={d.cardHead}>Verification overview <Info size={12} className={d.faint} /><span className={d.select}>All records <ChevronDown size={12} /></span></div>
              <div className={d.big}>6<span className={d.of}>of 11</span></div>
              <p className={d.sub}>Records independently verified</p>
              <p className={d.breakTitle}>Status breakdown</p>
              <div className={d.legend}>
                <span><i className={d.kVerified} />Verified<b>6 records</b></span>
                <span><i className={d.kPending} />Pending review<b>3 records</b></span>
                <span><i className={d.kSelf} />Self-reported<b>2 records</b></span>
              </div>
              <div className={d.segments}>
                <span className={d.segVerified} style={{ flex: 6 }} />
                <span className={d.segPending} style={{ flex: 3 }} />
                <span className={d.segSelf} style={{ flex: 2 }} />
              </div>
              <div className={d.stats}>
                <span><b>18</b>Evidence files</span>
                <span><b>14</b>Skills</span>
                <span><b>2</b>Credentials</span>
              </div>
            </section>

            <section className={d.card}>
              <div className={d.cardHead}>Professional journey <Info size={12} className={d.faint} /><span className={d.select}>2026 <ChevronDown size={12} /></span></div>
              <div className={d.tabs}><span className={d.tabOn}>All</span><span>Projects</span><span>Experience</span><span>Contributions</span></div>
              <ul className={d.rows}>
                {journey.map(({ title, org, date, status, icon: Icon }) => (
                  <li key={title}>
                    <span className={d.rowIcon}><Icon size={14} /></span>
                    <span className={d.rowText}><b>{title}</b><small>{org}</small></span>
                    <time>{date}</time>
                    <Status kind={status} label={status === 'signed' ? 'Signed' : undefined} />
                  </li>
                ))}
              </ul>
            </section>

            <section className={d.card}>
              <div className={d.cardHead}>Recent activity<span className={d.plus}><Plus size={13} /></span></div>
              <ul className={d.activity}>
                {activity.map(({ title, detail, when, icon: Icon, tone }) => (
                  <li key={title}>
                    <span className={`${d.actIcon} ${tone}`}><Icon size={14} /></span>
                    <span className={d.rowText}><b>{title}</b><small>{detail}</small></span>
                    <span className={d.when}>{when}<ChevronRight size={13} /></span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      </div>
      <figcaption className={d.caption}>Illustrative preview with sample data, not a real student record.</figcaption>
    </figure>
  );
}
