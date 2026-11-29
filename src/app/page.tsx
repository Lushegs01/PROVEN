import Link from 'next/link';
import { Plus_Jakarta_Sans } from 'next/font/google';
import {
  ArrowRight, BadgeCheck, Check, CheckCircle2, ChevronDown, FileCheck2, FileText,
  Fingerprint, LockKeyhole, Share2, ShieldCheck, UserRound,
} from 'lucide-react';
import { Logo } from '@/components/ui';
import { LandingNav } from './_landing/nav';
import { Reveal } from './_landing/reveal';
import { AudienceCarousel } from './_landing/audience-carousel';
import { ShareStepper } from './_landing/share-stepper';
import styles from './landing.module.css';

const jakarta = Plus_Jakarta_Sans({ subsets: ['latin'], display: 'swap' });

const heroPeople = [
  { initials: 'AO', tone: 'toneMint', chip: 'Verified project', icon: BadgeCheck, caption: 'Solar irrigation prototype' },
  { initials: 'TB', tone: 'toneBlush', chip: 'Signed credential', icon: ShieldCheck, caption: 'Data analysis certificate' },
  { initials: 'KE', tone: 'toneSky', chip: 'Shared · 14 days', icon: Share2, caption: 'Sent to one employer' },
] as const;

const journeyChecks = ['Unlimited journey records', 'Private file storage', 'Integrity-checked uploads', 'Revision history'];
const verifyChecks = ['Independent verifiers', 'Signed ES256 credentials', 'Public credential checker', 'Suspension & revocation status'];

const questions = [
  ['Can I join if my institution isn’t a partner?', 'Yes. Students across Nigeria can register. Your affiliation is labelled provisional until an authorised process verifies it.'],
  ['Is a profile the same as a verified credential?', 'Your profile brings together your claims and evidence. A signed credential has its own issuer, proof and status.'],
  ['What happens when I graduate?', 'Your identity stays with you. Education affiliations remain part of your professional record.'],
  ['Who makes hiring decisions?', 'Employers make recruitment decisions. You choose which records to share with your application.'],
  ['Is it free for students?', 'Core identity, basic journey records and basic sharing are free.'],
];

function CheckList({ items }: { items: string[] }) {
  return (
    <ul className={styles.checkList}>
      {items.map((item) => <li key={item}><CheckCircle2 size={17} aria-hidden="true" />{item}</li>)}
    </ul>
  );
}

