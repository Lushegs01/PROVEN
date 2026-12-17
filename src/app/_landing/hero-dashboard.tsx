import { ArrowUpRight, Bell, Check, ChevronRight } from 'lucide-react';
import { workspaceLinks } from '@/components/workspace-nav';
import { SoftIcon, type SoftIconName } from '@/components/icons';
import d from './dashboard.module.css';

/*
 * A scaled-down copy of the real workspace overview (app/workspace/page.tsx) as a signed-in student
 * sees it. Keep the layout, wording and status styles in step with that page so the preview shows
 * people what they will actually get. Navigation comes from the same list the real sidebar uses.
 */

const services: [string, SoftIconName][] = [
  ['Add a record', 'receipt'], ['Upload evidence', 'download'], ['Request verification', 'shield'], ['Check a job', 'target'], ['Opportunities', 'navigate'], ['Skills', 'shapes'],
];
const stories: { category: string; title: string; meta: string; tone: string; icon: SoftIconName }[] = [
  { category: 'Academic project', title: 'Solar-powered irrigation prototype', meta: 'Oct 2026 · Verified', tone: d.blue, icon: 'folder' },
  { category: 'Internship', title: 'Renewable energy internship', meta: 'Aug 2026 · Pending verification', tone: d.violet, icon: 'briefcase' },
  { category: 'Course', title: 'Data analysis short course', meta: 'Jun 2026 · Verified', tone: d.cyan, icon: 'award' },
];

export function HeroDashboard() {
  return (
    <figure className={d.frame} aria-label="Illustrative preview of the PROVEN workspace overview, using sample data">
      <div className={d.window} aria-hidden="true">
        <aside className={d.side}>
          <span className={`logo ${d.logo}`}><span className="logo-icon"><Check size={23} strokeWidth={3} /></span>proven<span className="logo-dot">.</span></span>
          <p className={d.label}>Your professional space</p>
          <nav className={d.nav}>
            {workspaceLinks.map(([label, , icon], i) => (
              <span key={label} className={`${d.navItem} ${i === 0 ? d.navActive : ''}`}><SoftIcon name={icon} size={15} />{label}</span>
            ))}
          </nav>
          <div className={d.help}>
            <b>Your next chapter starts here.</b>
            <p>Small steps today. A stronger professional story tomorrow.</p>
            <span>Add to your journey <ArrowUpRight size={10} /></span>
          </div>
        </aside>

        <div className={d.main}>
          <header className={d.top}>
            <b>Overview</b>
            <span className={d.round}><Bell size={13} /></span>
            <span className={d.avatar}>AO</span>
          </header>

          <div className={d.content}>
            <section className={d.hero}>
              <p className={d.hello}>Welcome back</p>
              <p className={d.name}>Adaeze Okafor</p>
              <div className={d.alert}><span className={d.alertBadge}><SoftIcon name="receipt" size={26} /><b>2</b></span>You have 2 records in review<ChevronRight size={13} /></div>
              <div className={d.card}>
                <div className={d.cardTop}>
                  <b>Profile 80% complete</b>
                  <span><SoftIcon name="clock" size={13} />1 step left to finish</span>
                </div>
                <div className={d.cardFoot}><span><b>11</b> records · 18 evidence · 6 verified</span><span className={d.gloss}>Complete profile</span></div>
              </div>
            </section>

            <div className={d.side2}>
              <p className={d.h}>Services</p>
              <div className={d.chips}>{services.map(([label, icon]) => <span key={label} className={d.chip}><SoftIcon name={icon} size={15} />{label}</span>)}</div>
              <p className={d.h}>Proven ID</p>
              <div className={d.id}>
                <b className={d.idNo}>PV-7F3A21C9E4</b>
                <span className={d.idPerson}><span className={d.idAvatar}>AO</span><span><b>Adaeze Okafor</b><small>Personal workspace</small></span></span>
              </div>
            </div>

            <div className={d.journey}>
              <p className={d.h}>Your journey</p>
              <div className={d.stories}>
                {stories.map(s => (
                  <div key={s.title} className={`${d.story} ${s.tone}`}>
                    <span className={d.storyArt}><SoftIcon name={s.icon} size={86} /></span>
                    <span className={d.tag}>{s.category}</span>
                    <span><b>{s.title}</b><small>{s.meta}</small></span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
      <figcaption className={d.caption}>Illustrative preview with sample data, not a real student record.</figcaption>
    </figure>
  );
}
