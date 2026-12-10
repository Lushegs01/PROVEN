import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight, ArrowUpRight, BadgeCheck, Briefcase, ChevronDown, FileCheck2, FolderKanban, HeartHandshake,
  KeyRound, Lock, Route, Share2, ShieldCheck, Smartphone, Sparkles, UserRound,
} from 'lucide-react';
import { Logo } from '@/components/ui';
import { LandingNav } from './_landing/nav';
import { Reveal } from './_landing/reveal';
import { HeroDashboard } from './_landing/hero-dashboard';
import { ShareDemo } from './_landing/share-demo';
import {
  CredentialMock, EvidenceMock, GrowthMock, IdentityMock, JourneyMock, ProfileMock, RecruitmentMock,
  StatusBoardMock, VerificationMock,
} from './_landing/product-mocks';
import styles from './landing.module.css';


export const metadata: Metadata = {
  title: { absolute: 'PROVEN — Your work deserves to be verified' },
  description:
    'Build a trusted professional identity from your projects, experience, skills and independently verified achievements. Free for students in Nigeria.',
  openGraph: {
    title: 'PROVEN — Your work deserves to be verified',
    description: 'A portable professional identity built on evidence, independent verification and signed credentials.',
    type: 'website',
  },
};

const principles = [
  { icon: ShieldCheck, label: 'Verifiable achievements' },
  { icon: Lock, label: 'Secure evidence' },
  { icon: Smartphone, label: 'Portable identity' },
  { icon: Share2, label: 'Private sharing' },
  { icon: KeyRound, label: 'Signed credentials' },
];

const reasons = [
  { icon: Route, title: 'Document your journey', text: 'Projects, internships, work and contributions in one record.', href: '#journey' },
  { icon: FileCheck2, title: 'Attach real evidence', text: 'Upload files that are integrity-checked and stored privately.', href: '#features' },
  { icon: ShieldCheck, title: 'Get independently verified', text: 'Authorised reviewers check claims within their authority.', href: '#verification' },
  { icon: Share2, title: 'Share on your terms', text: 'Private links with expiry dates you can revoke at any time.', href: '#sharing' },
];

const journeyTopics = [
  { icon: FolderKanban, title: 'Academic and personal projects', text: 'Capture coursework, final-year projects and things you built on your own, with what you did and what you learned.' },
  { icon: Briefcase, title: 'Internships and work experience', text: 'Record placements, part-time roles and SIWES with your responsibilities, dates and the organisation involved.' },
  { icon: HeartHandshake, title: 'Contributions and achievements', text: 'Add volunteering, competitions, open-source work and awards, each linked to the evidence behind it.' },
];

const tiers = [
  { kind: 'self', title: 'Self-reported', text: 'Your own claim, clearly labelled as such until it is reviewed.' },
  { kind: 'verified', title: 'Independently verified', text: 'Reviewed by an authorised verifier, with the method and decision recorded.' },
  { kind: 'signed', title: 'Signed credential', text: 'Cryptographically signed by its issuer and checkable by anyone, any time.' },
] as const;

const questions = [
  ['Can I join if my institution isn’t a partner?', 'Yes. Students across Nigeria can register. Your affiliation is labelled provisional until an authorised process verifies it.'],
  ['Is every record on my profile verified?', 'No. Records are self-reported until an authorised verifier reviews them. PROVEN always shows which records are self-reported, verified or backed by a signed credential.'],
  ['Is a profile the same as a verified credential?', 'Your profile brings together your claims and evidence. A signed credential has its own issuer, proof and status.'],
  ['What happens when I graduate?', 'Your identity stays with you. Education affiliations remain part of your professional record.'],
  ['Who makes hiring decisions?', 'Employers make recruitment decisions. You choose which records to share with your application. PROVEN does not guarantee employment.'],
  ['Is it free for students?', 'Core identity, basic journey records and basic sharing are free.'],
];

