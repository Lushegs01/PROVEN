'use client';

import Link from 'next/link';
import { useRef } from 'react';
import { ArrowRight, Building2, ChevronLeft, ChevronRight, GraduationCap, Landmark, Play } from 'lucide-react';
import styles from '../landing.module.css';

const audiences = [
  { icon: GraduationCap, title: 'Students', sub: 'Any Nigerian institution', initials: 'NA', tone: 'toneSky', description: 'Build a professional record from your first project. Registration is open to students across Nigeria.', href: '/register', action: 'Build your identity' },
  { icon: Building2, title: 'Employers', sub: 'Verified organisations', initials: 'IO', tone: 'toneLavender', description: 'Discover talent and review the evidence applicants choose to share with you.', href: '/workspace/employer', action: 'Explore recruitment' },
  { icon: Landmark, title: 'Institutions & issuers', sub: 'Within your authority', initials: 'CU', tone: 'toneMint', description: 'Review claims within your authority and issue credentials people can check.', href: '/workspace/console', action: 'Explore verification' },
] as const;

export function AudienceCarousel() {
  const track = useRef<HTMLUListElement>(null);

  const scrollByCard = (direction: 1 | -1) => {
    const el = track.current;
    if (!el) return;
    const card = el.querySelector('li');
    const step = card ? card.getBoundingClientRect().width + 24 : el.clientWidth * 0.8;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollBy({ left: step * direction, behavior: reduce ? 'auto' : 'smooth' });
  };

  return (
    <div className={styles.carousel}>
      <ul
        ref={track}
        className={styles.carouselTrack}
        tabIndex={0}
        aria-label="Audiences, scroll horizontally"
        onKeyDown={(event) => {
          if (event.key === 'ArrowRight') { event.preventDefault(); scrollByCard(1); }
          if (event.key === 'ArrowLeft') { event.preventDefault(); scrollByCard(-1); }
        }}
      >
        {audiences.map(({ icon: Icon, title, sub, initials, tone, description, href, action }) => (
          <li key={title} className={styles.audienceCard}>
            <div className={styles.audienceCopy}>
              <span className={styles.audienceIcon}><Icon size={18} aria-hidden="true" /></span>
              <h3>{title}</h3>
              <small>{sub}</small>
              <p>{description}</p>
              <Link href={href} className={styles.textLink}>{action}<ArrowRight size={15} aria-hidden="true" /></Link>
            </div>
            {/* TODO real photo */}
            <div className={`${styles.audiencePortrait} ${styles[tone]}`}>
              <span className={styles.portraitInitials} aria-hidden="true">{initials}</span>
              <Link href={href} className={styles.playButton} aria-label={`${action}: ${title}`} tabIndex={-1}>
                <Play size={18} fill="currentColor" aria-hidden="true" />
              </Link>
            </div>
          </li>
        ))}
      </ul>
      <div className={styles.carouselControls}>
        <button type="button" className={styles.roundButton} onClick={() => scrollByCard(-1)} aria-label="Previous audience"><ChevronLeft size={20} aria-hidden="true" /></button>
        <span className={styles.illustrativeDark}>Illustrative example</span>
        <button type="button" className={styles.roundButton} onClick={() => scrollByCard(1)} aria-label="Next audience"><ChevronRight size={20} aria-hidden="true" /></button>
      </div>
    </div>
  );
}
