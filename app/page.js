'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import ScrollReveal from './components/ScrollReveal';
import './style.css';

const VENUE_PLAN_IMAGE = ''; // Set to e.g. '/venue-plan.webp' to display an image inside the Venue Plan card
const TARGET_DATE_IST = '2027-01-01';

/** Returns whole calendar days remaining until TARGET_DATE_IST in Asia/Kolkata, clamped at 0. */
function getDaysRemainingIST() {
  const todayIST = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

  const [ty, tm, td] = TARGET_DATE_IST.split('-').map(Number);
  const [cy, cm, cd] = todayIST.split('-').map(Number);
  const diffMs = Date.UTC(ty, tm - 1, td) - Date.UTC(cy, cm - 1, cd);
  return Math.max(0, Math.round(diffMs / 86_400_000));
}

function ArrowDownRight() {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4.5 4.5L11.5 11.5" />
      <path d="M11.5 5.5V11.5H5.5" />
    </svg>
  );
}

const PASSES = [
  {
    id: 'delegate',
    name: 'Delegate Pass',
    price: '₹159',
    features: ['Festival Gift Bag', 'Side Bag', 'Tag', 'Pen', 'Book'],
  },
  {
    id: 'premium',
    name: 'Premium Pass',
    price: '₹649',
    features: [
      'All Delegate Pass Gifts',
      'Book Voucher',
      'Access to any ONE Workshop of choice during the festival',
    ],
  },
  {
    id: 'group',
    name: 'Group Pass',
    price: '₹3499',
    subtitle: 'For a group of 25 students',
    features: [
      'All standard delegate gifts for 25 students.',
      'No workshop access.',
    ],
  },
];