export default function Home() {
  return (
    <div className={`${styles.landing} ${jakarta.className}`}>
      <div className={styles.sky} aria-hidden="true" />
      <Reveal />

      <div className={styles.heroFrame}>
        <div className={styles.heroSky} aria-hidden="true"><span className={styles.sun} /></div>
        <LandingNav />

        <main id="main">
          <section className={styles.hero} aria-labelledby="landing-title">
            <div className={styles.heroCopy}>
              <p className={styles.proofPill}>
                <span className={styles.proofMark}><Check size={13} strokeWidth={3} aria-hidden="true" />Free</span>
                <span className={styles.avatarStack} aria-hidden="true">
                  {['NA', 'IO', 'CU', 'FB'].map((i) => <span key={i}>{i}</span>)}
                </span>
                <span>Open to students at any Nigerian institution</span>
              </p>
              <h1 id="landing-title">
                Your work. Your proof. <em>Your future.</em>
              </h1>
              <p className={styles.heroLede}>
                A professional identity for Nigerian students: projects, evidence and
                verified credentials you share on your terms.
              </p>
              <div className={styles.heroCtas}>
                <Link className={styles.pillDark} href="/register">Create your profile<ArrowRight size={16} aria-hidden="true" /></Link>
                <Link className={styles.pillGlass} href="/workspace">Explore the platform</Link>
              </div>
            </div>

            <figure className={styles.heroPeople} aria-label="Illustrative examples of PROVEN records">
              {heroPeople.map(({ initials, tone, chip, icon: Icon, caption }) => (
                <div key={initials} className={styles.personSlot}>
                  {/* TODO real photo: replace the initials portrait with next/image once licensed photography exists. */}
                  <div className={`${styles.portrait} ${styles[tone]}`}>
                    <span className={styles.portraitInitials} aria-hidden="true">{initials}</span>
                    <span className={styles.personChip}><Icon size={14} aria-hidden="true" />{chip}</span>
                  </div>
                  <p>{caption}</p>
                </div>
              ))}
              <figcaption className={styles.illustrative}>Illustrative example</figcaption>
            </figure>
          </section>
        </main>
      </div>

      <div className={styles.sheets}>
        <section className={styles.sheet} id="platform" aria-labelledby="platform-title" data-reveal>
          <header className={styles.sheetHead}>
            <h2 id="platform-title">Proof on your terms</h2>
            <p>PROVEN brings everything you’ve built into one record that grows with you, from your first project to your next role.</p>
          </header>
          <div className={styles.productGrid}>
            <article className={styles.productCard}>
              <span className={styles.coin}><Fingerprint size={20} aria-hidden="true" /></span>
              <h3>Journey &amp; evidence</h3>
              <p className={styles.productLede}>Document projects and attach the evidence behind them.</p>
              <CheckList items={journeyChecks} />
              <div className={styles.mockPanel} role="img" aria-label="Example journey record with an integrity-checked test report and a three-step timeline">
                <div className={styles.tabs} aria-hidden="true"><span className={styles.tabActive}>Projects</span><span>Evidence</span></div>
                <div className={styles.mockRecord} aria-hidden="true">
                  <strong>Solar-powered irrigation prototype</strong>
                  <span className={styles.fileRow}><FileText size={15} />Test report.pdf<small>SHA-256 checked</small></span>
                </div>
                <ol className={styles.miniTimeline} aria-hidden="true">
                  <li><b>Mar</b>Sensor circuit designed</li>
                  <li><b>Jun</b>First field test logged</li>
                  <li><b>Oct</b>Evidence submitted for review</li>
                </ol>
              </div>
            </article>

            <article className={`${styles.productCard} ${styles.bloom}`}>
              <span className={styles.coin}><ShieldCheck size={20} aria-hidden="true" /></span>
              <h3>Verification &amp; credentials</h3>
              <p className={styles.productLede}>Independent review. Signed credentials anyone can check.</p>
              <CheckList items={verifyChecks} />
              <div className={`${styles.mockPanel} ${styles.phoneStage}`} role="img" aria-label="Example signed credential with status valid, verified by a project supervisor">
                <div className={styles.phone} aria-hidden="true">
                  <span className={styles.notch} />
                  <div className={styles.credential}>
                    <small>Professional Achievement Credential</small>
                    <div className={styles.issuerRow}><span className={styles.mono}>UNI</span><span>Issued by<br /><b>Faculty of Engineering</b></span></div>
                    <span className={styles.statusValid}><CheckCircle2 size={14} />Status: Valid</span>
                  </div>
                </div>
                <div className={styles.floatCard} aria-hidden="true">
                  <BadgeCheck size={18} />
                  <span>Verified by<br /><b>Project supervisor</b></span>
                </div>
                <span className={styles.checkPill} aria-hidden="true">Check credential →</span>
              </div>
            </article>
          </div>
        </section>

        <section className={styles.sheet} id="how" aria-labelledby="how-title" data-reveal>
          <header className={styles.sheetHead}>
            <h2 id="how-title">Verification is independent and secure</h2>
            <p>Every claim is backed by evidence, reviewed by someone with real authority and recorded so it can’t quietly change.</p>
          </header>
          <ol className={styles.trustGrid}>
            <li className={styles.trustCard}>
              <h3>1. Add your work.</h3>
              <p>Upload evidence. We check file integrity and scan it before anyone sees it.</p>
              <div className={styles.connect} aria-hidden="true">
                <span className={styles.tile}><FileText size={22} /><small>Your file</small></span>
                <span className={styles.dash}><LockKeyhole size={14} /><small>Integrity check passed</small></span>
                <span className={styles.tile}><span className={styles.tileLogo}><Check size={18} strokeWidth={3} /></span><small>PROVEN</small></span>
              </div>
            </li>
            <li className={`${styles.trustCard} ${styles.bloom}`}>
              <h3>2. An independent reviewer checks it.</h3>
              <p>Verifiers can only review within their organisation’s authority, and every decision is recorded.</p>
              <div className={styles.reviewCard} aria-hidden="true">
                <span className={styles.reviewTop}><UserRound size={16} />Assigned reviewer</span>
                <dl>
                  <div><dt>Method</dt><dd>Document review</dd></div>
                  <div><dt>Rationale</dt><dd>Test data matches supervisor logs</dd></div>
                </dl>
                <span className={styles.statusValid}><CheckCircle2 size={14} />Approved</span>
              </div>
            </li>
            <li className={styles.trustCard}>
              <h3>3. You get a credential anyone can check.</h3>
              <p>Your credential is signed, and its status can be checked publicly at any time.</p>
              <div className={styles.orbit} aria-hidden="true">
                <span className={styles.orbitTop}><ShieldCheck size={18} /></span>
                <span className={styles.orbitUser}><UserRound size={26} /></span>
                {['UNI', 'ORG', 'CO', 'ISS'].map((m, i) => <span key={m} className={`${styles.mono} ${styles[`o${i}`]}`}>{m}</span>)}
              </div>
            </li>
          </ol>
        </section>

        <section className={styles.sheet} id="who" aria-labelledby="who-title" data-reveal>
          <header className={styles.sheetHead}>
            <h2 id="who-title">Who PROVEN is for</h2>
            <p>One shared record, three kinds of people who rely on it.</p>
          </header>
          <AudienceCarousel />
        </section>

        <section className={`${styles.sheet} ${styles.ctaSheet}`} aria-labelledby="cta-title" data-reveal>
          <div className={styles.ctaBanner}>
            <div>
              <h2 id="cta-title">What if your final-year project could open your next door?</h2>
              <p>Create your record today. Verification and sharing are built in.</p>
              <Link className={styles.pillDark} href="/register">Create your free identity<ArrowRight size={16} aria-hidden="true" /></Link>
            </div>
            <div className={styles.ctaVisual} aria-hidden="true">
              <div className={`${styles.ctaPortrait} ${styles.toneMint}`}><span className={styles.portraitInitials}>AO</span></div>
              <div className={styles.toast}>
                <span className={styles.toastTop}><span className={styles.tileLogo}><Check size={12} strokeWidth={3} /></span>PROVEN<small>now</small></span>
                <span><FileCheck2 size={14} />Verification complete: Solar irrigation prototype</span>
              </div>
            </div>
          </div>
        </section>

        <section className={styles.sheet} aria-labelledby="share-title" data-reveal>
          <h2 id="share-title" className={styles.leftTitle}>Sharing is private and simple</h2>
          <ShareStepper />
        </section>

        <section className={styles.sheet} aria-labelledby="faq-title" data-reveal>
          <div className={styles.faq}>
            <div>
              <h2 id="faq-title">Frequently asked questions</h2>
              <p className={styles.muted}>
                Still curious? You can also <Link href="/verify">check a credential</Link> or read how we
                handle your data in our <Link href="/privacy">privacy notice</Link>.
              </p>
            </div>
            <div className={styles.faqList}>
              {questions.map(([question, answer]) => (
                <details key={question}>
                  <summary>{question}<ChevronDown size={18} aria-hidden="true" /></summary>
                  <p>{answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className={`${styles.sheet} ${styles.finalSheet}`} aria-labelledby="final-title" data-reveal>
          <p className={styles.finalEyebrow}>Free for students</p>
          <h2 id="final-title">Give your work a place to live.</h2>
          <p>Start your professional record today and take it with you wherever you go next.</p>
          <div className={styles.finalCtas}>
            <Link className={styles.pillLime} href="/register">Create your free identity<ArrowRight size={16} aria-hidden="true" /></Link>
            <Link className={styles.pillOutline} href="/login">I already have an account</Link>
          </div>
        </section>
      </div>

      <footer className={styles.footer}>
        <div className={styles.footerBrand}>
          <Logo />
          <p>A portable professional identity for students across Nigeria.</p>
        </div>
        <nav aria-label="Footer">
          <Link href="/verify">Check a credential</Link>
          <Link href="/privacy">Privacy notice</Link>
          <Link href="/login">Sign in</Link>
        </nav>
        <small>© {new Date().getFullYear()} PROVEN</small>
      </footer>
    </div>
  );
}
