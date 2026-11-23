import Link from 'next/link';
import { Inter } from 'next/font/google';
import {
  ArrowRight, BadgeCheck, BriefcaseBusiness, ChevronDown, FileCheck2, Fingerprint,
  GraduationCap, LockKeyhole, MoreVertical, Paperclip, Plus, ShieldCheck, Waypoints,
} from 'lucide-react';
import { Logo } from '@/components/ui';
import styles from './landing.module.css';

const display = Inter({ subsets: ['latin'], weight: ['400', '500', '600'] });

const features = [
  { icon: Fingerprint, title: 'Professional identity', description: 'Build a profile that stays with you from school into work.' },
  { icon: Waypoints, title: 'Journey & evidence', description: 'Document projects and contributions. Attach the evidence behind them.' },
  { icon: ShieldCheck, title: 'Verification & credentials', description: 'Request an independent review and see who verified your work.' },
  { icon: FileCheck2, title: 'Skills & assessments', description: 'Connect your skills to projects and assessed work.' },
  { icon: BriefcaseBusiness, title: 'Opportunities', description: 'Find roles and share the records that support your application.' },
];

const audiences = [
  { title: 'Students', description: 'Build a professional record from your first project. Registration is open to students across Nigeria.', href: '/register', action: 'Build your identity' },
  { title: 'Employers', description: 'Discover talent and review the evidence applicants choose to share with you.', href: '/workspace/employer', action: 'Explore recruitment' },
  { title: 'Institutions & issuers', description: 'Review claims within your authority and issue credentials people can check.', href: '/workspace/console', action: 'Explore verification' },
];

const questions = [
  ['Can I join if my institution isn’t a partner?', 'Yes. Students across Nigeria can register. Your affiliation is labelled provisional until an authorised process verifies it.'],
  ['Is a profile the same as a verified credential?', 'Your profile brings together your claims and evidence. A signed credential has its own issuer, proof and status.'],
  ['What happens when I graduate?', 'Your identity stays with you. Education affiliations remain part of your professional record.'],
  ['Who makes hiring decisions?', 'Employers make recruitment decisions. You choose which records to share with your application.'],
  ['Is it free for students?', 'Core identity, basic journey records and basic sharing are free.'],
];

