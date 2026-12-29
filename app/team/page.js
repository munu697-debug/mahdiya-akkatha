'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import './team.css';

export default function TeamPage() {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [team, setTeam] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      try {
        const res = await fetch('/api/team', { signal: controller.signal });
        if (!res.ok) throw new Error('Unable to load content. Please refresh to try again.');
        const data = await res.json();
        setTeam(Array.isArray(data.team) ? data.team : []);
      } catch (error) {
        if (error.name !== 'AbortError') {
          setLoadError('Unable to load content. Please refresh to try again.');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();
    return () => controller.abort();
  }, []);

  const visibleTeam = showAll ? team : team.slice(0, 12);

  return (
    <main className="team-page">
      <header className="team-header">
        <a href="/" className="team-logos" aria-label="Mahdiyyah Festival of Letters home">
          <img src="/gallery-logo.webp" alt="" />
          <span />
          <img src="/gallery-festival-logo.webp" alt="Mahdiyyah Festival of Letters" />
        </a>
        <button
          className="team-menu-toggle"
          aria-label="Toggle navigation"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(!menuOpen)}
        >
          ☰
        </button>
        <nav className={menuOpen ? 'team-nav open' : 'team-nav'} aria-label="Main navigation">
          <a href="/">Home</a>
          <a href="/#programme">Programme</a>
          <a href="/speakers">Speakers</a>
          <a href="/gallery">Gallery</a>
          <a className="current" href="/team" aria-current="page">Team</a>
          <button onClick={() => router.push('/register')}>Registration</button>
        </nav>
      </header>

      <section className="team-hero" aria-label="Our Team">
        <div className="team-heading">
          <h1>
            <span className="team-heading-top">Our</span>
            <span className="team-heading-bottom">Team.</span>
          </h1>
          <img
            className="team-butterfly team-butterfly--top"
            src="/butterfly.webp"
            alt=""
            aria-hidden="true"
          />
          <img
            className="team-butterfly team-butterfly--bottom"
            src="/butterfly.webp"
            alt=""
            aria-hidden="true"
          />
        </div>
      </section>

      <div className="team-ribbons" aria-hidden="true">
        <picture>
          <source media="(max-width: 600px)" srcSet="/gallery-phone-ribbons.webp" />
          <img src="/crossed-ribbon.webp" alt="" />
        </picture>
      </div>

      <section className="team-section" aria-label="Team members">
        {loadError ? (
          <p className="team-status" role="alert">{loadError}</p>
        ) : loading ? (
          <div className="team-grid" aria-busy="true" aria-label="Loading team members">
            {Array.from({ length: 6 }).map((_, idx) => (
              <article key={idx} className="team-card team-card-skel" aria-hidden="true">
                <div className="team-avatar team-skel" />
                <div className="team-skel team-skel-line" />
              </article>
            ))}
          </div>
        ) : team.length === 0 ? (
          <div className="team-empty-card">
            <h3>Our Team Coming Soon</h3>
            <p>Organizing committee and team members will be announced soon.</p>
          </div>
        ) : (
          <>
            <div className="team-grid">
              {visibleTeam.map((member, idx) => (
                <article
                  key={member.id}
                  style={{ '--team-idx': idx }}
                  className={`team-card${!showAll && idx >= 6 ? ' team-card--desktop-only' : ''}`}
                >
                  <div className="team-avatar" style={{ background: member.color }}>
                    <img src={member.photo} alt={member.name} loading="lazy" decoding="async" />
                  </div>
                  <h3>{member.name}</h3>
                  {member.role && <p>{member.role}</p>}
                </article>
              ))}
            </div>

            {team.length > 6 && (
              <div className={`team-more-wrap${team.length <= 12 ? ' team-more-mobile-only' : ''}`}>
                <img className="team-swirl" src="/gallery-swirl.webp" alt="" aria-hidden="true" />
                <button
                  type="button"
                  className="team-more-btn"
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

      <footer className="team-footer">
        <picture>
          <source media="(max-width: 600px)" srcSet="/gallery-phone-waves.webp" />
          <img className="team-wave" src="/gallery-wave.webp" alt="" />
        </picture>
        <div className="team-footer-columns">
          <div>
            <img className="team-footer-logo" src="/gallery-logo.webp" alt="Mahdiyyah" />
            <p>
              <strong className="orange">02</strong> January 2027
              <br />
              Sheraz Residential Campus
              <br />
              Alachully, Kottakkal
            </p>
            <button className="team-register" onClick={() => router.push('/register')}>
              Registration <span>↘</span>
            </button>
          </div>
          <div>
            <h2>
              Mahdiyyah<br className="team-org-break" /> Festival of <span>Letters</span>
            </h2>
            <h3>Mahdiyyah Alumnae Association</h3>
            <p>
              Chemmad, Tirurangadi,
              <br />
              Malappuram, Kerala, India.
            </p>
            <a href="mailto:mahdiyyahalumnae@dhiu.in">mahdiyyahalumnae@dhiu.in</a>
          </div>
        </div>
        <div className="team-credits">
          <span>© 2026 Mahdiyya Festival of Letters. All Rights Reserved.</span>
          <span>
            <a href="https://wa.me/919845879017" target="_blank" rel="noopener noreferrer">
              <b>Branding &amp; UI Design :</b> Gizmodesign +91 9845879017
            </a>
          </span>
        </div>
        <div className="team-bottom-ribbon" aria-hidden="true">
          <div className="team-bottom-ribbon-track">
            <img src="/footer-ribbon.webp" alt="" />
            <img src="/footer-ribbon.webp" alt="" />
          </div>
        </div>
      </footer>
    </main>
  );
}