export default function Home() {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [daysToGo, setDaysToGo] = useState(null);

  useEffect(() => {
    const update = () => setDaysToGo(getDaysRemainingIST());
    update();
    const id = setInterval(update, 60_000);
    return () => clearInterval(id);
  }, []);

  return (
    <main id="home">
      <section className="hero" aria-label="Mahdiyyah Festival of Letters">
        <header className="header">
          <a href="#home" aria-label="Home"><img className="logo" src="/logo.webp" alt="" /></a>
          <nav className={menuOpen ? "nav-open" : ""} aria-label="Main navigation">
            <a className="active" href="#home">Home</a><a href="#programme">Programme</a><a href="/speakers">Speakers</a><a href="/gallery">Gallery</a><a href="/team">Team</a><button onClick={() => router.push('/register')}>Registration</button>
          </nav>
          <img className="festival-logo" src="/festival-logo.webp" alt="Mahdiyyah Festival of Letters" /><button className="menu-toggle" type="button" aria-label="Toggle navigation" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>☰</button>
        </header>
        <h1 className="hero-title" lang="ml">
          <img className="hero-butterfly hero-butterfly--top" src="/butterfly.webp" alt="" aria-hidden="true" />
          <img className="hero-butterfly hero-butterfly--left" src="/butterfly.webp" alt="" aria-hidden="true" />
          കാലം
          <br />
          കഥ
          <br />
          കർതൃത്വം
        </h1>
        <button className="register" onClick={() => router.push('/register')}>Registration <span aria-hidden="true"><ArrowDownRight /></span></button>
        <div className="hills" aria-hidden="true"><div className="hill hill-back" /><div className="hill hill-front" /></div>
        <img className="quill" src="/quill.webp" alt="" /><img className="gears" src="/gears.webp" alt="" /><img className="camera" src="/camera.webp" alt="" />
      </section>
      <div className="remaining-design">
        <img className="desktop-design-img" src="/landing-desktop-no-footer.webp?v=9" alt="Festival information" width={1512} height={4503} decoding="async" />
        <div className="phone-design-slices">
          <img className="phone-slice-top" src="/landing-phone-top.webp" alt="Festival information" width={402} height={1430} decoding="async" />
          <div className="phone-slice-passes-bg" aria-hidden="true" />
          <img className="phone-slice-about" src="/landing-phone-about.webp" alt="" width={402} height={550} decoding="async" />
          <div className="phone-slice-about-bg" aria-hidden="true" />
          <img className="phone-slice-bottom" src="/landing-phone-bottom.webp?v=7" alt="" width={402} height={1752} decoding="async" />
        </div>
        <div className="countdown-banner" aria-label="Festival countdown">
          <span className="countdown-number">{daysToGo ?? '--'}</span>
          <div className="countdown-copy">
            <p className="countdown-heading">{daysToGo === 1 ? 'Day to Go' : 'Days to Go'}</p>
            <p className="countdown-sub">Mahdiyyah Festival<br />of letters 2k26</p>
          </div>
        </div>
        <button type="button" className="pass-book-btn" onClick={() => router.push('/register')}>
          <span className="pass-book-arrow" aria-hidden="true">↘</span>
          Book Your Pass
        </button>
        <section className="passes-section" aria-label="Festival passes">
          <div className="passes-grid">
            {PASSES.map((pass) => (
              <article
                key={pass.id}
                className={`pass-card-box pass-card-box--${pass.id}`}
              >
                <img className="pass-ticket" src="/pass-ticket.webp" alt="" aria-hidden="true" />
                <div className="pass-card-inner">
                  <h3>{pass.name}</h3>
                  <p className="pass-price">{pass.price}</p>
                  {pass.subtitle && <p className="pass-subtitle">{pass.subtitle}</p>}
                  <div className="pass-divider" aria-hidden="true"><span /></div>
                  <p className="pass-includes-label">INCLUDES</p>
                  <ul className="pass-features">
                    {pass.features.map((item) => (
                      <li key={item}><span className="pass-check" aria-hidden="true">✓</span><span>{item}</span></li>
                    ))}
                  </ul>
                </div>
                <button
                  type="button"
                  className={`pass-card-btn pass-card-btn--${pass.id}`}
                  onClick={() => router.push(`/register?pass=${pass.id}`)}
                >
                  Register <strong>Now</strong>
                  <span className="pass-btn-arrow" aria-hidden="true">↘</span>
                </button>
              </article>
            ))}
          </div>
        </section>
        <div className="about-top-ribbon" aria-hidden="true">
          <div className="ribbon-marquee-track">
            <img src="/footer-ribbon.webp" alt="" />
            <img src="/footer-ribbon.webp" alt="" />
          </div>
        </div>
        <h2 className="about-mfl-heading">
          <span className="about-mfl-white">About </span>
          <span className="about-mfl-yellow">MFL</span>
        </h2>
        <div className="about-mfl-text">
          <ScrollReveal splitBy="words" baseOpacity={0.14} blurStrength={2} baseOffset={5}>
            {"Akkatha is a literary and cultural festival dedicated to exploring the histories, experiences and contributions of women, particularly those overlooked in historical and academic discussions. It focuses on the rich yet underexplored heritage of Kerala\u2019s Muslim women, seeking to recognise their intellectual, cultural, educational and social contributions.\nThe festival examines diverse subjects, including religious education, Islamic scholarship, spirituality, literature, social reform, art and public life. It explores how women have preserved knowledge, shaped traditions and contributed to the development of their communities across generations.\nThrough literature, historical studies, academic discussions, artistic expressions and critical engagement, Akkatha creates a platform to explore women\u2019s intellectual heritage, literary traditions, educational experiences and evolving social roles. It encourages further research, documentation, creative expression and meaningful dialogue on subjects that have received limited attention.\nBringing together scholars, writers, researchers, artists and young participants, Akkatha seeks to integrate women\u2019s experiences and contributions into wider academic and cultural conversations. It provides opportunities for women to share their perspectives, present their ideas, question existing narratives and actively participate in shaping historical understanding.\nBy revisiting overlooked histories and celebrating intellectual and cultural achievements, Akkatha aims to preserve collective memory, inspire future generations and foster a more inclusive understanding of Kerala\u2019s heritage."}
          </ScrollReveal>
        </div>
        <div className="orange-title-section">
          <p className="orange-title" lang="ml">
            <img className="orange-butterfly orange-butterfly--left" src="/butterfly.webp" alt="" aria-hidden="true" />
            <img className="orange-butterfly orange-butterfly--right" src="/butterfly.webp" alt="" aria-hidden="true" />
            കാലം
            <br />
            കഥ
            <br />
            കർതൃത്വം
          </p>
          <img className="orange-ship" src="/ship.webp" alt="" aria-hidden="true" />
        </div>
        <div className="venue-plan-card" aria-label="Venue Plan">
          {VENUE_PLAN_IMAGE ? (
            <img className="venue-plan-img" src={VENUE_PLAN_IMAGE} alt="Venue Plan" decoding="async" />
          ) : null}
        </div>
        <div className="venue-plan-heading">
          <h2>
            <span className="venue-blue">Venue </span>
            <span className="venue-orange">Plan</span>
          </h2>
          <p>Where Every Moment Finds Its Place</p>
        </div>
        <div className="footer-event-info">
          <p className="footer-event-date">
            <span className="footer-date-day">02</span> January 2027
          </p>
          <p className="footer-event-venue">
            Sheraz Residential Campus<br />
            Alachully, Kottakkal
          </p>
        </div>
        <button
          type="button"
          className="footer-register-btn"
          onClick={() => router.push('/register')}
        >
          Registration <span aria-hidden="true"><ArrowDownRight /></span>
        </button>
        <div className="footer-org-info">
          <h2 className="footer-org-title">
            <span className="footer-org-purple">Mahdiyyah<br className="footer-org-break" /> Festival of </span>
            <span className="footer-org-green">Letters</span>
          </h2>
          <p className="footer-org-name">Mahdiyyah Alumnae Association</p>
          <p className="footer-org-address">
            Chemmad, Tirurangadi,<br />
            Malappuram, Kerala, India.
          </p>
          <a className="footer-org-email" href="mailto:mahdiyyahalumnae@dhiu.in">
            mahdiyyahalumnae@dhiu.in
          </a>
        </div>
        <div className="home-footer-ribbon" aria-hidden="true">
          <div className="ribbon-marquee-track">
            <img src="/footer-ribbon.webp" alt="" />
            <img src="/footer-ribbon.webp" alt="" />
          </div>
        </div>
        <a
          className="home-gizmo-link"
          href="https://wa.me/919845879017"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Branding & UI Design : Gizmodesign +91 9845879017 on WhatsApp"
        />
        <span id="programme" className="section-anchor programme" /><span id="speakers" className="section-anchor speakers" /><span id="gallery" className="section-anchor gallery" />
      </div>
    </main>
  );
}
