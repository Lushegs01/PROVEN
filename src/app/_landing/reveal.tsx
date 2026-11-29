'use client';

import { useEffect } from 'react';

/** Adds `data-visible` to every `[data-reveal]` element once it scrolls into view. */
export function Reveal() {
  useEffect(() => {
    const targets = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'));
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !('IntersectionObserver' in window)) {
      targets.forEach((el) => el.setAttribute('data-visible', ''));
      return;
    }
    document.documentElement.setAttribute('data-reveal-ready', '');
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.setAttribute('data-visible', '');
          observer.unobserve(entry.target);
        }
      }
    }, { rootMargin: '0px 0px -10% 0px', threshold: 0.08 });
    targets.forEach((el) => observer.observe(el));
    return () => {
      observer.disconnect();
      document.documentElement.removeAttribute('data-reveal-ready');
    };
  }, []);
  return null;
}