export default function Home() {
  return (
    <div className={`${styles.landing} ${display.className}`}>
      <div className={styles.stage}>
        <div className={styles.frame}>
          <div className={styles.aurora} aria-hidden="true" />
          <header className={styles.header}>
            <Logo light />
            <nav className={styles.navigation} aria-label="Main navigation">
              <a className={styles.navActive} href="#platform">Platform</a>
              <a href="#how">How it works</a>
              <a href="#who">Who it’s for</a>
              <a href="#faq-title">FAQ</a>
              <Link href="/verify">Verify</Link>
            </nav>
            <div className={styles.headerActions}>
              <Link href="/login">Sign in</Link>
              <Link className={styles.outlineBtn} href="/register">Get started</Link>
            </div>
          </header>

          <main id="main">
            <section className={styles.hero} aria-labelledby="landing-title">
              <span className={styles.chip}>Free for students across Nigeria</span>
              <h1 id="landing-title">
                Your work. Your proof. <span>Your future.</span>
              </h1>
              <p className={styles.heroDescription}>
                Bring your projects, skills and credentials together in a
                professional identity you can share on your terms.
              </p>
              <div className={styles.heroCtas}>
                <span className={styles.ctaHalo}>
                  <Link className={styles.ctaPill} href="/register">
                    Create your profile
                    <span className={styles.ctaArrow}><ArrowRight size={18} aria-hidden="true" /></span>
                  </Link>
                </span>
                <Link className={styles.ghostLink} href="/workspace">Explore the platform</Link>
              </div>

              <div className={styles.showcase} aria-hidden="true">
                <svg className={styles.connectors} viewBox="0 0 1000 300" preserveAspectRatio="none">
                  <path d="M160 300V110q0-40 40-40h70" />
                  <path d="M840 300V110q0-40-40-40h-70" />
                </svg>
                <div className={`${styles.sideChip} ${styles.sideLeft}`}>
                  <small><i />Evidence attached</small>
                  <strong>+4 files</strong>
                  <span className={styles.sideIcon}><Paperclip size={11} /></span>
                </div>
                <div className={`${styles.sideChip} ${styles.sideRight}`}>
                  <small><i />Review requested</small>
                  <strong>1 claim</strong>
                  <span className={styles.sideIcon}><ShieldCheck size={11} /></span>
                </div>
                <div className={styles.passport}>
                  <div className={styles.passportTop}>
                    <strong>Professional passport</strong>
                    <div className={styles.passportTools}>
                      <span className={styles.miniChip}>5 records</span>
                      <span className={styles.plus}><Plus size={14} /></span>
                      <MoreVertical size={16} />
                    </div>
                  </div>
                  <div className={styles.passportBody}>
                    <div>
                      <p className={styles.balanceLabel}>Verified achievements <span>+3 this term</span></p>
                      <p className={styles.balance}>12 records</p>
                    </div>
                    <div className={styles.credential}>
                      <div className={styles.credentialTop}><small>Signed credential</small><BadgeCheck size={13} /></div>
                      <p>•••• NG-2629</p>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </main>
        </div>
      </div>

      <ul className={styles.signals} aria-label="Platform capabilities">
        {features.map(({ icon: Icon, title }) => (
          <li key={title}><span className={styles.signalIcon}><Icon size={18} strokeWidth={1.75} aria-hidden="true" /></span><span>{title}</span></li>
        ))}
      </ul>

      <section className={styles.overview} id="platform">
        <div>
          <span className={styles.chip}>Built to last</span>
          <h2>A professional record <span>that grows with you.</span></h2>
        </div>
        <div className={styles.glassCard}>
          <span className={styles.featureIcon}><GraduationCap size={20} aria-hidden="true" /></span>
          <h3>Open to every student</h3>
          <p>Join from any institution in Nigeria and keep your record after you graduate.</p>
        </div>
        <div className={styles.glassCard}>
          <span className={styles.featureIcon}><LockKeyhole size={18} aria-hidden="true" /></span>
          <h3>Private by default</h3>
          <p>Choose which records to share, set an expiry and revoke access when you need to.</p>
        </div>
      </section>

      <section className={styles.section} id="how">
        <span className={styles.chip}>How it works</span>
        <h2>From first project to next opportunity</h2>
        <div className={styles.features}>
          {features.map(({ icon: Icon, title, description }, index) => (
            <article key={title} className={styles.glassCard}>
              <div className={styles.cardTop}>
                <span className={styles.featureIcon}><Icon size={20} aria-hidden="true" /></span>
                <span className={styles.step}>0{index + 1}</span>
              </div>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className={styles.section} id="who">
        <span className={styles.chip}>Who it’s for</span>
        <h2>Who PROVEN is for</h2>
        <div className={styles.audiences}>
          {audiences.map(({ title, description, href, action }) => (
            <article key={title} className={styles.glassCard}>
              <h3>{title}</h3>
              <p>{description}</p>
              <Link href={href}>{action}<ArrowRight size={15} aria-hidden="true" /></Link>
            </article>
          ))}
        </div>
      </section>

      <section className={styles.faq} aria-labelledby="faq-title">
        <div>
          <span className={styles.chip}>Questions</span>
          <h2 id="faq-title">Frequently asked questions</h2>
        </div>
        <div className={styles.faqList}>
          {questions.map(([question, answer]) => (
            <details key={question}>
              <summary>{question}<ChevronDown size={17} aria-hidden="true" /></summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section className={styles.final}>
        <div className={styles.finalAurora} aria-hidden="true" />
        <h2>Give your work a place to live.</h2>
        <p>Free for students. Private by default. Yours for life.</p>
        <span className={styles.ctaHalo}>
          <Link className={styles.ctaPill} href="/register">
            Create your free identity
            <span className={styles.ctaArrow}><ArrowRight size={18} aria-hidden="true" /></span>
          </Link>
        </span>
      </section>

      <footer className={styles.footer}>
        <Logo light />
        <nav aria-label="Footer">
          <Link href="/privacy">Privacy</Link>
          <Link href="/verify">Check a credential</Link>
        </nav>
        <small>© {new Date().getFullYear()} PROVEN</small>
      </footer>
    </div>
  );
}
