'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { exportRegistrationsPdf } from '../../lib/export-registrations-pdf';
import './admin.css';

const PASS_COLORS = {
  delegate: '#5A2E8E',
  premium: '#EE343E',
  group: '#51BF9E',
};

const SPEAKER_SWATCHES = ['#51BF9E', '#EE343E', '#E2A926', '#2F64B0', '#5A2E8E'];
const SPEAKER_PATTERN = ['#51BF9E', '#EE343E', '#E2A926', '#2F64B0', '#EE343E', '#5A2E8E'];

function removeLightBackground(ctx, size) {
  const imageData = ctx.getImageData(0, 0, size, size);
  const data = imageData.data;

  // Skip if image already has transparency
  for (let i = 3; i < data.length; i += 16) {
    if (data[i] < 245) return;
  }

  const sample = (x, y) => {
    const idx = (y * size + x) * 4;
    return [data[idx], data[idx + 1], data[idx + 2]];
  };

  const corners = [sample(2, 2), sample(size - 3, 2)];
  const isLight = ([r, g, b]) => r >= 210 && g >= 210 && b >= 210;
  if (!corners.every(isLight)) return;

  const bgR = Math.round((corners[0][0] + corners[1][0]) / 2);
  const bgG = Math.round((corners[0][1] + corners[1][1]) / 2);
  const bgB = Math.round((corners[0][2] + corners[1][2]) / 2);

  const visited = new Uint8Array(size * size);
  const queue = [];

  const matchesBg = (idx) => {
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    if (r < 244 || g < 244 || b < 244) return false;
    const dr = r - bgR;
    const dg = g - bgG;
    const db = b - bgB;
    return dr * dr + dg * dg + db * db <= 14 * 14;
  };

  // Seed only from top-left and top-right corners so clothing at the bottom edge is preserved
  queue.push(0, size - 1);

  let head = 0;
  while (head < queue.length) {
    const pos = queue[head++];
    if (visited[pos]) continue;
    visited[pos] = 1;

    const pIdx = pos * 4;
    if (!matchesBg(pIdx)) continue;

    data[pIdx + 3] = 0;

    const x = pos % size;
    const y = (pos - x) / size;
    if (x > 0 && !visited[pos - 1]) queue.push(pos - 1);
    if (x < size - 1 && !visited[pos + 1]) queue.push(pos + 1);
    if (y > 0 && !visited[pos - size]) queue.push(pos - size);
    if (y < size - 1 && !visited[pos + size]) queue.push(pos + size);
  }

  ctx.putImageData(imageData, 0, 0);
}

function resizeImageFile(file, size = 380, removeBg = true) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        if (removeBg) {
          removeLightBackground(ctx, size);
        }
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = reject;
      img.src = String(reader.result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function renderAdjustedGalleryImage(src, { zoom = 1, posX = 50, posY = 25, fit = 'cover' }) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const cw = 960;
      const ch = 720;
      const canvas = document.createElement('canvas');
      canvas.width = cw;
      canvas.height = ch;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(0, 0, cw, ch);

      const baseScale =
        fit === 'contain'
          ? Math.min(cw / img.width, ch / img.height)
          : Math.max(cw / img.width, ch / img.height);
      const drawW = img.width * baseScale * zoom;
      const drawH = img.height * baseScale * zoom;
      const dx = (cw - drawW) * (posX / 100);
      const dy = (ch - drawH) * (posY / 100);

      ctx.drawImage(img, dx, dy, drawW, drawH);
      resolve(canvas.toDataURL('image/webp', 0.88));
    };
    img.onerror = reject;
    img.src = src;
  });
}

