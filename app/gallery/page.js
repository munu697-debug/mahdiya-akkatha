'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import './gallery.css';

export default function Gallery() {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [photos, setPhotos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [query, setQuery] = useState('');
  const [lightbox, setLightbox] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      try {
        const res = await fetch('/api/gallery', { signal: controller.signal });
        if (!res.ok) throw new Error('Unable to load content. Please refresh to try again.');
        const data = await res.json();
        setPhotos(Array.isArray(data.photos) ? data.photos : []);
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
    if (!q) return photos;
    return photos.filter((p) => p.title && p.title.toLowerCase().includes(q));
  }, [photos, query]);
  return <main className="gallery-page">
    <header className="gallery-header">
      <a href="/" className="gallery-logos" aria-label="Mahdiyyah Festival of Letters home"><img src="/gallery-logo.webp" alt="" /><span /><img src="/gallery-festival-logo.webp" alt="Mahdiyyah Festival of Letters" /></a>
      <button className="gallery-menu-toggle" aria-label="Toggle navigation" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>☰</button>
      <nav className={menuOpen ? 'gallery-nav open' : 'gallery-nav'} aria-label="Main navigation"><a href="/">Home</a><a href="/#programme">Programme</a><a href="/speakers">Speakers</a><a className="current" href="/gallery" aria-current="page">Gallery</a><a href="/team">Team</a><button onClick={() => router.push('/register')}>Registration</button></nav>
    </header>
    <section className="gallery-hero">
      <div className="gallery-heading"><p>GALLERY</p><h1>Framing the<br /><span>Unwritten.</span></h1></div>
      <img className="gallery-line" src="/gallery-red-line.webp" alt="" />
      <picture>
        <source media="(max-width: 600px)" srcSet="/gallery-phone-camera.webp" />
        <img className="gallery-camera" src="/gallery-camera.webp" alt="" />
      </picture>
    </section>
    <div className="gallery-ribbons" aria-hidden="true">
      <picture>
        <source media="(max-width: 600px)" srcSet="/gallery-phone-ribbons.webp" />
        <img src="/crossed-ribbon.webp" alt="" />
      </picture>
    </div>
    <section className="gallery-content" aria-label="Photo gallery">
      <div className="gallery-search">
        <span aria-hidden="true">⌕</span>
        <input
          type="search"
          placeholder="Search festival photos..."
          aria-label="Search gallery"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {loadError ? <p role="alert">{loadError}</p> : loading ? (
        <div className="gallery-grid" aria-busy="true" aria-label="Loading gallery">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="gallery-card gallery-card-skel" aria-hidden="true" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="gallery-empty-card">
          <h2>{photos.length === 0 ? 'Gallery Coming Soon' : 'No Matching Photos'}</h2>
          <p>
            {photos.length === 0
              ? 'Festival photos will be uploaded here soon.'
              : `No photos found matching "${query}".`}
          </p>
        </div>
      ) : (
        <>
          <div className={showAll ? 'gallery-grid expanded' : 'gallery-grid'}>
            {filtered.map((p) => (
              <button
                type="button"
                className="gallery-card"
                key={p.id}
                aria-label={p.title}
                onClick={() => setLightbox(p)}
              >
                <img src={p.image} alt={p.title} loading="lazy" decoding="async" />
                <span className="gallery-card-caption">{p.title}</span>
              </button>
            ))}
          </div>
          <img className="gallery-swirl" src="/gallery-swirl.webp" alt="" />
          {filtered.length > 3 && (
            <button
              className={`gallery-more ${filtered.length <= 12 ? 'gallery-more-mobile-only' : ''}`}
              onClick={() => setShowAll(!showAll)}
            >
              <span>↘</span>{showAll ? 'Show less' : 'Show more'}
            </button>
          )}
        </>
      )}
    </section>
    {lightbox && (
      <div className="gallery-modal-backdrop" onClick={() => setLightbox(null)}>
        <div className="gallery-lightbox" onClick={(e) => e.stopPropagation()}>
          <button type="button" aria-label="Close" onClick={() => setLightbox(null)}>×</button>
          <img src={lightbox.image} alt={lightbox.title} />
          <p>{lightbox.title}</p>
        </div>
      </div>
    )}
    <footer className="gallery-footer">
      <picture>
        <source media="(max-width: 600px)" srcSet="/gallery-phone-waves.webp" />
        <img className="gallery-wave" src="/gallery-wave.webp" alt="" />
      </picture>
      <div className="gallery-footer-columns"><div><img className="gallery-footer-logo" src="/gallery-logo.webp" alt="Mahdiyyah" /><p><strong className="orange">02</strong> January 2027<br />Sheraz Residential Campus<br />Alachully, Kottakkal</p><button className="gallery-register" onClick={() => router.push('/register')}>Registration <span>↘</span></button></div><div><h2>Mahdiyyah<br className="gallery-org-break" /> Festival of <span>Letters</span></h2><h3>Mahdiyyah Alumnae Association</h3><p>Chemmad, Tirurangadi,<br />Malappuram, Kerala, India.</p><a href="mailto:mahdiyyahalumnae@dhiu.in">mahdiyyahalumnae@dhiu.in</a></div></div>
      <div className="gallery-credits"><span>© 2026 Mahdiyya Festival of Letters. All Rights Reserved.</span><span><a href="https://wa.me/919845879017" target="_blank" rel="noopener noreferrer"><b>Branding &amp; UI Design :</b> Gizmodesign +91 9845879017</a></span></div>
      <div className="gallery-bottom-ribbon" aria-hidden="true">
        <div className="gallery-bottom-ribbon-track">
          <img src="/footer-ribbon.webp" alt="" />
          <img src="/footer-ribbon.webp" alt="" />
        </div>
      </div>
    </footer>
  </main>;
}
