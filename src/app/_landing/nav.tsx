'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowRight, Menu, X } from 'lucide-react';
import { Logo } from '@/components/ui';
import styles from '../landing.module.css';

const links = [
  { href: '#features', label: 'Features' },
  { href: '#verification', label: 'Verification' },
  { href: '#sharing', label: 'Sharing' },
  { href: '#opportunities', label: 'Opportunities' },
  { href: '#faq', label: 'FAQ' },
];

export function LandingNav() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    const onResize = () => { if (window.innerWidth > 900) setOpen(false); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
    };
  }, [open]);

  const close = () => setOpen(false);

  return (
    <div className={styles.navWrap}>
      <header className={`${styles.nav} ${scrolled || open ? styles.navScrolled : ''}`}>
        <Logo />
        <nav className={styles.navLinks} aria-label="Main navigation">
          {links.map(({ href, label }) => <a key={href} href={href}>{label}</a>)}
        </nav>
        <div className={styles.navActions}>
          <Link href="/login" className={styles.navSignIn}>Sign in</Link>
          <Link href="/register" className={styles.btnDark}>Get started</Link>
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
          {links.map(({ href, label }) => (
            <a key={href} href={href} onClick={close}>{label}<ArrowRight size={16} aria-hidden="true" /></a>
          ))}
          <div className={styles.mobileActions}>
            <Link href="/login" className={styles.btnWhite} onClick={close}>Sign in</Link>
            <Link href="/register" className={styles.btnPrimary} onClick={close}>Create your free identity</Link>
          </div>
        </nav>
      </header>
    </div>
  );
}
