'use client';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import './register.css';

const PASS_OPTIONS = [
  {
    id: 'delegate',
    name: 'Delegate Pass',
    price: '₹159',
    amount: 159,
    accent: '#5A2E8E',
    summary: 'Festival Gift Bag, Side Bag, Tag, Pen & Book',
  },
  {
    id: 'premium',
    name: 'Premium Pass',
    price: '₹649',
    amount: 649,
    accent: '#EE343E',
    summary: 'All Delegate Gifts + 1 Workshop Access & Book Voucher',
  },
  {
    id: 'group',
    name: 'Group Pass',
    price: '₹3499',
    amount: 3499,
    accent: '#51BF9E',
    summary: 'For a group of 25 students (standard delegate gifts)',
  },
];

const OCCUPATIONS = ['Student', 'Working Professional', 'Business', 'Others'];
const DEFAULT_WORKSHOPS = ['Workshop 1', 'Workshop 2'];

const INITIAL_FORM = {
  name: '',
  place: '',
  number: '',
  age: '',
  email: '',
  occupation: '',
  institution: '',
  course: '',
  workshop: '',
  coordinatorName: '',
};

function RegisterFormContent() {
  const searchParams = useSearchParams();
  const initialPass = searchParams.get('pass');
  const [selectedPass, setSelectedPass] = useState(
    PASS_OPTIONS.some((p) => p.id === initialPass) ? initialPass : 'delegate'
  );

  useEffect(() => {
    if (initialPass && PASS_OPTIONS.some((p) => p.id === initialPass)) {
      setSelectedPass(initialPass);
    }
  }, [initialPass]);

  const [form, setForm] = useState(INITIAL_FORM);
  const [workshops, setWorkshops] = useState(DEFAULT_WORKSHOPS);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/workshops', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !Array.isArray(data?.workshops) || data.workshops.length === 0) return;
        setWorkshops(data.workshops);
        setForm((prev) =>
          prev.workshop && !data.workshops.includes(prev.workshop)
            ? { ...prev, workshop: '' }
            : prev
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(null);

  const activePass =
    PASS_OPTIONS.find((p) => p.id === selectedPass) || PASS_OPTIONS[0];

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/registrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          passId: activePass.id,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not submit registration.');
      } else {
        setSubmitted(data.registration);
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="reg-page">
      <header className="reg-header">
        <Link href="/" className="reg-brand" aria-label="Back to Home">
          <img src="/logo.webp" alt="Mahdiyyah" />
          <span className="reg-brand-sep" />
          <img src="/festival-logo.webp" alt="Festival of Letters" />
        </Link>
        <div className="reg-header-actions">
          <Link href="/" className="reg-back-link">
            ← Back to Home
          </Link>
        </div>
      </header>

      <section className="reg-shell">
        <div className="reg-card">
          <div className="reg-pass-switcher" role="tablist" aria-label="Select Pass Type">
            {PASS_OPTIONS.map((p) => (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={activePass.id === p.id}
                className={`reg-pass-tab ${activePass.id === p.id ? 'is-active' : ''}`}
                style={{ '--tab-accent': p.accent }}
                onClick={() => {
                  setSelectedPass(p.id);
                  setSubmitted(null);
                  setError('');
                }}
              >
                <span>{p.name}</span>
                <strong>{p.price}</strong>
              </button>
            ))}
          </div>

          <div
            className="reg-banner"
            style={{ '--banner-accent': activePass.accent }}
          >
            <span className="reg-banner-eyebrow">Festival Registration</span>
            <h1>
              {activePass.name} <span className="reg-banner-price">{activePass.price}</span>
            </h1>
            <p>{activePass.summary}</p>
          </div>

          {submitted ? (
            <div className="reg-success">
              <div className="reg-success-badge">✓</div>
              <h2>Registration Confirmed</h2>
              <p>
                Thank you, <strong>{submitted.coordinatorName || submitted.name}</strong>! Your registration for{' '}
                <strong>{submitted.passName}</strong> has been recorded.
              </p>
              <div className="reg-receipt">
                <div>
                  <span>Registration ID</span>
                  <strong>{submitted.id}</strong>
                </div>
                <div>
                  <span>Pass</span>
                  <strong>
                    {submitted.passName} ({activePass.price})
                  </strong>
                </div>
                {submitted.passId === 'group' ? (
                  <>
                    <div>
                      <span>Institution / Campus</span>
                      <strong>{submitted.institution}</strong>
                    </div>
                    <div>
                      <span>Place</span>
                      <strong>{submitted.place}</strong>
                    </div>
                    <div>
                      <span>Coordinator</span>
                      <strong>{submitted.coordinatorName}</strong>
                    </div>
                    <div>
                      <span>Contact Number</span>
                      <strong>{submitted.number}</strong>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <span>Email</span>
                      <strong>{submitted.email}</strong>
                    </div>
                    <div>
                      <span>Occupation</span>
                      <strong>{submitted.occupation}</strong>
                    </div>
                    {submitted.workshop && (
                      <div>
                        <span>Workshop Attending</span>
                        <strong>{submitted.workshop}</strong>
                      </div>
                    )}
                  </>
                )}
                {submitted.transactionId && (
                  <>
                    <div>
                      <span>Payment Status</span>
                      <strong>Paid via UPI QR</strong>
                    </div>
                    <div>
                      <span>Transaction ID / UTR</span>
                      <strong>{submitted.transactionId}</strong>
                    </div>
                  </>
                )}
              </div>
              <div className="reg-success-actions">
                <button
                  type="button"
                  className="reg-btn-primary"
                  onClick={() => {
                    setSubmitted(null);
                    setForm(INITIAL_FORM);
                  }}
                >
                  Register Another
                </button>
                <Link href="/" className="reg-btn-secondary">
                  Return Home
                </Link>
              </div>
            </div>
          ) : (
            <form key={activePass.id} className="reg-form" onSubmit={handleSubmit}>
              {error && <div className="reg-error">{error}</div>}

              {activePass.id === 'group' ? (
                <>
                  <h2 className="reg-section-title">
                    Group Details <em>*</em>
                  </h2>
                  <div className="reg-grid">
                    <label className="reg-field">
                      <span>
                        1. Institution / Campus Name <em>*</em>
                      </span>
                      <input
                        type="text"
                        name="institution"
                        required
                        placeholder="College, school, or institution name"
                        value={form.institution}
                        onChange={handleChange}
                      />
                    </label>

                    <label className="reg-field">
                      <span>
                        2. Place <em>*</em>
                      </span>
                      <input
                        type="text"
                        name="place"
                        required
                        placeholder="City / Town / District"
                        value={form.place}
                        onChange={handleChange}
                      />
                    </label>

                    <label className="reg-field">
                      <span>
                        3. Coordinator’s Name <em>*</em>
                      </span>
                      <input
                        type="text"
                        name="coordinatorName"
                        required
                        placeholder="Enter coordinator's full name"
                        value={form.coordinatorName}
                        onChange={handleChange}
                      />
                    </label>

                    <label className="reg-field">
                      <span>
                        4. Contact Number <em>*</em>
                      </span>
                      <input
                        type="tel"
                        name="number"
                        required
                        placeholder="Phone / WhatsApp number"
                        value={form.number}
                        onChange={handleChange}
                      />
                    </label>
                  </div>
                </>
              ) : (
                <div className="reg-grid">
                <label className="reg-field">
                  <span>
                    1. Name <em>*</em>
                  </span>
                  <input
                    type="text"
                    name="name"
                    required
                    placeholder="Enter your full name"
                    value={form.name}
                    onChange={handleChange}
                  />
                </label>

                <label className="reg-field">
                  <span>
                    2. Place <em>*</em>
                  </span>
                  <input
                    type="text"
                    name="place"
                    required
                    placeholder="City / Town / District"
                    value={form.place}
                    onChange={handleChange}
                  />
                </label>

                <label className="reg-field">
                  <span>
                    3. Number <em>*</em>
                  </span>
                  <input
                    type="tel"
                    name="number"
                    required
                    placeholder="Phone / WhatsApp number"
                    value={form.number}
                    onChange={handleChange}
                  />
                </label>

                <label className="reg-field">
                  <span>4. Age (optional)</span>
                  <input
                    type="number"
                    name="age"
                    min="5"
                    max="110"
                    placeholder="Your age"
                    value={form.age}
                    onChange={handleChange}
                  />
                </label>

                <label className="reg-field">
                  <span>
                    5. Email <em>*</em>
                  </span>
                  <input
                    type="email"
                    name="email"
                    required
                    placeholder="you@example.com"
                    value={form.email}
                    onChange={handleChange}
                  />
                </label>

                <label className="reg-field">
                  <span>
                    6. Occupation <em>*</em>
                  </span>
                  <select
                    name="occupation"
                    required
                    value={form.occupation}
                    onChange={handleChange}
                  >
                    <option value="" disabled>
                      Select occupation
                    </option>
                    {OCCUPATIONS.map((occ) => (
                      <option key={occ} value={occ}>
                        {occ}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="reg-field">
                  <span>7. Institution / Campus Name (optional)</span>
                  <input
                    type="text"
                    name="institution"
                    placeholder="College, school, or organization"
                    value={form.institution}
                    onChange={handleChange}
                  />
                </label>

                <label className="reg-field">
                  <span>8. Course / Profession (optional)</span>
                  <input
                    type="text"
                    name="course"
                    placeholder="e.g. BA History, Designer, Teacher"
                    value={form.course}
                    onChange={handleChange}
                  />
                </label>

                {activePass.id === 'premium' && (
                  <label className="reg-field reg-field--full">
                    <span>
                      9. Workshop attending <em>*</em>
                    </span>
                    <select
                      name="workshop"
                      required
                      value={form.workshop}
                      onChange={handleChange}
                    >
                      <option value="" disabled>
                        Select workshop
                      </option>
                      {workshops.map((ws) => (
                        <option key={ws} value={ws}>
                          {ws}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
              )}

              <div className="reg-submit-row">
                <button
                  type="submit"
                  className="reg-btn-primary"
                  disabled={submitting}
                >
                  {submitting
                    ? 'Submitting...'
                    : `Complete Registration (${activePass.price})`}
                </button>
              </div>
            </form>
          )}
        </div>
      </section>
    </main>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<main className="reg-page" />}>
      <RegisterFormContent />
    </Suspense>
  );
}
