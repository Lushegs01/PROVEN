import Link from 'next/link';
import {
  ArrowRight, BadgeCheck, BriefcaseBusiness, Building2, ChevronDown, FileCheck2, FileText,
  Fingerprint, GraduationCap, Landmark, LockKeyhole, Share2, ShieldCheck, Waypoints,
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
  { icon: GraduationCap, title: 'Students', description: 'Build a professional record from your first project. Registration is open to students across Nigeria.', href: '/register', action: 'Build your identity' },
  { icon: Building2, title: 'Employers', description: 'Discover talent and review the evidence applicants choose to share with you.', href: '/workspace/employer', action: 'Explore recruitment' },
  { icon: Landmark, title: 'Institutions & issuers', description: 'Review claims within your authority and issue credentials people can check.', href: '/workspace/console', action: 'Explore verification' },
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
            <div className={styles.atmosphere} aria-hidden="true" />
            <h1 id="landing-title">
              Your work. Your proof. <em>Your future.</em>
            </h1>
            <p className={styles.heroDescription}>
              Bring your projects, skills and credentials together in a
              professional identity you can share on your terms.
            </p>
            <div className={styles.passport}>
              <div className={styles.passportHeading}>
                <span className={styles.passportIcon}><Fingerprint size={26} aria-hidden="true" /></span>
                <div>
                  <strong>Your professional passport</strong>
                  <p>Free for students across Nigeria</p>
                </div>
              </div>
              <div className={styles.heroCtas}>
                <Link className={styles.primaryBtn} href="/register">Create your profile</Link>
                <Link className={styles.secondaryBtn} href="/workspace">Explore the platform</Link>
              </div>
            </div>
          </section>

          <ul className={styles.signals} aria-label="Platform capabilities">
            {features.map(({ icon: Icon, title }) => (
              <li key={title}><Icon size={25} strokeWidth={1.65} aria-hidden="true" /><span>{title}</span></li>
            ))}
          </ul>

          <section className={styles.overview} id="platform" aria-labelledby="platform-title">
            <div className={styles.overviewCopy}>
              <p className={styles.eyebrow}>The platform</p>
              <h2 id="platform-title">A professional record <em>that grows with you.</em></h2>
              <p className={styles.lede}>
                Every project, piece of evidence and verified achievement lives in one
                place — ready to share when an opportunity comes along.
              </p>
              <div className={styles.overviewPoints}>
                <div className={styles.overviewItem}>
                  <span className={styles.featureIcon}><GraduationCap size={20} aria-hidden="true" /></span>
                  <div>
                    <h3>Open to every student</h3>
                    <p>Join from any institution in Nigeria and keep your record after you graduate.</p>
                  </div>
                </div>
                <div className={styles.overviewItem}>
                  <span className={styles.featureIcon}><LockKeyhole size={18} aria-hidden="true" /></span>
                  <div>
                    <h3>Private by default</h3>
                    <p>Choose which records to share, set an expiry and revoke access when you need to.</p>
                  </div>
                </div>
              </div>
            </div>

            <figure className={styles.recordStage} aria-label="Example journey record">
              <div className={styles.recordGlow} aria-hidden="true" />
              <div className={styles.recordCard}>
                <div className={styles.recordTop}>
                  <span className={styles.recordTag}>Example record</span>
                  <span className={styles.verified}><BadgeCheck size={14} aria-hidden="true" />Verified</span>
                </div>
                <h3>Solar-powered irrigation prototype</h3>
                <p>Designed the sensor circuit and documented field testing across two growing seasons.</p>
                <div className={styles.recordSkills}>
                  {['Circuit design', 'Field testing', 'Technical writing'].map((skill) => <span key={skill}>{skill}</span>)}
                </div>
                <ul className={styles.recordEvidence}>
                  <li><FileText size={15} aria-hidden="true" /><span>Test report.pdf</span><small>Evidence</small></li>
                  <li><ShieldCheck size={15} aria-hidden="true" /><span>Reviewed by project supervisor</span><small>Verification</small></li>
                </ul>
              </div>
              <div className={styles.shareChip} aria-hidden="true">
                <Share2 size={14} />
                <span>Shared with 1 employer · expires in 14 days</span>
              </div>
            </figure>
          </section>

          <section className={styles.section} id="how" aria-labelledby="how-title">
            <div className={styles.sectionHead}>
              <p className={styles.eyebrow}>How it works</p>
              <h2 id="how-title">From first project to next opportunity</h2>
              <p className={styles.lede}>Five building blocks that turn the work you do into proof others can trust.</p>
            </div>
            <ol className={styles.steps}>
              {features.map(({ icon: Icon, title, description }, index) => (
                <li key={title} className={styles.step}>
                  <div className={styles.stepMarker}>
                    <span className={styles.stepIcon}><Icon size={20} aria-hidden="true" /></span>
                    <span className={styles.stepNumber}>{String(index + 1).padStart(2, '0')}</span>
                  </div>
                  <h3>{title}</h3>
                  <p>{description}</p>
                </li>
              ))}
            </ol>
          </section>

          <section className={styles.section} id="who" aria-labelledby="who-title">
            <div className={styles.sectionHead}>
              <p className={styles.eyebrow}>Who it’s for</p>
              <h2 id="who-title">Who PROVEN is for</h2>
            </div>
            <div className={styles.audiences}>
              {audiences.map(({ icon: Icon, title, description, href, action }, index) => (
                <article key={title} className={index === 0 ? styles.audienceFeatured : undefined}>
                  <span className={styles.audienceIcon}><Icon size={22} aria-hidden="true" /></span>
                  <h3>{title}</h3>
                  <p>{description}</p>
                  <Link href={href} className={styles.audienceLink}>
                    {action}<ArrowRight size={16} aria-hidden="true" />
                  </Link>
                </article>
              ))}
            </div>
          </section>

          <section className={styles.faq} aria-labelledby="faq-title">
            <div className={styles.faqIntro}>
              <p className={styles.eyebrow}>FAQ</p>
              <h2 id="faq-title">Frequently asked questions</h2>
              <p className={styles.lede}>
                Still curious? You can also <Link href="/verify">check a credential</Link> or
                read how we handle your data in our <Link href="/privacy">privacy notice</Link>.
              </p>
            </div>
            <div className={styles.faqList}>
              {questions.map(([question, answer]) => (
                <details key={question}>
                  <summary>{question}<span className={styles.faqToggle}><ChevronDown size={17} aria-hidden="true" /></span></summary>
                  <p>{answer}</p>
                </details>
              ))}
            </div>
          </section>

          <section className={styles.final} aria-labelledby="final-title">
            <div className={styles.finalInner}>
              <div className={styles.finalGlow} aria-hidden="true" />
              <p className={styles.eyebrowLight}>Free for students</p>
              <h2 id="final-title">Give your work a place to live.</h2>
              <p>Start your professional record today and take it with you wherever you go next.</p>
              <div className={styles.finalCtas}>
                <Link className={styles.headerCta} href="/register">Create your free identity<ArrowRight size={16} aria-hidden="true" /></Link>
                <Link className={styles.ghostCta} href="/login">I already have an account</Link>
              </div>
            </div>
          </section>
        </main>
      </div>
      <footer className={styles.footer}>
        <div className={styles.footerBrand}>
          <Logo />
          <p>A portable professional identity for students across Nigeria.</p>
        </div>
        <nav aria-label="Footer">
          <Link href="/privacy">Privacy</Link>
          <Link href="/verify">Check a credential</Link>
          <Link href="/login">Sign in</Link>
        </nav>
        <small>© {new Date().getFullYear()} PROVEN</small>
      </footer>
    </div>
  );
}
