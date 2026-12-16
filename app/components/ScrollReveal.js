'use client';
import { Children, useEffect, useMemo, useRef } from 'react';

const clamp01 = (v) => Math.min(Math.max(v, 0), 1);

export default function ScrollReveal({
  children,
  splitBy = 'chars',
  baseOpacity = 0.14,
  blurStrength = 4,
  baseOffset = 5,
  className = '',
}) {
  const containerRef = useRef(null);

  const text = useMemo(() => {
    const parts = Children.toArray(children);
    return parts.every((p) => typeof p === 'string' || typeof p === 'number')
      ? parts.join('')
      : null;
  }, [children]);

  const splitContent = useMemo(() => {
    if (text === null) return children;
    return text.split(/(\s+)/).map((token, idx) =>
      token.trim() === '' ? (
        token
      ) : (
        <span className="scroll-reveal-word" key={idx}>
          {splitBy === 'chars' ? (
            Array.from(token).map((ch, cIdx) => (
              <span className="scroll-reveal-piece" key={cIdx}>
                {ch}
              </span>
            ))
          ) : (
            <span className="scroll-reveal-piece">{token}</span>
          )}
        </span>
      )
    );
  }, [text, splitBy, children]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const pieces = Array.from(el.querySelectorAll('.scroll-reveal-piece'));
    if (!pieces.length) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      pieces.forEach((p) => {
        p.style.opacity = '';
        p.style.transform = '';
        p.style.filter = '';
      });
      return;
    }

    const total = pieces.length;
    const windowSpan = 0.16; // portion of scroll progress each piece animates over
    let rafId = 0;

    const update = () => {
      rafId = 0;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      // Start revealing as top enters bottom 88% of viewport; finish by the time bottom reaches 65% of viewport
      const start = vh * 0.88;
      const end = vh * 0.38 - rect.height * 0.35;
      const progress = clamp01((start - rect.top) / Math.max(1, start - end));

      for (let i = 0; i < total; i++) {
        const piece = pieces[i];
        const pieceStart = (i / total) * (1 - windowSpan);
        const t = clamp01((progress - pieceStart) / windowSpan);

        if (t >= 1) {
          if (piece.dataset.done !== '1') {
            piece.dataset.done = '1';
            piece.style.opacity = '';
            piece.style.transform = '';
            piece.style.filter = '';
          }
        } else {
          piece.dataset.done = '0';
          const opacity = baseOpacity + (1 - baseOpacity) * t;
          const blur = blurStrength * (1 - t);
          const offset = baseOffset * (1 - t);
          piece.style.opacity = opacity.toFixed(3);
          piece.style.transform = offset > 0.05 ? `translateY(${offset.toFixed(2)}px)` : '';
          piece.style.filter = blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : '';
        }
      }
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      pieces.forEach((p) => {
        p.style.opacity = '';
        p.style.transform = '';
        p.style.filter = '';
        delete p.dataset.done;
      });
    };
  }, [text, splitBy, baseOpacity, blurStrength, baseOffset]);

  return (
    <span ref={containerRef} className={`scroll-reveal ${className}`} aria-label={text ?? undefined}>
      <span className="scroll-reveal-text" aria-hidden={text === null ? undefined : true}>
        {splitContent}
      </span>
    </span>
  );
}
