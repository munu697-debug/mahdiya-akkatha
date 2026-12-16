'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import QRCode from 'qrcode';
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
    price: '₹349',
    amount: 349,
    accent: '#EE343E',
    summary: 'All Delegate Gifts + 1 Workshop Access & Voucher',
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
const WORKSHOPS = ['Workshop 1', 'Workshop 2'];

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
  const [paymentSettings, setPaymentSettings] = useState({ upiId: '', payeeName: 'Mahdiyyah Festival', qrNote: 'Mahdiyyah Festival Pass' });
  const [paymentStep, setPaymentStep] = useState(false);
  const [transactionId, setTransactionId] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(null);

  useEffect(() => {
    fetch('/api/payment-settings')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && typeof data.upiId === 'string') {
          setPaymentSettings(data);
        }
      })
      .catch(() => {});
  }, []);

  const activePass =
    PASS_OPTIONS.find((p) => p.id === selectedPass) || PASS_OPTIONS[0];

  const hasUpi = Boolean(paymentSettings.upiId && paymentSettings.upiId.trim());

  const upiUri = useMemo(() => {
    if (!hasUpi) return '';
    const params = new URLSearchParams({
      pa: paymentSettings.upiId.trim(),
      pn: paymentSettings.payeeName || 'Mahdiyyah Festival',
      am: String(activePass.amount),
      cu: 'INR',
      tn: `${paymentSettings.qrNote || 'Mahdiyyah Festival Pass'} - ${activePass.name}`,
    });
    return `upi://pay?${params.toString()}`;
  }, [hasUpi, paymentSettings, activePass]);

  useEffect(() => {
    if (!paymentStep || !upiUri) {
      setQrDataUrl('');
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(upiUri, {
      width: 240,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [paymentStep, upiUri]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const submitRegistration = async (txnId = '') => {
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/registrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          passId: activePass.id,
          transactionId: txnId.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not submit registration.');
      } else {
        setSubmitted(data.registration);
        setPaymentStep(false);
        setTransactionId('');
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (hasUpi && !paymentStep) {
      setPaymentStep(true);
      return;
    }
    await submitRegistration(transactionId);
  };

  const handlePaymentSubmit = async (e) => {
    e.preventDefault();
    const cleanTxn = transactionId.trim();
    if (cleanTxn.length < 6) {
      setError('Please enter a valid UPI Transaction ID / UTR (at least 6 characters).');
      return;
    }
    await submitRegistration(cleanTxn);
  };

  const handleCopyUpi = async () => {
    if (!paymentSettings.upiId) return;
    try {
      await navigator.clipboard.writeText(paymentSettings.upiId);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <main className="reg-page">
      <header className="reg-header">
        <Link href="/" className="reg-brand" aria-label="Back to Home">
          <img src="/logo.png" alt="Mahdiyyah" />
          <span className="reg-brand-sep" />
          <img src="/festival-logo.png" alt="Festival of Letters" />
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
                  setPaymentStep(false);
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
                    setPaymentStep(false);
                    setTransactionId('');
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
          ) : paymentStep && hasUpi ? (
            <form className="reg-payment-box" onSubmit={handlePaymentSubmit}>
              {error && <div className="reg-error">{error}</div>}
              <div className="reg-payment-head">
                <span className="reg-payment-badge">Step 2 of 2 • UPI Payment</span>
                <h2>Scan &amp; Pay {activePass.price}</h2>
                <p>
                  Pay exact amount <strong>{activePass.price}</strong> for{' '}
                  <strong>{activePass.name}</strong> using any UPI app (GPay, PhonePe, Paytm, BHIM).
                </p>
              </div>

              <div className="reg-qr-card">
                <div className="reg-qr-frame">
                  {qrDataUrl ? (
                    <img src={qrDataUrl} alt={`UPI QR Code for ${activePass.price}`} />
                  ) : (
                    <div className="reg-qr-loading">Generating QR...</div>
                  )}
                </div>
                <div className="reg-qr-meta">
                  <div className="reg-qr-amount">{activePass.price}</div>
                  <div className="reg-qr-payee">{paymentSettings.payeeName}</div>
                  <div className="reg-qr-upi-row">
                    <code>{paymentSettings.upiId}</code>
                    <button type="button" className="reg-copy-btn" onClick={handleCopyUpi}>
                      {copiedUpi ? 'Copied ✓' : 'Copy UPI'}
                    </button>
                  </div>
                  <a href={upiUri} className="reg-upi-app-btn">
                    Open in UPI App ↗
                  </a>
                </div>
              </div>

              <label className="reg-field">
                <span>
                  UPI Transaction ID / UTR Number <em>*</em>
                </span>
                <input
                  type="text"
                  required
                  minLength={6}
                  placeholder="Enter 12-digit UTR / Transaction ID after payment"
                  value={transactionId}
                  onChange={(e) => setTransactionId(e.target.value)}
                />
              </label>

              <div className="reg-payment-actions">
                <button
                  type="button"
                  className="reg-btn-secondary"
                  onClick={() => {
                    setPaymentStep(false);
                    setError('');
                  }}
                >
                  ← Edit Details
                </button>
                <button type="submit" className="reg-btn-primary" disabled={submitting}>
                  {submitting
                    ? 'Confirming...'
                    : `Confirm Payment & Register (${activePass.price})`}
                </button>
              </div>
            </form>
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
                      {WORKSHOPS.map((ws) => (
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
                    : hasUpi
                      ? `Proceed to Pay (${activePass.price}) →`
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
