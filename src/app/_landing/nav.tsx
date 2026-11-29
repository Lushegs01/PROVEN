'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ChevronDown, Menu, X } from 'lucide-react';
import { Logo } from '@/components/ui';
import styles from '../landing.module.css';

const links = [
  { href: '#platform', label: 'The platform', caret: true },
  { href: '#how', label: 'How it works' },
  { href: '#who', label: 'Who it’s for' },
];

export function LandingNav() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <header className={`${styles.nav} ${scrolled ? styles.navScrolled : ''}`}>
      <Logo />
      <nav className={styles.navLinks} aria-label="Main navigation">
        {links.map(({ href, label, caret }) => (
          <a key={href} href={href}>{label}{caret && <ChevronDown size={14} aria-hidden="true" />}</a>
        ))}
      </nav>
      <div className={styles.navActions}>
        <Link href="/login" className={styles.navSignIn}>Sign in</Link>
        <Link href="/register" className={styles.pillDarkSmall}>Get started</Link>
        <button
          type="button"
          className={styles.menuButton}
          aria-expanded={open}
          aria-controls="landing-mobile-menu"
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
        </button>
      </div>
      <nav id="landing-mobile-menu" className={styles.mobileMenu} hidden={!open} aria-label="Mobile navigation">
        {links.map(({ href, label }) => <a key={href} href={href} onClick={() => setOpen(false)}>{label}</a>)}
        <Link href="/login" onClick={() => setOpen(false)}>Sign in</Link>
      </nav>
    </header>
  );
}
