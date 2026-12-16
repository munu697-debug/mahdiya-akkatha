'use client';
import { Children, useEffect, useMemo, useRef } from 'react';

export default function ScrollReveal({
  children,
  className = '',
}) {
  const containerRef = useRef(null);

  const text = useMemo(() => {
    const parts = Children.toArray(children);
    return parts.every((p) => typeof p === 'string' || typeof p === 'number')
      ? parts.join('')
      : null;
  }, [children]);

  const paragraphs = useMemo(() => {
    if (text === null) return null;
    return text.split('\n').filter((line) => line.trim() !== '');
  }, [text]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const items = Array.from(el.querySelectorAll('.scroll-reveal-para'));
    if (!items.length) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      items.forEach((p) => p.classList.add('is-visible'));
      return;
    }

    const revealVisible = () => {
      const vh = window.innerHeight || 800;
      items.forEach((item) => {
        if (item.classList.contains('is-visible')) return;
        const rect = item.getBoundingClientRect();
        if (rect.height > 0 && rect.top <= vh * 0.95) {
          item.classList.add('is-visible');
          io.unobserve(item);
        }
      });
    };

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add('is-visible');
          io.unobserve(entry.target);
        }
      },
      { threshold: 0.01, rootMargin: '40px 0px -10px 0px' }
    );

    items.forEach((item, idx) => {
      item.style.setProperty('--para-delay', `${idx * 70}ms`);
      io.observe(item);
    });

    const rafId = window.requestAnimationFrame(revealVisible);
    window.addEventListener('load', revealVisible, { once: true });
    window.addEventListener('scroll', revealVisible, { passive: true });

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('load', revealVisible);
      window.removeEventListener('scroll', revealVisible);
      io.disconnect();
    };
  }, [paragraphs]);

  return (
    <span ref={containerRef} className={`scroll-reveal ${className}`}>
      <span className="scroll-reveal-text">
        {paragraphs
          ? paragraphs.map((para, idx) => (
              <span className="scroll-reveal-para" key={idx}>
                {para}
              </span>
            ))
          : children}
      </span>
    </span>
  );
}
