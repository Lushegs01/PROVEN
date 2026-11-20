import Link from 'next/link';
import {
  BriefcaseBusiness, ChevronDown, FileCheck2, Fingerprint,
  GraduationCap, LockKeyhole, ShieldCheck, Waypoints,
} from 'lucide-react';
import { Logo } from '@/components/ui';
import styles from './landing.module.css';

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
    <div className={styles.landing}>
      <div className={styles.masthead}>
        <div className={styles.atmosphere} aria-hidden="true" />
        <header className={styles.header}>
          <Logo light />
          <nav className={styles.navigation} aria-label="Main navigation">
            <a href="#platform">The platform</a>
            <a href="#how">How it works</a>
            <a href="#who">Who it’s for</a>
          </nav>
          <div className={styles.headerActions}>
            <Link href="/login">Sign in</Link>
            <Link className={styles.headerCta} href="/register">Get started</Link>
          </div>
        </header>

        <main id="main">
          <section className={styles.hero} aria-labelledby="landing-title">
            <a className={styles.introLink} href="#platform">
              <Fingerprint size={15} aria-hidden="true" /> Your professional passport
              <ChevronDown size={14} aria-hidden="true" />
            </a>
            <h1 id="landing-title">Your work. Your proof. <em>Your future.</em></h1>
            <p className={styles.heroDescription}>
              Build a professional identity backed by your projects, skills and achievements.
              Share it on your terms, wherever your career takes you.
            </p>
            <div className={styles.passport}>
              <span className={styles.passportIcon}><Fingerprint size={26} aria-hidden="true" /></span>
              <div className={styles.passportText}>
                <strong>Start your professional passport</strong>
                <span>Free for students across Nigeria</span>
              </div>
              <Link className={styles.primary} href="/register">Create your profile</Link>
            </div>
            <Link className={styles.explore} href="/workspace">Explore the platform</Link>
          </section>

          <ul className={styles.signals} aria-label="Platform capabilities">
            {features.map(({ icon: Icon, title }) => (
              <li key={title}><Icon size={25} strokeWidth={1.65} aria-hidden="true" /><span>{title}</span></li>
            ))}
          </ul>

          <section className={styles.overview} id="platform">
            <h2>A professional record <em>that grows with you.</em></h2>
            <div className={styles.overviewItem}>
              <span className={styles.featureIcon}><GraduationCap size={20} aria-hidden="true" /></span>
              <h3>Open to every student</h3>
              <p>Join from any institution in Nigeria and keep your record after you graduate.</p>
            </div>
            <div className={styles.overviewItem}>
              <span className={styles.featureIcon}><LockKeyhole size={18} aria-hidden="true" /></span>
              <h3>Private by default</h3>
              <p>Choose which records to share, set an expiry and revoke access when you need to.</p>
            </div>
          </section>

          <section className={styles.section} id="how">
            <h2>From first project to next opportunity</h2>
            <div className={styles.features}>
              {features.map(({ icon: Icon, title, description }) => (
                <article key={title}>
                  <span className={styles.featureIcon}><Icon size={21} aria-hidden="true" /></span>
                  <h3>{title}</h3>
                  <p>{description}</p>
                </article>
              ))}
            </div>
          </section>

          <section className={styles.section} id="who">
            <h2>Who PROVEN is for</h2>
            <div className={styles.audiences}>
              {audiences.map(({ title, description, href, action }) => (
                <article key={title}>
                  <h3>{title}</h3>
                  <p>{description}</p>
                  <Link href={href}>{action}</Link>
                </article>
              ))}
            </div>
          </section>

          <section className={styles.faq} aria-labelledby="faq-title">
            <h2 id="faq-title">Frequently asked questions</h2>
            <div>
              {questions.map(([question, answer]) => (
                <details key={question}>
                  <summary>{question}<ChevronDown size={17} aria-hidden="true" /></summary>
                  <p>{answer}</p>
                </details>
              ))}
            </div>
          </section>

          <section className={styles.final}>
            <h2>Give your work a place to live.</h2>
            <Link className={styles.headerCta} href="/register">Create your free identity</Link>
          </section>
        </main>
      </div>
      <footer className={styles.footer}>
        <Logo />
        <nav aria-label="Footer">
          <Link href="/privacy">Privacy</Link>
          <Link href="/verify">Check a credential</Link>
        </nav>
        <small>© {new Date().getFullYear()} PROVEN</small>
      </footer>
    </div>
  );
}
