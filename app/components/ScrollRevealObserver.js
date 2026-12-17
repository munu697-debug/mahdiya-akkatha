'use client';
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

const REVEAL_SELECTORS = [
  '.pass-card-box',
  '.orange-title',
  '.speakers-heading',
  '.speakers-search-bar',
  '.speaker-card:not(.speaker-card-skel)',
  '.speakers-empty-card',
  '.gallery-heading',
  '.gallery-search',
  '.gallery-card:not(.gallery-card-skel)',
  '.gallery-empty-card',
  '.gallery-footer-columns > div',
  '.reg-card',
  '.reg-info-card',
  '.adm-stat-card:not(.adm-stat-skel)',
  '.adm-panel',
].join(', ');

export default function ScrollRevealObserver() {
  const pathname = usePathname();

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const observed = new WeakSet();
    let rafId = 0;

    const revealElement = (el) => {
      el.classList.remove('sr-pending');
      el.classList.add('sr-revealed');
      el.addEventListener(
        'animationend',
        () => {
          el.classList.remove('sr-revealed');
          el.style.removeProperty('--sr-delay');
        },
        { once: true }
      );
    };

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const el = entry.target;
          io.unobserve(el);
          revealElement(el);
        }
      },
      { threshold: 0.06, rootMargin: '0px 0px -24px 0px' }
    );

    const scan = () => {
      rafId = 0;
      const nodes = document.querySelectorAll(REVEAL_SELECTORS);
      let staggerIdx = 0;
      nodes.forEach((el) => {
        if (observed.has(el)) return;
        observed.add(el);
        el.style.setProperty('--sr-delay', `${(staggerIdx % 6) * 55}ms`);
        staggerIdx += 1;
        el.classList.add('sr-pending');
        io.observe(el);
      });
    };

    const scheduleScan = () => {
      if (!rafId) rafId = window.requestAnimationFrame(scan);
    };

    const mo = new MutationObserver(scheduleScan);
    // Defer initial DOM mutations until after Suspense boundaries finish hydrating.
    const startTimer = window.setTimeout(() => {
      scan();
      mo.observe(document.body, { childList: true, subtree: true });
    }, 50);

    return () => {
      window.clearTimeout(startTimer);
      if (rafId) window.cancelAnimationFrame(rafId);
      mo.disconnect();
      io.disconnect();
      document.querySelectorAll('.sr-pending').forEach((el) => el.classList.remove('sr-pending'));
    };
  }, [pathname]);

  return null;
}