export default function AdminPage() {
  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [password, setPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [authError, setAuthError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [canChangePassword, setCanChangePassword] = useState(true);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordMessage, setPasswordMessage] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);
  const [showPasswords, setShowPasswords] = useState(false);

  const [activeTab, setActiveTab] = useState('registrations');
  const [registrations, setRegistrations] = useState([]);
  const [speakers, setSpeakers] = useState([]);
  const [gallery, setGallery] = useState([]);
  const [loading, setLoading] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [search, setSearch] = useState('');
  const [passFilter, setPassFilter] = useState('all');
  const [occFilter, setOccFilter] = useState('all');
  const [payFilter, setPayFilter] = useState('all');

  const [showPaymentSettings, setShowPaymentSettings] = useState(false);
  const [upiId, setUpiId] = useState('');
  const [payeeName, setPayeeName] = useState('Mahdiyyah Festival');
  const [qrNote, setQrNote] = useState('Mahdiyyah Festival Pass');
  const [savingPayment, setSavingPayment] = useState(false);
  const [paymentMessage, setPaymentMessage] = useState('');

  const [speakerName, setSpeakerName] = useState('');
  const [speakerRole, setSpeakerRole] = useState('');
  const [speakerColor, setSpeakerColor] = useState('');
  const [speakerPhoto, setSpeakerPhoto] = useState('');
  const [speakerFile, setSpeakerFile] = useState(null);
  const [autoRemoveBg, setAutoRemoveBg] = useState(true);
  const [speakerError, setSpeakerError] = useState('');
  const [savingSpeaker, setSavingSpeaker] = useState(false);

  const [galleryTitle, setGalleryTitle] = useState('');
  const [galleryImage, setGalleryImage] = useState('');
  const [galleryZoom, setGalleryZoom] = useState(1);
  const [galleryPosX, setGalleryPosX] = useState(50);
  const [galleryPosY, setGalleryPosY] = useState(25);
  const [galleryFit, setGalleryFit] = useState('cover');
  const [galleryDragging, setGalleryDragging] = useState(null);
  const [galleryError, setGalleryError] = useState('');
  const [savingGallery, setSavingGallery] = useState(false);

  const fetchAll = useCallback(async ({ fresh = false } = {}) => {
    setLoading(true);
    const suffix = fresh ? '?fresh=1' : '';
    const opts = fresh ? { cache: 'no-store' } : undefined;
    try {
      const regPromise = fetch(`/api/registrations${suffix}`, opts).then(async (res) => {
        if (res.status === 401) {
          setAuthenticated(false);
          return;
        }
        const data = await res.json();
        setRegistrations(data.registrations || []);
      });

      const spkPromise = fetch(`/api/speakers${suffix}`, opts).then(async (res) => {
        if (!res.ok) return;
        const data = await res.json();
        setSpeakers(data.speakers || []);
      });

      const galPromise = fetch(`/api/gallery${suffix}`, opts).then(async (res) => {
        if (!res.ok) return;
        const data = await res.json();
        setGallery(data.photos || []);
      });

      const payPromise = fetch(`/api/payment-settings${suffix}`, opts).then(async (res) => {
        if (!res.ok) return;
        const data = await res.json();
        setUpiId(data.upiId || '');
        setPayeeName(data.payeeName || 'Mahdiyyah Festival');
        setQrNote(data.qrNote || 'Mahdiyyah Festival Pass');
      });

      await Promise.all([regPromise, spkPromise, galPromise, payPromise]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/admin/auth');
        const data = await res.json();
        setAuthenticated(Boolean(data.authenticated));
        if (typeof data.canChangePassword === 'boolean') {
          setCanChangePassword(data.canChangePassword);
        }
        if (data.authenticated) {
          fetchAll();
        }
      } finally {
        setAuthChecked(true);
      }
    })();
  }, [fetchAll]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthError('');
    setLoggingIn(true);
    try {
      const res = await fetch('/api/admin/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Invalid password');
      } else {
        setAuthenticated(true);
        setPassword('');
        setShowLoginPassword(false);
        fetchAll();
      }
    } catch {
      setAuthError('Network error');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/admin/auth', { method: 'DELETE' });
    setAuthenticated(false);
    setRegistrations([]);
  };

  const handlePasswordChange = async (event) => {
    event.preventDefault();
    setPasswordMessage('');
    if (newPassword !== confirmPassword) {
      setPasswordMessage('New passwords do not match.');
      return;
    }
    setChangingPassword(true);
    try {
      const res = await fetch('/api/admin/auth', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const text = await res.text();
      let data = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = null;
      }
      if (!res.ok) {
        const fallback =
          text && text.trim().length > 0 && text.trim().length < 200 && !text.trim().startsWith('<')
            ? text.trim()
            : `Request failed with status ${res.status}${res.statusText ? ` (${res.statusText})` : ''}`;
        setPasswordMessage(data?.error || fallback);
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowPasswords(false);
      setShowPasswordForm(false);
      setAuthenticated(false);
      setAuthError('Password changed. Sign in with your new password.');
    } catch (error) {
      setPasswordMessage(error?.message ? `Request error: ${error.message}` : 'Network error. Please try again.');
    } finally {
      setChangingPassword(false);
    }
  };

  const handlePaymentStatusChange = async (id, paymentStatus) => {
    const res = await fetch(`/api/registrations/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paymentStatus }),
    });
    if (res.ok) {
      setRegistrations((prev) =>
        prev.map((item) => (item.id === id ? { ...item, paymentStatus } : item))
      );
    }
  };

  const handleSavePaymentSettings = async (e) => {
    e.preventDefault();
    setPaymentMessage('');
    setSavingPayment(true);
    try {
      const res = await fetch('/api/payment-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ upiId, payeeName, qrNote }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPaymentMessage(data.error || 'Could not save UPI settings.');
      } else {
        setUpiId(data.upiId || '');
        setPayeeName(data.payeeName || 'Mahdiyyah Festival');
        setQrNote(data.qrNote || 'Mahdiyyah Festival Pass');
        setPaymentMessage(data.upiId ? 'UPI QR settings saved.' : 'UPI QR disabled (no UPI ID).');
      }
    } catch {
      setPaymentMessage('Network error while saving settings.');
    } finally {
      setSavingPayment(false);
    }
  };

  const handleStatusChange = async (id, status) => {
    const res = await fetch(`/api/registrations/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      setRegistrations((prev) =>
        prev.map((item) => (item.id === id ? { ...item, status } : item))
      );
    }
  };

  const handleDelete = async (id) => {
    const res = await fetch(`/api/registrations/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setRegistrations((prev) => prev.filter((item) => item.id !== id));
    }
  };

  const handlePhotoSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSpeakerError('');
    setSpeakerFile(file);
    try {
      const dataUrl = await resizeImageFile(file, 380, autoRemoveBg);
      setSpeakerPhoto(dataUrl);
    } catch {
      setSpeakerError('Could not read the selected image.');
    }
  };

  const handleToggleRemoveBg = async (checked) => {
    setAutoRemoveBg(checked);
    if (!speakerFile) return;
    try {
      const dataUrl = await resizeImageFile(speakerFile, 380, checked);
      setSpeakerPhoto(dataUrl);
    } catch {
      setSpeakerError('Could not reprocess the selected image.');
    }
  };

  const handleAddSpeaker = async (e) => {
    e.preventDefault();
    setSpeakerError('');
    if (!speakerName.trim() || !speakerPhoto) {
      setSpeakerError('Please enter a guest name and upload a photo.');
      return;
    }
    setSavingSpeaker(true);
    try {
      const res = await fetch('/api/speakers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: speakerName.trim(),
          role: speakerRole.trim(),
          color: speakerColor,
          photo: speakerPhoto,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSpeakerError(data.error || 'Failed to add speaker.');
      } else {
        setSpeakers((prev) => [...prev, data.speaker]);
        setSpeakerName('');
        setSpeakerRole('');
        setSpeakerPhoto('');
        setSpeakerFile(null);
        setSpeakerColor('');
      }
    } catch {
      setSpeakerError('Network error.');
    } finally {
      setSavingSpeaker(false);
    }
  };

  const handleDeleteSpeaker = async (id) => {
    const res = await fetch(`/api/speakers/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setSpeakers((prev) => prev.filter((s) => s.id !== id));
    }
  };

  const handleGalleryFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setGalleryError('');
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setGalleryImage(dataUrl);
      setGalleryZoom(1);
      setGalleryPosX(50);
      setGalleryPosY(25);
      setGalleryFit('cover');
    } catch {
      setGalleryError('Could not read the selected photo.');
    }
  };

  const handleAddGalleryPhoto = async (e) => {
    e.preventDefault();
    setGalleryError('');
    if (!galleryImage) {
      setGalleryError('Please select a festival photo.');
      return;
    }
    setSavingGallery(true);
    try {
      const adjustedImage = await renderAdjustedGalleryImage(galleryImage, {
        zoom: galleryZoom,
        posX: galleryPosX,
        posY: galleryPosY,
        fit: galleryFit,
      });
      const res = await fetch('/api/gallery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: galleryTitle.trim(),
          image: adjustedImage,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setGalleryError(data.error || 'Failed to upload photo.');
      } else {
        setGallery((prev) => [data.photo, ...prev]);
        setGalleryTitle('');
        setGalleryImage('');
        setGalleryZoom(1);
        setGalleryPosX(50);
        setGalleryPosY(25);
        setGalleryFit('cover');
      }
    } catch {
      setGalleryError('Network error.');
    } finally {
      setSavingGallery(false);
    }
  };

  const handleDeleteGalleryPhoto = async (id) => {
    const res = await fetch(`/api/gallery/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setGallery((prev) => prev.filter((p) => p.id !== id));
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return registrations.filter((r) => {
      if (passFilter !== 'all' && r.passId !== passFilter) return false;
      if (occFilter !== 'all' && r.occupation !== occFilter) return false;
      const pStatus = r.paymentStatus || 'unpaid';
      if (payFilter !== 'all' && pStatus !== payFilter) return false;
      if (!q) return true;
      return [
        r.id,
        r.name,
        r.coordinatorName,
        r.place,
        r.number,
        r.email,
        r.occupation,
        r.institution,
        r.course,
        r.workshop,
        r.passName,
        r.transactionId,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [registrations, search, passFilter, occFilter, payFilter]);

  const stats = useMemo(() => {
    const counts = { total: registrations.length, delegate: 0, premium: 0, group: 0, revenue: 0, paidCount: 0, verifiedCount: 0 };
    for (const r of registrations) {
      if (r.passId === 'delegate') counts.delegate += 1;
      else if (r.passId === 'premium') counts.premium += 1;
      else if (r.passId === 'group') counts.group += 1;
      if (r.status !== 'cancelled') counts.revenue += Number(r.passPrice || 0);
      if (r.paymentStatus === 'paid') counts.paidCount += 1;
      if (r.paymentStatus === 'verified') counts.verifiedCount += 1;
    }
    return counts;
  }, [registrations]);

  const exportCsv = () => {
    const headers = [
      'ID',
      'Pass',
      'Price',
      'Name',
      'Place',
      'Number',
      'Age',
      'Email',
      'Occupation',
      'Institution / Campus',
      'Course / Profession',
      'Workshop',
      'Payment Status',
      'Transaction ID / UTR',
      'Status',
      'Created At',
    ];
    const escape = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const rows = filtered.map((r) =>
      [
        r.id,
        r.passName,
        r.passPrice,
        r.coordinatorName || r.name,
        r.place,
        r.number,
        r.age ?? '',
        r.email ?? '',
        r.occupation ?? '',
        r.institution ?? '',
        r.course ?? '',
        r.workshop ?? '',
        r.paymentStatus ?? 'unpaid',
        r.transactionId ?? '',
        r.status,
        r.createdAt,
      ]
        .map(escape)
        .join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mfl-registrations-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportPdf = async () => {
    if (exportingPdf) return;
    setExportingPdf(true);
    try {
      await exportRegistrationsPdf({
        registrations: filtered,
        totalCount: registrations.length,
        filters: {
          search,
          pass: passFilter,
          occupation: occFilter,
        },
      });
    } finally {
      setExportingPdf(false);
    }
  };

  if (!authChecked) {
    return <main className="adm-loading">Loading Admin CMS...</main>;
  }

  if (!authenticated) {
    return (
      <main className="adm-login-page">
        <form className="adm-login-card" onSubmit={handleLogin}>
          <div className="adm-login-brand">
            <img src="/logo.png" alt="Mahdiyyah" />
          </div>
          <h1>Admin CMS</h1>
          <p>Sign in to manage Mahdiyyah Festival registrations and passes.</p>
          {authError && <div className="adm-alert">{authError}</div>}
          <label>
            <span>Admin Password</span>
            <div className="adm-input-wrap">
              <input
                type={showLoginPassword ? 'text' : 'password'}
                required
                placeholder="Enter admin password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                className="adm-input-toggle"
                aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowLoginPassword((prev) => !prev)}
              >
                {showLoginPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </label>
          <button type="submit" disabled={loggingIn}>
            {loggingIn ? 'Signing in...' : 'Sign In to CMS'}
          </button>
          <Link href="/" className="adm-login-back">
            ← Back to Website
          </Link>
        </form>
      </main>
    );
  }

  return (
    <main className="adm-page">
      <header className="adm-topbar">
        <div className="adm-topbar-left">
          <div className="adm-badge-dot" />
          <div>
            <h1>Mahdiyyah Festival CMS</h1>
            <p>Registrations &amp; Delegate Passes</p>
          </div>
        </div>
        <div className="adm-topbar-actions">
          {canChangePassword && (
            <button type="button" className="adm-btn-ghost" onClick={() => { setShowPasswordForm(!showPasswordForm); setPasswordMessage(''); }}>
              Change Password
            </button>
          )}
          <button type="button" className="adm-btn-ghost" onClick={() => fetchAll({ fresh: true })}>
            {loading ? 'Refreshing...' : '↻ Refresh'}
          </button>
          <button type="button" className="adm-btn-primary" onClick={exportCsv}>
            ↓ Export CSV
          </button>
          <button
            type="button"
            className="adm-btn-pdf"
            onClick={exportPdf}
            disabled={exportingPdf}
          >
            {exportingPdf ? 'Exporting PDF...' : '↓ Export PDF'}
          </button>
          <Link href="/" className="adm-btn-ghost">
            View Site ↗
          </Link>
          <button type="button" className="adm-btn-danger-ghost" onClick={handleLogout}>
            Sign Out
          </button>
        </div>
      </header>

      {showPasswordForm && (
        <form className="adm-password-form" onSubmit={handlePasswordChange} autoComplete="off">
          <div className="adm-password-header">
            <h2>Change admin password</h2>
            <button
              type="button"
              className="adm-btn-ghost adm-password-toggle"
              onClick={() => setShowPasswords((prev) => !prev)}
            >
              {showPasswords ? 'Hide passwords' : 'Show passwords'}
            </button>
          </div>
          {passwordMessage && <p role="alert" className="adm-alert">{passwordMessage}</p>}
          <label>
            Current password
            <input
              type={showPasswords ? 'text' : 'password'}
              name="current-admin-password"
              autoComplete="off"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
          </label>
          <label>
            New password
            <input
              type={showPasswords ? 'text' : 'password'}
              name="new-admin-password"
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </label>
          <label>
            Confirm new password
            <input
              type={showPasswords ? 'text' : 'password'}
              name="confirm-admin-password"
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </label>
          <button type="submit" className="adm-btn-primary" disabled={changingPassword}>{changingPassword ? 'Saving...' : 'Save new password'}</button>
        </form>
      )}

      <section className="adm-container">
        <div className="adm-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'registrations'}
            className={`adm-tab ${activeTab === 'registrations' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('registrations')}
          >
            Registrations ({registrations.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'speakers'}
            className={`adm-tab ${activeTab === 'speakers' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('speakers')}
          >
            Speakers &amp; Guests ({speakers.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'gallery'}
            className={`adm-tab ${activeTab === 'gallery' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('gallery')}
          >
            Gallery Photos ({gallery.length})
          </button>
        </div>

        {activeTab === 'gallery' ? (
          <div key="gallery-tab" className="adm-speakers-layout">
            <form className="adm-panel adm-speaker-form" onSubmit={handleAddGalleryPhoto}>
              <h2>Add Festival Photo</h2>
              <p className="adm-muted">
                Uploaded photos appear immediately on the public Gallery page.
              </p>
              {galleryError && <div className="adm-alert">{galleryError}</div>}

              <label className="adm-field">
                <span>Photo Title / Caption (optional)</span>
                <input
                  type="text"
                  placeholder="e.g. Inaugural Session, Keynote"
                  value={galleryTitle}
                  onChange={(e) => setGalleryTitle(e.target.value)}
                />
              </label>

              <label className="adm-field">
                <span>Festival Photo *</span>
                <input type="file" accept="image/*" onChange={handleGalleryFileSelect} />
              </label>

              {galleryImage && (
                <>
                  <div
                    className="adm-gallery-preview"
                    title="Drag to adjust framing"
                    onPointerDown={(e) => {
                      e.currentTarget.setPointerCapture(e.pointerId);
                      setGalleryDragging({ x: e.clientX, y: e.clientY, px: galleryPosX, py: galleryPosY });
                    }}
                    onPointerMove={(e) => {
                      if (!galleryDragging) return;
                      const dx = e.clientX - galleryDragging.x;
                      const dy = e.clientY - galleryDragging.y;
                      setGalleryPosX(Math.min(100, Math.max(0, Math.round(galleryDragging.px - dx * 0.4))));
                      setGalleryPosY(Math.min(100, Math.max(0, Math.round(galleryDragging.py - dy * 0.4))));
                    }}
                    onPointerUp={() => setGalleryDragging(null)}
                    onPointerCancel={() => setGalleryDragging(null)}
                  >
                    <img
                      src={galleryImage}
                      alt="Preview"
                      style={{
                        objectFit: galleryFit,
                        objectPosition: `${galleryPosX}% ${galleryPosY}%`,
                        transform: `scale(${galleryZoom})`,
                        transformOrigin: `${galleryPosX}% ${galleryPosY}%`,
                      }}
                    />
                  </div>

                  <div className="adm-gallery-controls">
                    <div className="adm-gallery-fit-row">
                      <button
                        type="button"
                        className={`adm-gallery-fit-btn ${galleryFit === 'cover' ? 'is-active' : ''}`}
                        onClick={() => setGalleryFit('cover')}
                      >
                        Fill Card
                      </button>
                      <button
                        type="button"
                        className={`adm-gallery-fit-btn ${galleryFit === 'contain' ? 'is-active' : ''}`}
                        onClick={() => setGalleryFit('contain')}
                      >
                        Fit Whole Photo
                      </button>
                      <button
                        type="button"
                        className="adm-gallery-reset-btn"
                        onClick={() => {
                          setGalleryZoom(1);
                          setGalleryPosX(50);
                          setGalleryPosY(25);
                          setGalleryFit('cover');
                        }}
                      >
                        Reset
                      </button>
                    </div>

                    <label className="adm-gallery-slider">
                      <span>Zoom</span>
                      <input
                        type="range"
                        min="1"
                        max="2.5"
                        step="0.05"
                        value={galleryZoom}
                        onChange={(e) => setGalleryZoom(Number(e.target.value))}
                      />
                      <span>{galleryZoom.toFixed(1)}x</span>
                    </label>

                    <label className="adm-gallery-slider">
                      <span>Horizontal</span>
                      <input
                        type="range"
                        min="0"
                        max="100"
                        step="1"
                        value={galleryPosX}
                        onChange={(e) => setGalleryPosX(Number(e.target.value))}
                      />
                      <span>{galleryPosX}%</span>
                    </label>

                    <label className="adm-gallery-slider">
                      <span>Vertical</span>
                      <input
                        type="range"
                        min="0"
                        max="100"
                        step="1"
                        value={galleryPosY}
                        onChange={(e) => setGalleryPosY(Number(e.target.value))}
                      />
                      <span>{galleryPosY}%</span>
                    </label>
                  </div>
                </>
              )}

              <button type="submit" className="adm-btn-primary" disabled={savingGallery}>
                {savingGallery ? 'Uploading...' : '+ Add Photo'}
              </button>
            </form>

            <div className="adm-panel">
              <div className="adm-panel-head">
                <h2>Published Gallery ({gallery.length})</h2>
                <Link href="/gallery" className="adm-btn-ghost">
                  Open Gallery Page ↗
                </Link>
              </div>
              {loading && gallery.length === 0 ? (
                <div className="adm-gallery-grid" aria-busy="true" aria-label="Loading gallery">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <div key={idx} className="adm-gallery-item" aria-hidden="true">
                      <div className="adm-skel adm-skel-thumb" />
                      <div className="adm-gallery-meta">
                        <div className="adm-skel adm-skel-line" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : gallery.length === 0 ? (
                <div className="adm-empty">
                  No gallery photos uploaded yet. Use the form to add festival photos.
                </div>
              ) : (
                <div className="adm-gallery-grid">
                  {gallery.map((p) => (
                    <div key={p.id} className="adm-gallery-item">
                      <img src={p.image} alt={p.title} />
                      <div className="adm-gallery-meta">
                        <span className="adm-strong">{p.title}</span>
                        <button
                          type="button"
                          className="adm-delete-btn"
                          onClick={() => handleDeleteGalleryPhoto(p.id)}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : activeTab === 'speakers' ? (
          <div key="speakers-tab" className="adm-speakers-layout">
            <form className="adm-panel adm-speaker-form" onSubmit={handleAddSpeaker}>
              <h2>Add Guest / Speaker</h2>
              <p className="adm-muted">
                Photos are displayed in grayscale inside colored festival circles on the Speakers page.
              </p>
              {speakerError && <div className="adm-alert">{speakerError}</div>}

              <label className="adm-field">
                <span>Guest Name *</span>
                <input
                  type="text"
                  required
                  placeholder="e.g. Fadil Hudawi"
                  value={speakerName}
                  onChange={(e) => setSpeakerName(e.target.value)}
                />
              </label>

              <label className="adm-field">
                <span>Role / Bio (optional)</span>
                <input
                  type="text"
                  placeholder="e.g. Author & Historian"
                  value={speakerRole}
                  onChange={(e) => setSpeakerRole(e.target.value)}
                />
              </label>

              <div className="adm-field">
                <span>Circle Color</span>
                <div className="adm-swatches">
                  <button
                    type="button"
                    className={`adm-swatch-auto ${speakerColor === '' ? 'is-selected' : ''}`}
                    onClick={() => setSpeakerColor('')}
                  >
                    Auto
                  </button>
                  {SPEAKER_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      className={`adm-swatch ${speakerColor === hex ? 'is-selected' : ''}`}
                      style={{ background: hex }}
                      aria-label={`Select color ${hex}`}
                      onClick={() => setSpeakerColor(hex)}
                    />
                  ))}
                </div>
              </div>

              <label className="adm-field">
                <span>Guest Photo *</span>
                <input type="file" accept="image/*" onChange={handlePhotoSelect} />
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#475569', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={autoRemoveBg}
                  onChange={(e) => handleToggleRemoveBg(e.target.checked)}
                />
                <span>Auto-remove white background (best with transparent PNGs)</span>
              </label>

              {speakerPhoto && (
                <div className="adm-speaker-preview">
                  <div
                    className="adm-speaker-circle"
                    style={{ background: speakerColor || SPEAKER_PATTERN[speakers.length % SPEAKER_PATTERN.length] }}
                  >
                    <img src={speakerPhoto} alt="Preview" />
                  </div>
                  <span>{speakerName || 'Preview'}</span>
                </div>
              )}

              <button type="submit" className="adm-btn-primary" disabled={savingSpeaker}>
                {savingSpeaker ? 'Saving...' : '+ Add Speaker'}
              </button>
            </form>

            <div className="adm-panel">
              <div className="adm-panel-head">
                <h2>Published Speakers ({speakers.length})</h2>
                <Link href="/speakers" className="adm-btn-ghost">
                  Open Speakers Page ↗
                </Link>
              </div>
              {loading && speakers.length === 0 ? (
                <div className="adm-speakers-grid" aria-busy="true" aria-label="Loading speakers">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <div key={idx} className="adm-speaker-item" aria-hidden="true">
                      <div className="adm-skel adm-skel-circle" />
                      <div className="adm-skel adm-skel-line" />
                      <div className="adm-skel adm-skel-line adm-skel-line--sm" />
                    </div>
                  ))}
                </div>
              ) : speakers.length === 0 ? (
                <div className="adm-empty">
                  No speakers added yet. Use the form to add guests with their photo and name.
                </div>
              ) : (
                <div className="adm-speakers-grid">
                  {speakers.map((s) => (
                    <div key={s.id} className="adm-speaker-item">
                      <div className="adm-speaker-circle" style={{ background: s.color }}>
                        <img src={s.photo} alt={s.name} />
                      </div>
                      <div className="adm-strong">{s.name}</div>
                      {s.role && <div className="adm-muted">{s.role}</div>}
                      <button
                        type="button"
                        className="adm-delete-btn"
                        onClick={() => handleDeleteSpeaker(s.id)}
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <>
        <div className="adm-stats">
          {loading && registrations.length === 0 ? (
            Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="adm-stat-card adm-stat-skel" aria-hidden="true">
                <div className="adm-skel adm-skel-line adm-skel-line--sm" />
                <div className="adm-skel adm-skel-num" />
                <div className="adm-skel adm-skel-line" />
              </div>
            ))
          ) : (
            <>
              <div className="adm-stat-card">
                <span>Total Registrations</span>
                <strong>{stats.total}</strong>
                <small>
                  ₹{stats.revenue.toLocaleString('en-IN')} • {stats.paidCount + stats.verifiedCount} paid
                </small>
              </div>
              <div className="adm-stat-card" style={{ '--stat-accent': '#5A2E8E' }}>
                <span>Delegate Pass (₹159)</span>
                <strong>{stats.delegate}</strong>
                <small>Standard delegate passes</small>
              </div>
              <div className="adm-stat-card" style={{ '--stat-accent': '#EE343E' }}>
                <span>Premium Pass (₹349)</span>
                <strong>{stats.premium}</strong>
                <small>With workshop access</small>
              </div>
              <div className="adm-stat-card" style={{ '--stat-accent': '#51BF9E' }}>
                <span>Group Pass (₹3499)</span>
                <strong>{stats.group}</strong>
                <small>25-student group passes</small>
              </div>
            </>
          )}
        </div>

        <div className="adm-upi-bar">
          <div className="adm-upi-bar-info">
            <span className={`adm-upi-dot ${upiId ? 'is-on' : ''}`} />
            <div>
              <strong>UPI QR Payment: {upiId ? upiId : 'Not configured'}</strong>
              <p>
                {upiId
                  ? `Registrants scan a live UPI QR for the exact pass amount (${payeeName}).`
                  : 'Add your UPI ID to show a scannable payment QR code on /register.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="adm-btn-ghost"
            onClick={() => {
              setShowPaymentSettings((v) => !v);
              setPaymentMessage('');
            }}
          >
            {showPaymentSettings ? 'Close UPI Settings' : upiId ? 'Edit UPI QR' : 'Configure UPI QR'}
          </button>
        </div>

        {showPaymentSettings && (
          <form className="adm-panel adm-upi-form" onSubmit={handleSavePaymentSettings}>
            <div className="adm-upi-fields">
              <label className="adm-field">
                <span>UPI ID (GPay / PhonePe / Paytm)</span>
                <input
                  type="text"
                  placeholder="e.g. mahdiyyah@okaxis"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                />
              </label>
              <label className="adm-field">
                <span>Payee Name</span>
                <input
                  type="text"
                  placeholder="Mahdiyyah Festival"
                  value={payeeName}
                  onChange={(e) => setPayeeName(e.target.value)}
                />
              </label>
              <label className="adm-field">
                <span>Payment Note</span>
                <input
                  type="text"
                  placeholder="Mahdiyyah Festival Pass"
                  value={qrNote}
                  onChange={(e) => setQrNote(e.target.value)}
                />
              </label>
            </div>
            <div className="adm-upi-actions">
              <button type="submit" className="adm-btn-primary" disabled={savingPayment}>
                {savingPayment ? 'Saving...' : 'Save UPI Settings'}
              </button>
              {paymentMessage && <span className="adm-upi-msg">{paymentMessage}</span>}
            </div>
          </form>
        )}

        <div className="adm-panel">
          <div className="adm-toolbar">
            <input
              type="search"
              className="adm-search"
              placeholder="Search by name, phone, email, UTR, place..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select
              value={passFilter}
              onChange={(e) => setPassFilter(e.target.value)}
              aria-label="Filter by pass"
            >
              <option value="all">All Passes</option>
              <option value="delegate">Delegate Pass</option>
              <option value="premium">Premium Pass</option>
              <option value="group">Group Pass</option>
            </select>
            <select
              value={occFilter}
              onChange={(e) => setOccFilter(e.target.value)}
              aria-label="Filter by occupation"
            >
              <option value="all">All Occupations</option>
              <option value="Student">Student</option>
              <option value="Working Professional">Working Professional</option>
              <option value="Business">Business</option>
              <option value="Others">Others</option>
            </select>
            <select
              value={payFilter}
              onChange={(e) => setPayFilter(e.target.value)}
              aria-label="Filter by payment"
            >
              <option value="all">All Payments</option>
              <option value="paid">Paid (Submitted)</option>
              <option value="verified">Verified</option>
              <option value="unpaid">Unpaid</option>
            </select>
          </div>

          {loading && registrations.length === 0 ? (
            <div className="adm-table-wrap" aria-busy="true" aria-label="Loading registrations">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>ID / Date</th>
                    <th>Pass</th>
                    <th>Participant</th>
                    <th>Contact &amp; Place</th>
                    <th>Occupation &amp; Campus</th>
                    <th>Payment &amp; UTR</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <tr key={idx} aria-hidden="true">
                      <td>
                        <div className="adm-skel adm-skel-line" />
                        <div className="adm-skel adm-skel-line adm-skel-line--sm" />
                      </td>
                      <td>
                        <div className="adm-skel adm-skel-pill" />
                        <div className="adm-skel adm-skel-line adm-skel-line--sm" />
                      </td>
                      <td>
                        <div className="adm-skel adm-skel-line" />
                        <div className="adm-skel adm-skel-line adm-skel-line--sm" />
                      </td>
                      <td>
                        <div className="adm-skel adm-skel-line" />
                        <div className="adm-skel adm-skel-line adm-skel-line--sm" />
                      </td>
                      <td>
                        <div className="adm-skel adm-skel-line" />
                        <div className="adm-skel adm-skel-line adm-skel-line--sm" />
                      </td>
                      <td>
                        <div className="adm-skel adm-skel-pill" />
                        <div className="adm-skel adm-skel-line adm-skel-line--sm" />
                      </td>
                      <td>
                        <div className="adm-skel adm-skel-pill" />
                      </td>
                      <td>
                        <div className="adm-skel adm-skel-pill" style={{ width: 64 }} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : filtered.length === 0 ? (
            <div className="adm-empty">
              {registrations.length === 0
                ? 'No registrations yet. New submissions from /register will appear here.'
                : 'No registrations match your current filters.'}
            </div>
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>ID / Date</th>
                    <th>Pass</th>
                    <th>Participant</th>
                    <th>Contact &amp; Place</th>
                    <th>Occupation &amp; Campus</th>
                    <th>Payment &amp; UTR</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <div className="adm-id">{r.id}</div>
                        <div className="adm-muted">
                          {new Date(r.createdAt).toLocaleDateString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </div>
                      </td>
                      <td>
                        <span
                          className="adm-pass-pill"
                          style={{ background: PASS_COLORS[r.passId] || '#123de0' }}
                        >
                          {r.passName}
                        </span>
                        <div className="adm-muted">₹{r.passPrice}</div>
                      </td>
                      <td>
                        <div className="adm-strong">{r.coordinatorName || r.name}</div>
                        <div className="adm-muted">
                          {r.passId === 'group'
                            ? 'Group Coordinator'
                            : r.age
                              ? `Age: ${r.age}`
                              : 'Age: —'}
                        </div>
                      </td>
                      <td>
                        <div>{r.number}</div>
                        {r.email && <div className="adm-muted">{r.email}</div>}
                        <div className="adm-muted">{r.place}</div>
                      </td>
                      <td>
                        <div className="adm-strong">{r.occupation}</div>
                        {r.institution && <div className="adm-muted">{r.institution}</div>}
                        {r.course && <div className="adm-muted">{r.course}</div>}
                        {r.workshop && <div className="adm-muted">{r.workshop}</div>}
                      </td>
                      <td>
                        <select
                          className={`adm-status adm-pay--${r.paymentStatus || 'unpaid'}`}
                          value={r.paymentStatus || 'unpaid'}
                          onChange={(e) => handlePaymentStatusChange(r.id, e.target.value)}
                          aria-label={`Payment status for ${r.name}`}
                        >
                          <option value="paid">Paid (Verify?)</option>
                          <option value="verified">Verified ✓</option>
                          <option value="unpaid">Unpaid</option>
                        </select>
                        {r.transactionId ? (
                          <div className="adm-utr">UTR: {r.transactionId}</div>
                        ) : (
                          <div className="adm-muted">No UTR</div>
                        )}
                      </td>
                      <td>
                        <select
                          className={`adm-status adm-status--${r.status}`}
                          value={r.status}
                          onChange={(e) => handleStatusChange(r.id, e.target.value)}
                          aria-label={`Status for ${r.name}`}
                        >
                          <option value="confirmed">Confirmed</option>
                          <option value="pending">Pending</option>
                          <option value="cancelled">Cancelled</option>
                        </select>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="adm-delete-btn"
                          onClick={() => handleDelete(r.id)}
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
          </>
        )}
      </section>
    </main>
  );
}