export default function Home() {
  return (
    <div className={styles.landing}>
      <Reveal />
      <LandingNav />

      <main id="main">
        {/* ---------- Hero ---------- */}
        <section className={styles.hero} aria-labelledby="landing-title">
          <div className={styles.heroBackdrop} aria-hidden="true">
            <span className={`${styles.blob} ${styles.blobA}`} />
            <span className={`${styles.blob} ${styles.blobB}`} />
            <span className={`${styles.blob} ${styles.blobC}`} />
            <span className={styles.heroGrid} />
          </div>
          <p className={styles.badge}><b>Free</b>Open to students at any Nigerian institution</p>
          <h1 id="landing-title" className={styles.heroTitle}>
            {['Your', 'work', 'deserves', 'to', 'be'].map((word, i) => (
              <span key={word} className={styles.word} style={{ '--w': i } as React.CSSProperties}>{word} </span>
            ))}
            <em className={styles.word} style={{ '--w': 5 } as React.CSSProperties}>verified.</em>
          </h1>
          <p className={styles.heroLede}>
            Build a trusted professional identity from your projects, experience, skills and independently verified achievements.
          </p>
          <div className={styles.heroCtas}>
            <Link className={styles.btnPrimary} href="/register">Create your free identity</Link>
            <Link className={styles.btnWhite} href="/workspace">Explore PROVEN</Link>
          </div>
          <div className={styles.heroProduct}>
            <div className={styles.heroGlow} aria-hidden="true" />
            <div className={styles.heroTilt}><HeroDashboard /></div>
          </div>
          <div className={styles.heroFade} aria-hidden="true" />
        </section>

        {/* ---------- Trust strip ---------- */}
        <section className={`${styles.container} ${styles.trust}`} aria-labelledby="trust-title" data-reveal>
          <h2 id="trust-title">A stronger foundation for your professional future</h2>
          <div className={styles.marquee}>
            {[0, 1].map((copy) => (
              <ul key={copy} className={styles.trustRow} aria-hidden={copy === 1 || undefined}>
                {principles.map(({ icon: Icon, label }) => (
                  <li key={label}><Icon size={22} strokeWidth={1.8} aria-hidden="true" />{label}</li>
                ))}
              </ul>
            ))}
          </div>
        </section>

        {/* ---------- Why PROVEN ---------- */}
        <section className={`${styles.container} ${styles.section}`} aria-labelledby="why-title" data-reveal>
          <p className={styles.pill}>Why PROVEN</p>
          <div className={styles.whyHead}>
            <h2 id="why-title" className={styles.h2xl}>Everything you need to prove your <em>professional value</em></h2>
            <p className={styles.lede}>
              From documenting your achievements to independently verifying your credentials, PROVEN gives your professional journey a trusted foundation.
            </p>
          </div>
          <ul className={styles.whyGrid}>
            {reasons.map(({ icon: Icon, title, text, href }, index) => (
              <li key={title}>
                <a href={href} data-glow className={`${styles.whyCard} ${index === 2 ? styles.whyCardOn : ''}`}>
                  <span className={styles.whyIcon}><Icon size={17} aria-hidden="true" /></span>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </a>
              </li>
            ))}
          </ul>
        </section>

        {/* ---------- Features ---------- */}
        <section id="features" className={`${styles.container} ${styles.section} ${styles.sectionTight}`} aria-labelledby="features-title" data-reveal>
          <header className={styles.centerHead}>
            <p className={styles.pill}>Product features</p>
            <h2 id="features-title" className={styles.h2}>From documented claims to <em>signed credentials</em></h2>
            <p className={styles.lede}>Every part of PROVEN is designed to make your work easier to evidence, easier to trust and easier to share.</p>
          </header>
          <div className={styles.featureGrid3}>
            <article className={styles.featureCard}>
              <div className={styles.featureVisual} data-glow><ProfileMock /></div>
              <h3>Professional identity</h3>
              <p>A profile with your headline, institution, biography and skills that grows with every record you add.</p>
            </article>
            <article className={styles.featureCard}>
              <div className={styles.featureVisual} data-glow><EvidenceMock /></div>
              <h3>Evidence and verification</h3>
              <p>Upload integrity-checked evidence and follow each review from submission to decision.</p>
            </article>
            <article className={styles.featureCard}>
              <div className={styles.featureVisual} data-glow><CredentialMock /></div>
              <h3>Professional credentials</h3>
              <p>Signed credentials with a named issuer and a status anyone can check publicly.</p>
            </article>
          </div>
          <div className={styles.featureGrid2}>
            <article className={styles.featureCard}>
              <div className={`${styles.featureVisual} ${styles.featureVisualWide}`} data-glow><StatusBoardMock /></div>
              <h3>Know where every claim stands</h3>
              <p>Self-reported, pending review or verified. Every record carries an honest status.</p>
            </article>
            <article className={styles.featureCard}>
              <div className={`${styles.featureVisual} ${styles.featureVisualWide}`} data-glow><GrowthMock /></div>
              <h3>Watch your record grow</h3>
              <p>See your documented work build up term by term, from first project to final year.</p>
            </article>
          </div>
          <p className={styles.note}>Product previews use illustrative sample data.</p>
        </section>

        {/* ---------- Journey ---------- */}
        <section id="journey" className={`${styles.container} ${styles.section}`} aria-labelledby="journey-title" data-reveal>
          <div className={styles.split}>
            <div className={styles.splitCopy}>
              <h2 id="journey-title" className={styles.h2}>Manage your professional <em>journey</em></h2>
              <p className={styles.lede}>Document everything you’ve worked on and link the evidence behind it, so your record tells the full story.</p>
              <div className={styles.accordion}>
                {journeyTopics.map(({ icon: Icon, title, text }, index) => (
                  <details key={title} name="journey-topics" open={index === 0}>
                    <summary><Icon size={16} aria-hidden="true" />{title}<ChevronDown size={16} className={styles.chev} aria-hidden="true" /></summary>
                    <p>{text}</p>
                  </details>
                ))}
              </div>
            </div>
            <div className={`${styles.panel} ${styles.splitVisual}`}><JourneyMock /></div>
          </div>
        </section>

        {/* ---------- Identity ---------- */}
        <section className={`${styles.container} ${styles.section} ${styles.sectionTight}`} aria-labelledby="identity-title" data-reveal>
          <div className={`${styles.split} ${styles.splitReverse}`}>
            <div className={`${styles.panel} ${styles.splitVisual}`}><IdentityMock /></div>
            <div className={styles.splitCopy}>
              <h2 id="identity-title" className={styles.h2}>Take control of your professional <em>identity</em></h2>
              <p className={styles.lede}>One profile that brings together who you are, what you can do and what you’ve achieved, with you deciding what others see.</p>
              <ul className={styles.bullets}>
                <li>Manage your headline, institution and biography</li>
                <li>Showcase skills linked to real evidence</li>
                <li>Keep a history of every credential you receive</li>
                <li>Choose what is public. Everything is private by default</li>
              </ul>
              <Link href="/workspace/profile" className={styles.textLink}>See the profile workspace<ArrowRight size={15} aria-hidden="true" /></Link>
            </div>
          </div>
        </section>

        {/* ---------- Verification ---------- */}
        <section id="verification" className={`${styles.container} ${styles.section}`} aria-labelledby="verification-title" data-reveal>
          <div className={styles.split}>
            <div className={styles.splitCopy}>
              <h2 id="verification-title" className={styles.h2}>Make your achievements <em>independently verifiable</em></h2>
              <p className={styles.lede}>Verification is never automatic. An authorised verifier reviews your evidence, records their decision, and the issuer can sign a credential anyone can check.</p>
              <ul className={styles.tiers}>
                {tiers.map(({ kind, title, text }) => (
                  <li key={kind} className={styles[`tier_${kind}`]}>
                    <span className={styles.tierIcon}>{kind === 'self' ? <UserRound size={15} aria-hidden="true" /> : kind === 'verified' ? <ShieldCheck size={15} aria-hidden="true" /> : <BadgeCheck size={15} aria-hidden="true" />}</span>
                    <span><b>{title}</b>{text}</span>
                  </li>
                ))}
              </ul>
              <Link href="/verify" className={styles.textLink}>Check a credential<ArrowRight size={15} aria-hidden="true" /></Link>
            </div>
            <div className={`${styles.panel} ${styles.splitVisual}`}><VerificationMock /></div>
          </div>
        </section>

        {/* ---------- Sharing ---------- */}
        <section id="sharing" className={`${styles.container} ${styles.section} ${styles.sectionTight}`} aria-labelledby="sharing-title" data-reveal>
          <ShareDemo />
        </section>

        {/* ---------- Opportunities ---------- */}
        <section id="opportunities" className={`${styles.container} ${styles.section}`} aria-labelledby="opportunities-title" data-reveal>
          <header className={styles.centerHead}>
            <p className={styles.pill}>Recruitment</p>
            <h2 id="opportunities-title" className={styles.h2}>Connect verified talent with <em>real opportunities</em></h2>
            <p className={styles.lede}>Verified employers post roles. You apply with the records you choose to share, and they review evidence instead of guesswork.</p>
          </header>
          <div className={`${styles.panel} ${styles.panelWide}`}><RecruitmentMock /></div>
          <div className={styles.recruitFoot}>
            <p className={styles.note}>Employers make their own hiring decisions. PROVEN helps you present your work; it does not guarantee employment.</p>
            <div className={styles.recruitLinks}>
              <Link href="/workspace/opportunities" className={styles.textLink}>Browse opportunities<ArrowRight size={15} aria-hidden="true" /></Link>
              <Link href="/workspace/employer" className={styles.textLink}>For employers<ArrowUpRight size={15} aria-hidden="true" /></Link>
            </div>
          </div>
        </section>

        {/* ---------- FAQ ---------- */}
        <section id="faq" className={`${styles.container} ${styles.section} ${styles.sectionTight}`} aria-labelledby="faq-title" data-reveal>
          <div className={styles.faq}>
            <div>
              <p className={styles.pill}>FAQ</p>
              <h2 id="faq-title" className={styles.h2}>Frequently asked <em>questions</em></h2>
              <p className={styles.lede}>
                Still curious? <Link href="/verify">Check a credential</Link> or read how we handle your data in our{' '}
                <Link href="/privacy">privacy notice</Link>.
              </p>
            </div>
            <div className={styles.accordion}>
              {questions.map(([question, answer]) => (
                <details key={question}>
                  <summary>{question}<ChevronDown size={16} className={styles.chev} aria-hidden="true" /></summary>
                  <p>{answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- Final CTA ---------- */}
        <section className={styles.ctaWrap} aria-labelledby="cta-title" data-reveal>
          <div className={styles.cta}>
            <div className={styles.ctaBackdrop} aria-hidden="true"><span className={`${styles.blob} ${styles.blobA}`} /><span className={`${styles.blob} ${styles.blobB}`} /></div>
            <p className={styles.badge}><b><Sparkles size={12} aria-hidden="true" /></b>Free for students</p>
            <h2 id="cta-title" className={styles.ctaTitle}>Your achievements deserve a <em>permanent place.</em></h2>
            <p className={styles.heroLede}>Start building a professional identity that grows with you.</p>
            <div className={styles.heroCtas}>
              <Link className={styles.btnPrimary} href="/register">Create your free identity</Link>
              <Link className={styles.btnWhite} href="/login">Sign in</Link>
            </div>
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <div className={`${styles.container} ${styles.footerGrid}`}>
          <div className={styles.footerBrand}>
            <Logo />
            <p>A portable professional identity for students across Nigeria, built on evidence, independent verification and signed credentials.</p>
          </div>
          <nav aria-label="Platform">
            <h2>Platform</h2>
            <a href="#features">Features</a>
            <a href="#journey">Professional journey</a>
            <a href="#verification">Verification</a>
            <a href="#sharing">Sharing</a>
            <a href="#opportunities">Opportunities</a>
          </nav>
          <nav aria-label="Product">
            <h2>Product</h2>
            <Link href="/workspace">Explore the workspace</Link>
            <Link href="/verify">Check a credential</Link>
            <Link href="/privacy">Privacy notice</Link>
            <a href="#faq">FAQ</a>
          </nav>
          <nav aria-label="Account">
            <h2>Account</h2>
            <Link href="/register">Create your free identity</Link>
            <Link href="/login">Sign in</Link>
            <Link href="/recover">Recover access</Link>
          </nav>
        </div>
        <div className={`${styles.container} ${styles.footerBottom}`}>
          <small>© {new Date().getFullYear()} PROVEN. All rights reserved.</small>
          <small>Product previews on this page use illustrative sample data.</small>
        </div>
      </footer>
    </div>
  );
}
