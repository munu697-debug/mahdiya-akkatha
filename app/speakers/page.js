'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import './speakers.css';

export default function SpeakersPage() {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [speakers, setSpeakers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      try {
        const res = await fetch('/api/speakers', { signal: controller.signal });
        if (!res.ok) throw new Error('Unable to load content. Please refresh to try again.');
        const data = await res.json();
        setSpeakers(Array.isArray(data.speakers) ? data.speakers : []);
      } catch (error) {
        if (error.name !== 'AbortError') setLoadError('Unable to load content. Please refresh to try again.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();
    return () => controller.abort();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return speakers;
    return speakers.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.role && s.role.toLowerCase().includes(q))
    );
  }, [speakers, query]);

  return <main className="speakers-page">
    <div className="speakers-design">
      <picture><source media="(max-width: 600px)" srcSet="/speakers-phone-no-butterflies.webp" /><img src="/speakers-desktop-no-butterflies.webp" alt="Speakers at Mahdiyyah Festival of Letters" decoding="async" /></picture><picture className="speakers-full-line"><source media="(max-width: 600px)" srcSet="/speakers-phone-line.webp" /><img src="/full-width-line.webp" alt="" /></picture><picture className="speakers-butterflies"><source media="(max-width: 600px)" srcSet="/butterflies-phone.webp" /><img src="/butterflies-desktop.webp" alt="" decoding="async" /></picture><picture className="speakers-mic"><source media="(max-width: 600px)" srcSet="/speakers-mic-phone.webp" /><img src="/speakers-mic-desktop.webp" alt="" decoding="async" /></picture><img className="speakers-crossed-ribbon" src="/crossed-ribbon.webp" alt="" decoding="async" />
      <header className="speaker-header">
        <a href="/" className="speaker-logos" aria-label="Mahdiyyah Festival of Letters home"><img src="/gallery-logo.webp" alt="" /><span /><img src="/gallery-festival-logo.webp" alt="Mahdiyyah Festival of Letters" /></a>
        <nav className="speaker-nav" aria-label="Main navigation">
          <a href="/">Home</a><a href="/#programme">Programme</a><a href="/speakers" aria-current="page">Speakers</a><a href="/gallery">Gallery</a><a href="/team">Team</a><button onClick={() => router.push('/register')}>Registration</button>
        </nav>
      </header>
      <div className="speakers-heading"><p>Speakers</p><h1>Voices<br />That<br className="mobile-break" /> Rewrite<br /><span>Narratives.</span></h1></div>
      <div className="speakers-search-bar">
        <span aria-hidden="true">⌕</span>
        <input
          type="search"
          placeholder="Looking for someone?"
          aria-label="Search speakers"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <section className={`speakers-live-section ${filtered.length === 0 ? 'is-empty' : ''}`} aria-label="Festival speakers">
        {loadError ? <p role="alert">{loadError}</p> : loading ? (
          <div className="speakers-live-grid" aria-busy="true" aria-label="Loading speakers">
            {Array.from({ length: 6 }).map((_, idx) => (
              <article key={idx} className="speaker-card speaker-card-skel" aria-hidden="true">
                <div className="speaker-avatar speaker-skel" />
                <div className="speaker-skel speaker-skel-line" />
                <div className="speaker-skel speaker-skel-line speaker-skel-line--sm" />
              </article>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="speakers-empty-card">
            <h3>{speakers.length === 0 ? 'Speakers Coming Soon' : 'No Matching Speakers'}</h3>
            <p>
              {speakers.length === 0
                ? 'Guest speakers and panelists will be announced soon.'
                : `No speakers found matching "${query}".`}
            </p>
          </div>
        ) : (
          <>
            <div className="speakers-live-grid">
              {(showAll ? filtered : filtered.slice(0, 12)).map((s) => (
                <article key={s.id} className="speaker-card">
                  <div className="speaker-avatar" style={{ background: s.color }}>
                    <img src={s.photo} alt={s.name} loading="lazy" decoding="async" />
                  </div>
                  <h3>{s.name}</h3>
                  {s.role && <p>{s.role}</p>}
                </article>
              ))}
            </div>
            {filtered.length > 12 && (
              <div className="speakers-more-wrap">
                <button
                  type="button"
                  className="speakers-more-btn"
                  onClick={() => setShowAll(!showAll)}
                >
                  <span>↘</span>
                  {showAll ? 'Show less' : 'Show more'}
                </button>
              </div>
            )}
          </>
        )}
      </section>
      <button className="speaker-menu-toggle" aria-label="Toggle navigation" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)} />
      {menuOpen && <nav className="speaker-mobile-menu" aria-label="Mobile navigation"><a href="/">Home</a><a href="/#programme">Programme</a><a href="/speakers" aria-current="page">Speakers</a><a href="/gallery">Gallery</a><a href="/team">Team</a><button onClick={() => { setMenuOpen(false); router.push('/register'); }}>Registration</button></nav>}
      <div className="speaker-footer-event-info">
        <p className="speaker-footer-event-date">
          <span className="speaker-footer-date-day">02</span> January 2027
        </p>
        <p className="speaker-footer-event-venue">
          Sheraz Residential Campus<br />
          Alachully, Kottakkal
        </p>
      </div>
      <div className="speaker-footer-org-info">
        <h2 className="speaker-footer-org-title">
          <span className="speaker-footer-org-purple">Mahdiyyah<br className="speaker-footer-org-break" /> Festival of </span>
          <span className="speaker-footer-org-green">Letters</span>
        </h2>
        <p className="speaker-footer-org-name">Mahdiyyah Alumnae Association</p>
        <p className="speaker-footer-org-address">
          Chemmad, Tirurangadi,<br />
          Malappuram, Kerala, India.
        </p>
        <a className="speaker-footer-org-email" href="mailto:mahdiyyahalumnae@dhiu.in">
          mahdiyyahalumnae@dhiu.in
        </a>
      </div>
      <button className="speaker-footer-register" aria-label="Registration" onClick={() => router.push('/register')} />
      <div className="speaker-footer-ribbon" aria-hidden="true">
        <div className="speaker-ribbon-marquee-track">
          <img src="/footer-ribbon.webp" alt="" />
          <img src="/footer-ribbon.webp" alt="" />
        </div>
      </div>
    </div>
  </main>;
}
