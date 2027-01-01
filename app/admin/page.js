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

const MAX_IMAGE_BYTES = 9 * 1024 * 1024; // 9 MB

function dataUrlByteSize(dataUrl) {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return dataUrl.length;
  const base64 = dataUrl.slice(commaIdx + 1);
  return Math.ceil((base64.length * 3) / 4);
}

function canvasToCompressedDataUrl(canvas, mime = 'image/webp', initialQuality = 0.88, maxBytes = MAX_IMAGE_BYTES) {
  let quality = initialQuality;
  let result = canvas.toDataURL(mime, quality);
  while (dataUrlByteSize(result) > maxBytes && quality > 0.35) {
    quality = Math.max(0.35, quality - 0.1);
    result = canvas.toDataURL(mime, quality);
  }
  if (dataUrlByteSize(result) > maxBytes && mime !== 'image/jpeg') {
    quality = 0.8;
    result = canvas.toDataURL('image/jpeg', quality);
    while (dataUrlByteSize(result) > maxBytes && quality > 0.35) {
      quality = Math.max(0.35, quality - 0.1);
      result = canvas.toDataURL('image/jpeg', quality);
    }
  }
  return result;
}

function resizeImageFile(file, size = 380, removeBg = true) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please select a valid image file.'));
      return;
    }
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
        const pngUrl = canvas.toDataURL('image/png');
        resolve(
          dataUrlByteSize(pngUrl) <= MAX_IMAGE_BYTES
            ? pngUrl
            : canvasToCompressedDataUrl(canvas, 'image/webp', 0.88, MAX_IMAGE_BYTES)
        );
      };
      img.onerror = reject;
      img.src = String(reader.result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function compressImageFile(file, maxDimension = 1920, maxBytes = MAX_IMAGE_BYTES) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please select a valid image file.'));
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvasToCompressedDataUrl(canvas, 'image/webp', 0.86, maxBytes));
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not decode image.'));
    };
    img.src = objectUrl;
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
      resolve(canvasToCompressedDataUrl(canvas, 'image/webp', 0.88, MAX_IMAGE_BYTES));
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
  const [team, setTeam] = useState([]);
  const [gallery, setGallery] = useState([]);
  const [workshops, setWorkshops] = useState(['Workshop 1', 'Workshop 2']);
  const [workshopDrafts, setWorkshopDrafts] = useState(['Workshop 1', 'Workshop 2']);
  const [savingWorkshops, setSavingWorkshops] = useState(false);
  const [workshopError, setWorkshopError] = useState('');
  const [workshopMessage, setWorkshopMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [search, setSearch] = useState('');
  const [passFilter, setPassFilter] = useState('all');
  const [occFilter, setOccFilter] = useState('all');
  const [attendanceFilter, setAttendanceFilter] = useState('all');
  const [attSearch, setAttSearch] = useState('');
  const [attPassFilter, setAttPassFilter] = useState('all');
  const [attCheckFilter, setAttCheckFilter] = useState('arrived');
  const [updatingIds, setUpdatingIds] = useState({});
  const [regPage, setRegPage] = useState(1);
  const [attPage, setAttPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [speakerName, setSpeakerName] = useState('');
  const [speakerRole, setSpeakerRole] = useState('');
  const [speakerColor, setSpeakerColor] = useState('');
  const [speakerPhoto, setSpeakerPhoto] = useState('');
  const [speakerFile, setSpeakerFile] = useState(null);
  const [autoRemoveBg, setAutoRemoveBg] = useState(true);
  const [speakerError, setSpeakerError] = useState('');
  const [savingSpeaker, setSavingSpeaker] = useState(false);
  const [speakersPanelError, setSpeakersPanelError] = useState('');
  const [reorderingSpeakers, setReorderingSpeakers] = useState(false);
  const [editingSpeaker, setEditingSpeaker] = useState(null);
  const [editSpeakerFile, setEditSpeakerFile] = useState(null);
  const [editAutoRemoveBg, setEditAutoRemoveBg] = useState(true);
  const [editSpeakerError, setEditSpeakerError] = useState('');
  const [savingEditSpeaker, setSavingEditSpeaker] = useState(false);

  const [teamName, setTeamName] = useState('');
  const [teamRole, setTeamRole] = useState('');
  const [teamColor, setTeamColor] = useState('');
  const [teamPhoto, setTeamPhoto] = useState('');
  const [teamFile, setTeamFile] = useState(null);
  const [teamAutoRemoveBg, setTeamAutoRemoveBg] = useState(true);
  const [teamError, setTeamError] = useState('');
  const [savingTeam, setSavingTeam] = useState(false);
  const [teamPanelError, setTeamPanelError] = useState('');
  const [reorderingTeam, setReorderingTeam] = useState(false);
  const [editingTeam, setEditingTeam] = useState(null);
  const [editTeamFile, setEditTeamFile] = useState(null);
  const [editTeamAutoRemoveBg, setEditTeamAutoRemoveBg] = useState(true);
  const [editTeamError, setEditTeamError] = useState('');
  const [savingEditTeam, setSavingEditTeam] = useState(false);

  const [galleryTitle, setGalleryTitle] = useState('');
  const [galleryImage, setGalleryImage] = useState('');
  const [galleryZoom, setGalleryZoom] = useState(1);
  const [galleryPosX, setGalleryPosX] = useState(50);
  const [galleryPosY, setGalleryPosY] = useState(25);
  const [galleryFit, setGalleryFit] = useState('cover');
  const [galleryDragging, setGalleryDragging] = useState(null);
  const [galleryError, setGalleryError] = useState('');
  const [savingGallery, setSavingGallery] = useState(false);

  const fetchAll = useCallback(async ({ fresh = true } = {}) => {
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

      const teamPromise = fetch(`/api/team${suffix}`, opts).then(async (res) => {
        if (!res.ok) return;
        const data = await res.json();
        setTeam(data.team || []);
      });

      const galPromise = fetch(`/api/gallery${suffix}`, opts).then(async (res) => {
        if (!res.ok) return;
        const data = await res.json();
        setGallery(data.photos || []);
      });

      const wsPromise = fetch(`/api/workshops${suffix}`, opts).then(async (res) => {
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data.workshops) && data.workshops.length > 0) {
          setWorkshops(data.workshops);
          setWorkshopDrafts(data.workshops);
        }
      });

      await Promise.all([regPromise, spkPromise, teamPromise, galPromise, wsPromise]);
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
          fetchAll({ fresh: false });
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
        fetchAll({ fresh: false });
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

  const handleToggleCheck = async (id, field, checked) => {
    const previousRecord = registrations.find((item) => item.id === id);
    const payload =
      field === 'paid'
        ? { paymentStatus: checked ? 'paid' : 'unpaid' }
        : { [field]: checked };

    // Optimistic UI update so ticking feels instant
    setRegistrations((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...payload } : item))
    );
    setUpdatingIds((prev) => ({ ...prev, [`${id}:${field}`]: true }));

    try {
      const res = await fetch(`/api/registrations/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = await res.json();
        setRegistrations((prev) =>
          prev.map((item) => (item.id === id ? { ...item, ...data.registration } : item))
        );
      } else if (previousRecord) {
        setRegistrations((prev) =>
          prev.map((item) => (item.id === id ? previousRecord : item))
        );
      }
    } catch {
      if (previousRecord) {
        setRegistrations((prev) =>
          prev.map((item) => (item.id === id ? previousRecord : item))
        );
      }
    } finally {
      setUpdatingIds((prev) => {
        const next = { ...prev };
        delete next[`${id}:${field}`];
        return next;
      });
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

  const handleMoveSpeaker = async (fromIndex, toIndex) => {
    if (
      fromIndex === toIndex ||
      toIndex < 0 ||
      toIndex >= speakers.length ||
      reorderingSpeakers
    ) {
      return;
    }
    const previous = speakers;
    const next = [...speakers];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);

    setSpeakersPanelError('');
    setSpeakers(next);
    setReorderingSpeakers(true);
    try {
      const res = await fetch('/api/speakers', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderedIds: next.map((s) => s.id) }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSpeakers(previous);
        setSpeakersPanelError(data.error || 'Failed to update speaker position.');
      } else if (Array.isArray(data.speakers)) {
        setSpeakers(data.speakers);
      }
    } catch {
      setSpeakers(previous);
      setSpeakersPanelError('Network error while saving speaker order.');
    } finally {
      setReorderingSpeakers(false);
    }
  };

  const openEditSpeaker = (speaker) => {
    setEditSpeakerError('');
    setEditSpeakerFile(null);
    setEditAutoRemoveBg(true);
    setEditingSpeaker({
      id: speaker.id,
      name: speaker.name || '',
      role: speaker.role || '',
      color: speaker.color || '',
      photo: speaker.photo || '',
      newPhoto: '',
    });
  };

  const handleEditPhotoSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setEditSpeakerError('');
    setEditSpeakerFile(file);
    try {
      const dataUrl = await resizeImageFile(file, 380, editAutoRemoveBg);
      setEditingSpeaker((prev) => (prev ? { ...prev, newPhoto: dataUrl } : prev));
    } catch {
      setEditSpeakerError('Could not read the selected image.');
    }
  };

  const handleToggleEditRemoveBg = async (checked) => {
    setEditAutoRemoveBg(checked);
    if (!editSpeakerFile) return;
    try {
      const dataUrl = await resizeImageFile(editSpeakerFile, 380, checked);
      setEditingSpeaker((prev) => (prev ? { ...prev, newPhoto: dataUrl } : prev));
    } catch {
      setEditSpeakerError('Could not reprocess the selected image.');
    }
  };

  const handleSaveEditSpeaker = async (e) => {
    e.preventDefault();
    if (!editingSpeaker) return;
    const trimmedName = editingSpeaker.name.trim();
    if (!trimmedName) {
      setEditSpeakerError('Guest name is required.');
      return;
    }
    setEditSpeakerError('');
    setSavingEditSpeaker(true);
    try {
      const res = await fetch(`/api/speakers/${editingSpeaker.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: trimmedName,
          role: editingSpeaker.role.trim(),
          color: editingSpeaker.color,
          ...(editingSpeaker.newPhoto ? { photo: editingSpeaker.newPhoto } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEditSpeakerError(data.error || 'Failed to update speaker.');
      } else {
        setSpeakers((prev) =>
          prev.map((s) => (s.id === editingSpeaker.id ? data.speaker : s))
        );
        setEditingSpeaker(null);
        setEditSpeakerFile(null);
      }
    } catch {
      setEditSpeakerError('Network error.');
    } finally {
      setSavingEditSpeaker(false);
    }
  };

  const handleTeamPhotoSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setTeamError('');
    setTeamFile(file);
    try {
      const dataUrl = await resizeImageFile(file, 380, teamAutoRemoveBg);
      setTeamPhoto(dataUrl);
    } catch {
      setTeamError('Could not read the selected image.');
    }
  };

  const handleToggleTeamRemoveBg = async (checked) => {
    setTeamAutoRemoveBg(checked);
    if (!teamFile) return;
    try {
      const dataUrl = await resizeImageFile(teamFile, 380, checked);
      setTeamPhoto(dataUrl);
    } catch {
      setTeamError('Could not reprocess the selected image.');
    }
  };

  const handleAddTeamMember = async (e) => {
    e.preventDefault();
    setTeamError('');
    if (!teamName.trim() || !teamPhoto) {
      setTeamError('Please enter a member name and upload a photo.');
      return;
    }
    setSavingTeam(true);
    try {
      const res = await fetch('/api/team', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: teamName.trim(),
          role: teamRole.trim(),
          color: teamColor,
          photo: teamPhoto,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTeamError(data.error || 'Failed to add team member.');
      } else {
        setTeam((prev) => [...prev, data.member]);
        setTeamName('');
        setTeamRole('');
        setTeamPhoto('');
        setTeamFile(null);
        setTeamColor('');
      }
    } catch {
      setTeamError('Network error.');
    } finally {
      setSavingTeam(false);
    }
  };

  const handleDeleteTeamMember = async (id) => {
    const res = await fetch(`/api/team/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setTeam((prev) => prev.filter((m) => m.id !== id));
    }
  };

  const handleMoveTeamMember = async (fromIndex, toIndex) => {
    if (
      fromIndex === toIndex ||
      toIndex < 0 ||
      toIndex >= team.length ||
      reorderingTeam
    ) {
      return;
    }
    const previous = team;
    const next = [...team];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);

    setTeamPanelError('');
    setTeam(next);
    setReorderingTeam(true);
    try {
      const res = await fetch('/api/team', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderedIds: next.map((m) => m.id) }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTeam(previous);
        setTeamPanelError(data.error || 'Failed to update team order.');
      } else if (Array.isArray(data.team)) {
        setTeam(data.team);
      }
    } catch {
      setTeam(previous);
      setTeamPanelError('Network error while saving team order.');
    } finally {
      setReorderingTeam(false);
    }
  };

  const openEditTeamMember = (member) => {
    setEditTeamError('');
    setEditTeamFile(null);
    setEditTeamAutoRemoveBg(true);
    setEditingTeam({
      id: member.id,
      name: member.name || '',
      role: member.role || '',
      color: member.color || '',
      photo: member.photo || '',
      newPhoto: '',
    });
  };

  const handleEditTeamPhotoSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setEditTeamError('');
    setEditTeamFile(file);
    try {
      const dataUrl = await resizeImageFile(file, 380, editTeamAutoRemoveBg);
      setEditingTeam((prev) => (prev ? { ...prev, newPhoto: dataUrl } : prev));
    } catch {
      setEditTeamError('Could not read the selected image.');
    }
  };

  const handleToggleEditTeamRemoveBg = async (checked) => {
    setEditTeamAutoRemoveBg(checked);
    if (!editTeamFile) return;
    try {
      const dataUrl = await resizeImageFile(editTeamFile, 380, checked);
      setEditingTeam((prev) => (prev ? { ...prev, newPhoto: dataUrl } : prev));
    } catch {
      setEditTeamError('Could not reprocess the selected image.');
    }
  };

  const handleSaveEditTeamMember = async (e) => {
    e.preventDefault();
    if (!editingTeam) return;
    const trimmedName = editingTeam.name.trim();
    if (!trimmedName) {
      setEditTeamError('Member name is required.');
      return;
    }
    setEditTeamError('');
    setSavingEditTeam(true);
    try {
      const res = await fetch(`/api/team/${editingTeam.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: trimmedName,
          role: editingTeam.role.trim(),
          color: editingTeam.color,
          ...(editingTeam.newPhoto ? { photo: editingTeam.newPhoto } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEditTeamError(data.error || 'Failed to update team member.');
      } else {
        setTeam((prev) =>
          prev.map((m) => (m.id === editingTeam.id ? data.member : m))
        );
        setEditingTeam(null);
        setEditTeamFile(null);
      }
    } catch {
      setEditTeamError('Network error.');
    } finally {
      setSavingEditTeam(false);
    }
  };

  const handleWorkshopCountChange = (rawCount) => {
    const parsed = parseInt(rawCount, 10);
    if (Number.isNaN(parsed)) return;
    const nextCount = Math.max(1, Math.min(50, parsed));
    setWorkshopError('');
    setWorkshopMessage('');
    setWorkshopDrafts((prev) => {
      if (nextCount === prev.length) return prev;
      if (nextCount < prev.length) return prev.slice(0, nextCount);
      const next = [...prev];
      for (let i = prev.length; i < nextCount; i++) {
        next.push(`Workshop ${i + 1}`);
      }
      return next;
    });
  };

  const handleWorkshopNameChange = (index, value) => {
    setWorkshopError('');
    setWorkshopMessage('');
    setWorkshopDrafts((prev) => prev.map((item, idx) => (idx === index ? value : item)));
  };

  const handleAddWorkshopRow = () => {
    if (workshopDrafts.length >= 50) return;
    setWorkshopError('');
    setWorkshopMessage('');
    setWorkshopDrafts((prev) => [...prev, `Workshop ${prev.length + 1}`]);
  };

  const handleRemoveWorkshopRow = (index) => {
    if (workshopDrafts.length <= 1) return;
    setWorkshopError('');
    setWorkshopMessage('');
    setWorkshopDrafts((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSaveWorkshops = async (e) => {
    e.preventDefault();
    setWorkshopError('');
    setWorkshopMessage('');
    const cleaned = workshopDrafts.map((w) => w.trim());
    if (cleaned.some((w) => !w)) {
      setWorkshopError('Please enter a name for every workshop.');
      return;
    }
    const unique = new Set(cleaned.map((w) => w.toLowerCase()));
    if (unique.size !== cleaned.length) {
      setWorkshopError('Workshop names must be unique.');
      return;
    }

    setSavingWorkshops(true);
    try {
      const res = await fetch('/api/workshops', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workshops: cleaned }),
      });
      const data = await res.json();
      if (!res.ok) {
        setWorkshopError(data.error || 'Could not save workshops.');
        return;
      }
      setWorkshops(data.workshops);
      setWorkshopDrafts(data.workshops);
      setWorkshopMessage('Workshops updated! Registration form is now live with these options.');
    } catch {
      setWorkshopError('Network error while saving workshops.');
    } finally {
      setSavingWorkshops(false);
    }
  };

  const handleGalleryFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setGalleryError('');
    try {
      const dataUrl = await compressImageFile(file, 1920, MAX_IMAGE_BYTES);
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

  const isPaidRecord = (r) => r.paymentStatus === 'paid' || r.paymentStatus === 'verified';

  const matchesCheckFilter = (r, filterValue) => {
    if (filterValue === 'all') return true;
    if (filterValue === 'arrived') return Boolean(r.arrived);
    if (filterValue === 'not_arrived') return !r.arrived;
    if (filterValue === 'paid') return isPaidRecord(r);
    if (filterValue === 'unpaid') return !isPaidRecord(r);
    if (filterValue === 'gift_given') return Boolean(r.giftGiven);
    if (filterValue === 'gift_pending' || filterValue === 'arrived_no_gift') {
      return Boolean(r.arrived) && !r.giftGiven;
    }
    return true;
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return registrations.filter((r) => {
      if (passFilter !== 'all' && r.passId !== passFilter) return false;
      if (occFilter !== 'all' && r.occupation !== occFilter) return false;
      if (!matchesCheckFilter(r, attendanceFilter)) return false;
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
  }, [registrations, search, passFilter, occFilter, attendanceFilter]);

  const attFiltered = useMemo(() => {
    const q = attSearch.trim().toLowerCase();
    return registrations.filter((r) => {
      if (attPassFilter !== 'all' && r.passId !== attPassFilter) return false;
      if (!matchesCheckFilter(r, attCheckFilter)) return false;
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
  }, [registrations, attSearch, attPassFilter, attCheckFilter]);

  useEffect(() => {
    setRegPage(1);
  }, [search, passFilter, occFilter, attendanceFilter, pageSize]);

  useEffect(() => {
    setAttPage(1);
  }, [attSearch, attPassFilter, attCheckFilter, pageSize]);

  const regTotalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const attTotalPages = Math.max(1, Math.ceil(attFiltered.length / pageSize));

  const safeRegPage = Math.min(regPage, regTotalPages);
  const safeAttPage = Math.min(attPage, attTotalPages);

  const paginatedFiltered = useMemo(() => {
    const start = (safeRegPage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, safeRegPage, pageSize]);

  const paginatedAttFiltered = useMemo(() => {
    const start = (safeAttPage - 1) * pageSize;
    return attFiltered.slice(start, start + pageSize);
  }, [attFiltered, safeAttPage, pageSize]);

  const renderCheckInGroup = (r) => {
    const items = [
      { key: 'arrived', label: 'Arrived', checked: Boolean(r.arrived), tone: 'is-arrived' },
      { key: 'paid', label: 'Paid', checked: isPaidRecord(r), tone: 'is-paid' },
      { key: 'giftGiven', label: 'Gift', checked: Boolean(r.giftGiven), tone: 'is-gift' },
    ];
    return (
      <div className="adm-check-group">
        {items.map((item) => (
          <label
            key={item.key}
            className={`adm-check-pill ${item.checked ? `is-checked ${item.tone}` : ''} ${
              updatingIds[`${r.id}:${item.key}`] ? 'is-saving' : ''
            }`}
          >
            <input
              type="checkbox"
              className="adm-check-input"
              checked={item.checked}
              disabled={Boolean(updatingIds[`${r.id}:${item.key}`])}
              onChange={(e) => handleToggleCheck(r.id, item.key, e.target.checked)}
            />
            <span className="adm-check-box" aria-hidden="true">
              {item.checked && (
                <svg viewBox="0 0 12 12" fill="none">
                  <path
                    d="M2.5 6.2L4.9 8.6L9.5 3.6"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              )}
            </span>
            <span className="adm-check-label">{item.label}</span>
          </label>
        ))}
      </div>
    );
  };

  const renderPagination = (currentPage, totalPages, totalItems, onPageChange) => {
    if (totalItems === 0) return null;
    const start = (currentPage - 1) * pageSize + 1;
    const end = Math.min(currentPage * pageSize, totalItems);
    return (
      <div className="adm-pagination">
        <div className="adm-pagination-info">
          Showing <strong>{start}–{end}</strong> of <strong>{totalItems}</strong>
        </div>
        <div className="adm-pagination-controls">
          <label className="adm-page-size">
            <span>Rows:</span>
            <select
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              aria-label="Rows per page"
            >
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </label>
          <button
            type="button"
            className="adm-page-btn"
            disabled={currentPage <= 1}
            onClick={() => onPageChange(currentPage - 1)}
          >
            ← Prev
          </button>
          <span className="adm-page-indicator">
            Page <strong>{currentPage}</strong> of {totalPages}
          </span>
          <button
            type="button"
            className="adm-page-btn"
            disabled={currentPage >= totalPages}
            onClick={() => onPageChange(currentPage + 1)}
          >
            Next →
          </button>
        </div>
      </div>
    );
  };

  const stats = useMemo(() => {
    const counts = {
      total: registrations.length,
      delegate: 0,
      premium: 0,
      group: 0,
      revenue: 0,
      paidCount: 0,
      verifiedCount: 0,
      arrivedCount: 0,
      notArrivedCount: 0,
      giftGivenCount: 0,
      arrivedGiftPendingCount: 0,
    };
    for (const r of registrations) {
      if (r.passId === 'delegate') counts.delegate += 1;
      else if (r.passId === 'premium') counts.premium += 1;
      else if (r.passId === 'group') counts.group += 1;
      if (r.status !== 'cancelled') counts.revenue += Number(r.passPrice || 0);
      if (r.paymentStatus === 'paid') counts.paidCount += 1;
      else if (r.paymentStatus === 'verified') counts.verifiedCount += 1;
      if (r.arrived) {
        counts.arrivedCount += 1;
        if (!r.giftGiven) counts.arrivedGiftPendingCount += 1;
      } else {
        counts.notArrivedCount += 1;
      }
      if (r.giftGiven) counts.giftGivenCount += 1;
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
      'Arrived',
      'Paid',
      'Payment Status',
      'UTR',
      'Gift Given',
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
        r.arrived ? 'Yes' : 'No',
        isPaidRecord(r) ? 'Yes' : 'No',
        r.paymentStatus || 'unpaid',
        r.transactionId ?? '',
        r.giftGiven ? 'Yes' : 'No',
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

  const exportExcel = (
    records = attFiltered,
    filePrefix = 'mfl-attendance-report',
    reportTitle = 'Mahdiyyah Festival — Programme Attendance Report'
  ) => {
    const escapeHtml = (val) =>
      String(val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const arrivedTotal = records.filter((r) => Boolean(r.arrived)).length;
    const paidTotal = records.filter((r) => isPaidRecord(r)).length;
    const giftTotal = records.filter((r) => Boolean(r.giftGiven)).length;

    const rowsHtml = records
      .map(
        (r, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td>${escapeHtml(r.id)}</td>
        <td>${escapeHtml(r.passName)}</td>
        <td>${Number(r.passPrice || 0)}</td>
        <td>${escapeHtml(r.coordinatorName || r.name)}</td>
        <td>${escapeHtml(r.number)}</td>
        <td>${escapeHtml(r.email ?? '')}</td>
        <td>${escapeHtml(r.place)}</td>
        <td>${escapeHtml(r.occupation ?? '')}</td>
        <td>${escapeHtml(r.institution ?? '')}</td>
        <td>${escapeHtml(r.course ?? '')}</td>
        <td>${escapeHtml(r.workshop ?? '')}</td>
        <td>${r.arrived ? 'Yes' : 'No'}</td>
        <td>${isPaidRecord(r) ? 'Yes' : 'No'}</td>
        <td>${escapeHtml(r.paymentStatus || 'unpaid')}</td>
        <td>${escapeHtml(r.transactionId ?? '')}</td>
        <td>${r.giftGiven ? 'Yes' : 'No'}</td>
        <td>${escapeHtml(r.status)}</td>
        <td>${escapeHtml(r.createdAt)}</td>
      </tr>`
      )
      .join('');

    const html = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
<head><meta charset="UTF-8" /></head>
<body>
  <table border="1" cellspacing="0" cellpadding="4">
    <tr><th colspan="19" style="font-size:14pt;background:#123de0;color:#ffffff;text-align:left;">${escapeHtml(reportTitle)}</th></tr>
    <tr>
      <td colspan="4"><strong>Total in Report:</strong> ${records.length}</td>
      <td colspan="5"><strong>Arrived to Programme:</strong> ${arrivedTotal}</td>
      <td colspan="5"><strong>Paid:</strong> ${paidTotal}</td>
      <td colspan="5"><strong>Gift Given:</strong> ${giftTotal}</td>
    </tr>
    <tr style="background:#f1f5f9;font-weight:bold;">
      <th>#</th><th>ID</th><th>Pass</th><th>Price</th><th>Name</th><th>Phone</th><th>Email</th>
      <th>Place</th><th>Occupation</th><th>Institution / Campus</th><th>Course / Profession</th>
      <th>Workshop</th><th>Arrived</th><th>Paid</th><th>Payment Status</th><th>UTR</th>
      <th>Gift Given</th><th>Status</th><th>Created At</th>
    </tr>
    ${rowsHtml}
  </table>
</body>
</html>`;

    const blob = new Blob(['\uFEFF', html], { type: 'application/vnd.ms-excel;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${filePrefix}-${new Date().toISOString().slice(0, 10)}.xls`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportPdf = async (options = {}) => {
    if (exportingPdf) return;
    setExportingPdf(true);
    try {
      await exportRegistrationsPdf({
        registrations: options.registrations || filtered,
        totalCount: registrations.length,
        filters: options.filters || {
          search,
          pass: passFilter,
          occupation: occFilter,
          attendance: attendanceFilter,
        },
        reportTitle: options.reportTitle,
        filePrefix: options.filePrefix,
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
            <img src="/logo.webp" alt="Mahdiyyah" />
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
            className="adm-btn-excel"
            onClick={() =>
              exportExcel(
                filtered,
                'mfl-registrations',
                'Mahdiyyah Festival — Registrations Report'
              )
            }
          >
            ↓ Export Excel
          </button>
          <button
            type="button"
            className="adm-btn-pdf"
            onClick={() => exportPdf()}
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
            aria-selected={activeTab === 'attendance'}
            className={`adm-tab ${activeTab === 'attendance' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('attendance')}
          >
            Attendance &amp; Reports ({stats.arrivedCount})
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
            aria-selected={activeTab === 'team'}
            className={`adm-tab ${activeTab === 'team' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('team')}
          >
            Our Team ({team.length})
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
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'workshops'}
            className={`adm-tab ${activeTab === 'workshops' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('workshops')}
          >
            Workshops ({workshops.length})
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
                <span>Festival Photo * (auto-compressed under 9 MB)</span>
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
              ) : activeTab === 'workshops' ? (
          <div key="workshops-tab" className="adm-speakers-layout">
            <form className="adm-panel adm-speaker-form" onSubmit={handleSaveWorkshops}>
              <h2>Manage Workshops</h2>
              <p className="adm-muted">
                Set how many workshops are available and customize their names. These appear in the Premium Pass registration form.
              </p>
              {workshopError && <div className="adm-alert">{workshopError}</div>}
              {workshopMessage && <div className="adm-success-banner">{workshopMessage}</div>}

              <label className="adm-field">
                <span>Number of Workshops *</span>
                <div className="adm-ws-count-row">
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={workshopDrafts.length}
                    onChange={(e) => handleWorkshopCountChange(e.target.value)}
                  />
                  <button
                    type="button"
                    className="adm-btn-ghost"
                    onClick={handleAddWorkshopRow}
                    disabled={workshopDrafts.length >= 50}
                  >
                    + Add Workshop
                  </button>
                </div>
              </label>

              <div className="adm-ws-list">
                {workshopDrafts.map((wsName, idx) => (
                  <div key={idx} className="adm-ws-row">
                    <label className="adm-field adm-ws-field">
                      <span>Workshop {idx + 1} Name *</span>
                      <input
                        type="text"
                        required
                        placeholder={`e.g. Workshop ${idx + 1}`}
                        value={wsName}
                        onChange={(e) => handleWorkshopNameChange(idx, e.target.value)}
                      />
                    </label>
                    <button
                      type="button"
                      className="adm-btn-danger-ghost adm-ws-remove"
                      onClick={() => handleRemoveWorkshopRow(idx)}
                      disabled={workshopDrafts.length <= 1}
                      title="Remove workshop"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>

              <button type="submit" className="adm-btn-primary" disabled={savingWorkshops}>
                {savingWorkshops ? 'Saving...' : 'Save Workshops'}
              </button>
            </form>

            <div className="adm-panel">
              <div className="adm-speakers-header">
                <h2>Current Registration Dropdown ({workshops.length})</h2>
              </div>
              <p className="adm-muted" style={{ marginBottom: 14 }}>
                Attendees selecting the Premium Pass (₹649) will choose one of these workshops:
              </p>
              <div className="adm-ws-preview-list">
                {workshops.map((ws, idx) => (
                  <div key={ws} className="adm-ws-preview-item">
                    <span className="adm-ws-badge">{idx + 1}</span>
                    <strong>{ws}</strong>
                  </div>
                ))}
              </div>
            </div>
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
        ) : activeTab === 'team' ? (
          <div key="team-tab" className="adm-speakers-layout">
            <form className="adm-panel adm-speaker-form" onSubmit={handleAddTeamMember}>
              <h2>Add Team Member</h2>
              <p className="adm-muted">
                Photos are displayed inside colored festival circles on the Our Team page.
              </p>
              {teamError && <div className="adm-alert">{teamError}</div>}

              <label className="adm-field">
                <span>Member Name *</span>
                <input
                  type="text"
                  required
                  placeholder="e.g. Fadil Hudawi"
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                />
              </label>

              <label className="adm-field">
                <span>Role / Designation (optional)</span>
                <input
                  type="text"
                  placeholder="e.g. Festival Coordinator"
                  value={teamRole}
                  onChange={(e) => setTeamRole(e.target.value)}
                />
              </label>

              <div className="adm-field">
                <span>Circle Color</span>
                <div className="adm-swatches">
                  <button
                    type="button"
                    className={`adm-swatch-auto ${teamColor === '' ? 'is-selected' : ''}`}
                    onClick={() => setTeamColor('')}
                  >
                    Auto
                  </button>
                  {SPEAKER_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      className={`adm-swatch ${teamColor === hex ? 'is-selected' : ''}`}
                      style={{ background: hex }}
                      aria-label={`Select color ${hex}`}
                      onClick={() => setTeamColor(hex)}
                    />
                  ))}
                </div>
              </div>

              <label className="adm-field">
                <span>Member Photo * (auto-compressed under 9 MB)</span>
                <input type="file" accept="image/*" onChange={handleTeamPhotoSelect} />
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#475569', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={teamAutoRemoveBg}
                  onChange={(e) => handleToggleTeamRemoveBg(e.target.checked)}
                />
                <span>Auto-remove white background (best with transparent PNGs)</span>
              </label>

              {teamPhoto && (
                <div className="adm-speaker-preview">
                  <div
                    className="adm-speaker-circle"
                    style={{ background: teamColor || SPEAKER_PATTERN[team.length % SPEAKER_PATTERN.length] }}
                  >
                    <img src={teamPhoto} alt="Preview" />
                  </div>
                  <span>{teamName || 'Preview'}</span>
                </div>
              )}

              <button type="submit" className="adm-btn-primary" disabled={savingTeam}>
                {savingTeam ? 'Saving...' : '+ Add Team Member'}
              </button>
            </form>

            <div className="adm-panel">
              <div className="adm-panel-head">
                <h2>Published Team ({team.length})</h2>
                <Link href="/team" className="adm-btn-ghost">
                  Open Our Team Page ↗
                </Link>
              </div>
              {teamPanelError && <div className="adm-alert">{teamPanelError}</div>}
              {loading && team.length === 0 ? (
                <div className="adm-speakers-grid" aria-busy="true" aria-label="Loading team members">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <div key={idx} className="adm-speaker-item" aria-hidden="true">
                      <div className="adm-skel adm-skel-circle" />
                      <div className="adm-skel adm-skel-line" />
                      <div className="adm-skel adm-skel-line adm-skel-line--sm" />
                    </div>
                  ))}
                </div>
              ) : team.length === 0 ? (
                <div className="adm-empty">
                  No team members added yet. Use the form to add members with their photo and name.
                </div>
              ) : (
                <div className="adm-speakers-grid">
                  {team.map((m, idx) => (
                    <div key={m.id} className="adm-speaker-item">
                      <div className="adm-speaker-order-bar">
                        <button
                          type="button"
                          className="adm-order-btn"
                          title="Move earlier"
                          aria-label={`Move ${m.name} earlier`}
                          disabled={idx === 0 || reorderingTeam}
                          onClick={() => handleMoveTeamMember(idx, idx - 1)}
                        >
                          ←
                        </button>
                        <select
                          className="adm-speaker-pos-select"
                          aria-label={`Position for ${m.name}`}
                          value={idx}
                          disabled={reorderingTeam}
                          onChange={(e) => handleMoveTeamMember(idx, Number(e.target.value))}
                        >
                          {team.map((_, posIdx) => (
                            <option key={posIdx} value={posIdx}>
                              #{posIdx + 1}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="adm-order-btn"
                          title="Move later"
                          aria-label={`Move ${m.name} later`}
                          disabled={idx === team.length - 1 || reorderingTeam}
                          onClick={() => handleMoveTeamMember(idx, idx + 1)}
                        >
                          →
                        </button>
                      </div>
                      <div className="adm-speaker-circle" style={{ background: m.color }}>
                        <img src={m.photo} alt={m.name} />
                      </div>
                      <div className="adm-strong">{m.name}</div>
                      {m.role && <div className="adm-muted">{m.role}</div>}
                      <div className="adm-speaker-actions">
                        <button
                          type="button"
                          className="adm-edit-btn"
                          onClick={() => openEditTeamMember(m)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="adm-delete-btn"
                          onClick={() => handleDeleteTeamMember(m.id)}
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
                <span>Guest Photo * (auto-compressed under 9 MB)</span>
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
              {speakersPanelError && <div className="adm-alert">{speakersPanelError}</div>}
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
              ) : activeTab === 'workshops' ? (
          <div key="workshops-tab" className="adm-speakers-layout">
            <form className="adm-panel adm-speaker-form" onSubmit={handleSaveWorkshops}>
              <h2>Manage Workshops</h2>
              <p className="adm-muted">
                Set how many workshops are available and customize their names. These appear in the Premium Pass registration form.
              </p>
              {workshopError && <div className="adm-alert">{workshopError}</div>}
              {workshopMessage && <div className="adm-success-banner">{workshopMessage}</div>}

              <label className="adm-field">
                <span>Number of Workshops *</span>
                <div className="adm-ws-count-row">
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={workshopDrafts.length}
                    onChange={(e) => handleWorkshopCountChange(e.target.value)}
                  />
                  <button
                    type="button"
                    className="adm-btn-ghost"
                    onClick={handleAddWorkshopRow}
                    disabled={workshopDrafts.length >= 50}
                  >
                    + Add Workshop
                  </button>
                </div>
              </label>

              <div className="adm-ws-list">
                {workshopDrafts.map((wsName, idx) => (
                  <div key={idx} className="adm-ws-row">
                    <label className="adm-field adm-ws-field">
                      <span>Workshop {idx + 1} Name *</span>
                      <input
                        type="text"
                        required
                        placeholder={`e.g. Workshop ${idx + 1}`}
                        value={wsName}
                        onChange={(e) => handleWorkshopNameChange(idx, e.target.value)}
                      />
                    </label>
                    <button
                      type="button"
                      className="adm-btn-danger-ghost adm-ws-remove"
                      onClick={() => handleRemoveWorkshopRow(idx)}
                      disabled={workshopDrafts.length <= 1}
                      title="Remove workshop"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>

              <button type="submit" className="adm-btn-primary" disabled={savingWorkshops}>
                {savingWorkshops ? 'Saving...' : 'Save Workshops'}
              </button>
            </form>

            <div className="adm-panel">
              <div className="adm-speakers-header">
                <h2>Current Registration Dropdown ({workshops.length})</h2>
              </div>
              <p className="adm-muted" style={{ marginBottom: 14 }}>
                Attendees selecting the Premium Pass (₹649) will choose one of these workshops:
              </p>
              <div className="adm-ws-preview-list">
                {workshops.map((ws, idx) => (
                  <div key={ws} className="adm-ws-preview-item">
                    <span className="adm-ws-badge">{idx + 1}</span>
                    <strong>{ws}</strong>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
                <div className="adm-speakers-grid">
                  {speakers.map((s, idx) => (
                    <div key={s.id} className="adm-speaker-item">
                      <div className="adm-speaker-order-bar">
                        <button
                          type="button"
                          className="adm-order-btn"
                          title="Move earlier"
                          aria-label={`Move ${s.name} earlier`}
                          disabled={idx === 0 || reorderingSpeakers}
                          onClick={() => handleMoveSpeaker(idx, idx - 1)}
                        >
                          ←
                        </button>
                        <select
                          className="adm-speaker-pos-select"
                          aria-label={`Position for ${s.name}`}
                          value={idx}
                          disabled={reorderingSpeakers}
                          onChange={(e) => handleMoveSpeaker(idx, Number(e.target.value))}
                        >
                          {speakers.map((_, posIdx) => (
                            <option key={posIdx} value={posIdx}>
                              #{posIdx + 1}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="adm-order-btn"
                          title="Move later"
                          aria-label={`Move ${s.name} later`}
                          disabled={idx === speakers.length - 1 || reorderingSpeakers}
                          onClick={() => handleMoveSpeaker(idx, idx + 1)}
                        >
                          →
                        </button>
                      </div>
                      <div className="adm-speaker-circle" style={{ background: s.color }}>
                        <img src={s.photo} alt={s.name} />
                      </div>
                      <div className="adm-strong">{s.name}</div>
                      {s.role && <div className="adm-muted">{s.role}</div>}
                      <div className="adm-speaker-actions">
                        <button
                          type="button"
                          className="adm-edit-btn"
                          onClick={() => openEditSpeaker(s)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="adm-delete-btn"
                          onClick={() => handleDeleteSpeaker(s.id)}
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
        ) : activeTab === 'workshops' ? (
          <div key="workshops-tab" className="adm-speakers-layout">
            <form className="adm-panel adm-speaker-form" onSubmit={handleSaveWorkshops}>
              <h2>Manage Workshops</h2>
              <p className="adm-muted">
                Set how many workshops are available and customize their names. These appear in the Premium Pass registration form.
              </p>
              {workshopError && <div className="adm-alert">{workshopError}</div>}
              {workshopMessage && <div className="adm-success-banner">{workshopMessage}</div>}

              <label className="adm-field">
                <span>Number of Workshops *</span>
                <div className="adm-ws-count-row">
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={workshopDrafts.length}
                    onChange={(e) => handleWorkshopCountChange(e.target.value)}
                  />
                  <button
                    type="button"
                    className="adm-btn-ghost"
                    onClick={handleAddWorkshopRow}
                    disabled={workshopDrafts.length >= 50}
                  >
                    + Add Workshop
                  </button>
                </div>
              </label>

              <div className="adm-ws-list">
                {workshopDrafts.map((wsName, idx) => (
                  <div key={idx} className="adm-ws-row">
                    <label className="adm-field adm-ws-field">
                      <span>Workshop {idx + 1} Name *</span>
                      <input
                        type="text"
                        required
                        placeholder={`e.g. Workshop ${idx + 1}`}
                        value={wsName}
                        onChange={(e) => handleWorkshopNameChange(idx, e.target.value)}
                      />
                    </label>
                    <button
                      type="button"
                      className="adm-btn-danger-ghost adm-ws-remove"
                      onClick={() => handleRemoveWorkshopRow(idx)}
                      disabled={workshopDrafts.length <= 1}
                      title="Remove workshop"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>

              <button type="submit" className="adm-btn-primary" disabled={savingWorkshops}>
                {savingWorkshops ? 'Saving...' : 'Save Workshops'}
              </button>
            </form>

            <div className="adm-panel">
              <div className="adm-speakers-header">
                <h2>Current Registration Dropdown ({workshops.length})</h2>
              </div>
              <p className="adm-muted" style={{ marginBottom: 14 }}>
                Attendees selecting the Premium Pass (₹649) will choose one of these workshops:
              </p>
              <div className="adm-ws-preview-list">
                {workshops.map((ws, idx) => (
                  <div key={ws} className="adm-ws-preview-item">
                    <span className="adm-ws-badge">{idx + 1}</span>
                    <strong>{ws}</strong>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : activeTab === 'attendance' ? (
          <div key="attendance-tab" className="adm-attendance-section">
            <div className="adm-stats">
              <div className="adm-stat-card" style={{ '--stat-accent': '#10b981' }}>
                <span>Arrived to Programme</span>
                <strong>{stats.arrivedCount}</strong>
                <small>
                  {stats.total > 0
                    ? `${Math.round((stats.arrivedCount / stats.total) * 100)}% of ${stats.total} registered`
                    : '0% of total'}
                </small>
              </div>
              <div className="adm-stat-card" style={{ '--stat-accent': '#123de0' }}>
                <span>Paid</span>
                <strong>{stats.paidCount + stats.verifiedCount}</strong>
                <small>
                  {stats.total - (stats.paidCount + stats.verifiedCount)} unpaid remaining
                </small>
              </div>
              <div className="adm-stat-card" style={{ '--stat-accent': '#5A2E8E' }}>
                <span>Gift Given</span>
                <strong>{stats.giftGivenCount}</strong>
                <small>{stats.arrivedGiftPendingCount} arrived still pending gift</small>
              </div>
              <div className="adm-stat-card" style={{ '--stat-accent': '#f59e0b' }}>
                <span>Not Arrived Yet</span>
                <strong>{stats.notArrivedCount}</strong>
                <small>Registered but not checked in</small>
              </div>
            </div>

            <div className="adm-panel">
              <div className="adm-att-header">
                <div>
                  <h2>Programme Attendance &amp; Check-In Report</h2>
                  <p className="adm-muted">
                    Filter people who came to the programme, tick check-in boxes, and export the filtered count to Excel or PDF.
                  </p>
                </div>
                <div className="adm-att-export-actions">
                  <button
                    type="button"
                    className="adm-btn-excel"
                    onClick={() =>
                      exportExcel(
                        attFiltered,
                        'mfl-programme-attendance',
                        'Mahdiyyah Festival — Programme Attendance Report'
                      )
                    }
                  >
                    ↓ Export Excel ({attFiltered.length})
                  </button>
                  <button
                    type="button"
                    className="adm-btn-pdf"
                    disabled={exportingPdf}
                    onClick={() =>
                      exportPdf({
                        registrations: attFiltered,
                        filters: {
                          search: attSearch,
                          pass: attPassFilter,
                          attendance: attCheckFilter,
                        },
                        reportTitle: 'Mahdiyyah Festival — Programme Attendance Report',
                        filePrefix: 'mfl-programme-attendance',
                      })
                    }
                  >
                    {exportingPdf ? 'Exporting PDF...' : `↓ Export PDF (${attFiltered.length})`}
                  </button>
                </div>
              </div>

              <div className="adm-toolbar adm-toolbar--att">
                <input
                  type="search"
                  className="adm-search"
                  placeholder="Search by name, phone, email, ID, place..."
                  value={attSearch}
                  onChange={(e) => setAttSearch(e.target.value)}
                />
                <select
                  value={attCheckFilter}
                  onChange={(e) => setAttCheckFilter(e.target.value)}
                  aria-label="Filter by check-in status"
                >
                  <option value="arrived">Arrived (Came to Programme)</option>
                  <option value="all">All Registered</option>
                  <option value="not_arrived">Not Arrived</option>
                  <option value="paid">Paid</option>
                  <option value="unpaid">Unpaid</option>
                  <option value="gift_given">Gift Given</option>
                  <option value="arrived_no_gift">Arrived &amp; Gift Pending</option>
                </select>
                <select
                  value={attPassFilter}
                  onChange={(e) => setAttPassFilter(e.target.value)}
                  aria-label="Filter attendance by pass"
                >
                  <option value="all">All Passes</option>
                  <option value="delegate">Delegate Pass</option>
                  <option value="premium">Premium Pass</option>
                  <option value="group">Group Pass</option>
                </select>
              </div>

              <div className="adm-count-banner">
                <span>
                  Filtered Count: <strong>{attFiltered.length}</strong>{' '}
                  {attFiltered.length === 1 ? 'person' : 'people'}
                </span>
                <span>
                  Arrived: <strong>{attFiltered.filter((r) => Boolean(r.arrived)).length}</strong>
                </span>
                <span>
                  Paid: <strong>{attFiltered.filter((r) => isPaidRecord(r)).length}</strong>
                </span>
                <span>
                  Gift Given: <strong>{attFiltered.filter((r) => Boolean(r.giftGiven)).length}</strong>
                </span>
              </div>

              {attFiltered.length === 0 ? (
                <div className="adm-empty">
                  No people match this attendance filter.
                </div>
              ) : (
                <>
                <div className="adm-table-wrap">
                  <table className="adm-table">
                    <thead>
                      <tr>
                        <th>ID / Date</th>
                        <th>Pass</th>
                        <th>Participant</th>
                        <th>Contact &amp; Place</th>
                        <th>Occupation &amp; Workshop</th>
                        <th>Check-In (Arrived / Paid / Gift)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedAttFiltered.map((r) => (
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
                            {r.workshop && <div className="adm-muted">{r.workshop}</div>}
                          </td>
                          <td>{renderCheckInGroup(r)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {renderPagination(safeAttPage, attTotalPages, attFiltered.length, setAttPage)}
              </>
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
          ) : activeTab === 'workshops' ? (
          <div key="workshops-tab" className="adm-speakers-layout">
            <form className="adm-panel adm-speaker-form" onSubmit={handleSaveWorkshops}>
              <h2>Manage Workshops</h2>
              <p className="adm-muted">
                Set how many workshops are available and customize their names. These appear in the Premium Pass registration form.
              </p>
              {workshopError && <div className="adm-alert">{workshopError}</div>}
              {workshopMessage && <div className="adm-success-banner">{workshopMessage}</div>}

              <label className="adm-field">
                <span>Number of Workshops *</span>
                <div className="adm-ws-count-row">
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={workshopDrafts.length}
                    onChange={(e) => handleWorkshopCountChange(e.target.value)}
                  />
                  <button
                    type="button"
                    className="adm-btn-ghost"
                    onClick={handleAddWorkshopRow}
                    disabled={workshopDrafts.length >= 50}
                  >
                    + Add Workshop
                  </button>
                </div>
              </label>

              <div className="adm-ws-list">
                {workshopDrafts.map((wsName, idx) => (
                  <div key={idx} className="adm-ws-row">
                    <label className="adm-field adm-ws-field">
                      <span>Workshop {idx + 1} Name *</span>
                      <input
                        type="text"
                        required
                        placeholder={`e.g. Workshop ${idx + 1}`}
                        value={wsName}
                        onChange={(e) => handleWorkshopNameChange(idx, e.target.value)}
                      />
                    </label>
                    <button
                      type="button"
                      className="adm-btn-danger-ghost adm-ws-remove"
                      onClick={() => handleRemoveWorkshopRow(idx)}
                      disabled={workshopDrafts.length <= 1}
                      title="Remove workshop"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>

              <button type="submit" className="adm-btn-primary" disabled={savingWorkshops}>
                {savingWorkshops ? 'Saving...' : 'Save Workshops'}
              </button>
            </form>

            <div className="adm-panel">
              <div className="adm-speakers-header">
                <h2>Current Registration Dropdown ({workshops.length})</h2>
              </div>
              <p className="adm-muted" style={{ marginBottom: 14 }}>
                Attendees selecting the Premium Pass (₹649) will choose one of these workshops:
              </p>
              <div className="adm-ws-preview-list">
                {workshops.map((ws, idx) => (
                  <div key={ws} className="adm-ws-preview-item">
                    <span className="adm-ws-badge">{idx + 1}</span>
                    <strong>{ws}</strong>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
            <>
              <div className="adm-stat-card">
                <span>Total Registrations</span>
                <strong>{stats.total}</strong>
                <small>
                  ₹{stats.revenue.toLocaleString('en-IN')} • {stats.paidCount + stats.verifiedCount} paid • {stats.arrivedCount} arrived • {stats.giftGivenCount} gifts
                </small>
              </div>
              <div className="adm-stat-card" style={{ '--stat-accent': '#5A2E8E' }}>
                <span>Delegate Pass (₹159)</span>
                <strong>{stats.delegate}</strong>
                <small>Standard delegate passes</small>
              </div>
              <div className="adm-stat-card" style={{ '--stat-accent': '#EE343E' }}>
                <span>Premium Pass (₹649)</span>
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
              value={attendanceFilter}
              onChange={(e) => setAttendanceFilter(e.target.value)}
              aria-label="Filter by attendance and payment"
            >
              <option value="all">All Check-In</option>
              <option value="arrived">Arrived ({stats.arrivedCount})</option>
              <option value="not_arrived">Not Arrived ({stats.notArrivedCount})</option>
              <option value="paid">Paid ({stats.paidCount + stats.verifiedCount})</option>
              <option value="unpaid">Unpaid</option>
              <option value="gift_given">Gift Given ({stats.giftGivenCount})</option>
              <option value="gift_pending">Arrived &amp; Gift Pending</option>
            </select>
          </div>
          <div className="adm-count-banner">
            <span>
              Showing <strong>{filtered.length}</strong> of <strong>{registrations.length}</strong> registrations
            </span>
            <span>
              Arrived: <strong>{filtered.filter((r) => Boolean(r.arrived)).length}</strong>
            </span>
            <span>
              Paid: <strong>{filtered.filter((r) => isPaidRecord(r)).length}</strong>
            </span>
            <span>
              Gift Given: <strong>{filtered.filter((r) => Boolean(r.giftGiven)).length}</strong>
            </span>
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
                    <th>Check-In</th>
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
          ) : activeTab === 'workshops' ? (
          <div key="workshops-tab" className="adm-speakers-layout">
            <form className="adm-panel adm-speaker-form" onSubmit={handleSaveWorkshops}>
              <h2>Manage Workshops</h2>
              <p className="adm-muted">
                Set how many workshops are available and customize their names. These appear in the Premium Pass registration form.
              </p>
              {workshopError && <div className="adm-alert">{workshopError}</div>}
              {workshopMessage && <div className="adm-success-banner">{workshopMessage}</div>}

              <label className="adm-field">
                <span>Number of Workshops *</span>
                <div className="adm-ws-count-row">
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={workshopDrafts.length}
                    onChange={(e) => handleWorkshopCountChange(e.target.value)}
                  />
                  <button
                    type="button"
                    className="adm-btn-ghost"
                    onClick={handleAddWorkshopRow}
                    disabled={workshopDrafts.length >= 50}
                  >
                    + Add Workshop
                  </button>
                </div>
              </label>

              <div className="adm-ws-list">
                {workshopDrafts.map((wsName, idx) => (
                  <div key={idx} className="adm-ws-row">
                    <label className="adm-field adm-ws-field">
                      <span>Workshop {idx + 1} Name *</span>
                      <input
                        type="text"
                        required
                        placeholder={`e.g. Workshop ${idx + 1}`}
                        value={wsName}
                        onChange={(e) => handleWorkshopNameChange(idx, e.target.value)}
                      />
                    </label>
                    <button
                      type="button"
                      className="adm-btn-danger-ghost adm-ws-remove"
                      onClick={() => handleRemoveWorkshopRow(idx)}
                      disabled={workshopDrafts.length <= 1}
                      title="Remove workshop"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>

              <button type="submit" className="adm-btn-primary" disabled={savingWorkshops}>
                {savingWorkshops ? 'Saving...' : 'Save Workshops'}
              </button>
            </form>

            <div className="adm-panel">
              <div className="adm-speakers-header">
                <h2>Current Registration Dropdown ({workshops.length})</h2>
              </div>
              <p className="adm-muted" style={{ marginBottom: 14 }}>
                Attendees selecting the Premium Pass (₹649) will choose one of these workshops:
              </p>
              <div className="adm-ws-preview-list">
                {workshops.map((ws, idx) => (
                  <div key={ws} className="adm-ws-preview-item">
                    <span className="adm-ws-badge">{idx + 1}</span>
                    <strong>{ws}</strong>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
            <>
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>ID / Date</th>
                    <th>Pass</th>
                    <th>Participant</th>
                    <th>Contact &amp; Place</th>
                    <th>Occupation &amp; Campus</th>
                    <th>Check-In</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedFiltered.map((r) => (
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
                      <td>{renderCheckInGroup(r)}</td>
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
            {renderPagination(safeRegPage, regTotalPages, filtered.length, setRegPage)}
            </>
          )}
        </div>
          </>
        )}
      </section>

      {editingSpeaker && (
        <div
          className="adm-modal-backdrop"
          onClick={() => {
            if (!savingEditSpeaker) setEditingSpeaker(null);
          }}
        >
          <form
            className="adm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-speaker-title"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveEditSpeaker}
          >
            <div className="adm-modal-head">
              <h2 id="edit-speaker-title">Edit Speaker</h2>
              <button
                type="button"
                className="adm-modal-close"
                aria-label="Close edit dialog"
                disabled={savingEditSpeaker}
                onClick={() => setEditingSpeaker(null)}
              >
                ×
              </button>
            </div>

            {(editingSpeaker.newPhoto || editingSpeaker.photo) && (
              <div className="adm-speaker-preview">
                <div
                  className="adm-speaker-circle"
                  style={{ background: editingSpeaker.color || '#51BF9E' }}
                >
                  <img
                    src={editingSpeaker.newPhoto || editingSpeaker.photo}
                    alt={editingSpeaker.name || 'Speaker'}
                  />
                </div>
                <span>{editingSpeaker.name || 'Speaker'}</span>
              </div>
            )}

            {editSpeakerError && <div className="adm-alert">{editSpeakerError}</div>}

            <label className="adm-field">
              <span>Guest Name *</span>
              <input
                type="text"
                required
                placeholder="e.g. Fadil Hudawi"
                value={editingSpeaker.name}
                onChange={(e) =>
                  setEditingSpeaker((prev) => ({ ...prev, name: e.target.value }))
                }
              />
            </label>

            <label className="adm-field">
              <span>Role / Bio (optional)</span>
              <input
                type="text"
                placeholder="e.g. Author & Historian"
                value={editingSpeaker.role}
                onChange={(e) =>
                  setEditingSpeaker((prev) => ({ ...prev, role: e.target.value }))
                }
              />
            </label>

            <div className="adm-field">
              <span>Circle Color</span>
              <div className="adm-swatches">
                {SPEAKER_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    className={`adm-swatch ${editingSpeaker.color === hex ? 'is-selected' : ''}`}
                    style={{ background: hex }}
                    aria-label={`Select color ${hex}`}
                    onClick={() =>
                      setEditingSpeaker((prev) => ({ ...prev, color: hex }))
                    }
                  />
                ))}
              </div>
            </div>

            <label className="adm-field">
              <span>Change Photo (optional)</span>
              <input type="file" accept="image/*" onChange={handleEditPhotoSelect} />
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#475569', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={editAutoRemoveBg}
                onChange={(e) => handleToggleEditRemoveBg(e.target.checked)}
              />
              <span>Auto-remove white background (best with transparent PNGs)</span>
            </label>

            <div className="adm-modal-actions">
              <button
                type="button"
                className="adm-btn-ghost"
                disabled={savingEditSpeaker}
                onClick={() => setEditingSpeaker(null)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="adm-btn-primary"
                disabled={savingEditSpeaker}
              >
                {savingEditSpeaker ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
      {editingTeam && (
        <div
          className="adm-modal-backdrop"
          onClick={() => {
            if (!savingEditTeam) setEditingTeam(null);
          }}
        >
          <form
            className="adm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-team-title"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveEditTeamMember}
          >
            <div className="adm-modal-head">
              <h2 id="edit-team-title">Edit Team Member</h2>
              <button
                type="button"
                className="adm-modal-close"
                aria-label="Close edit dialog"
                disabled={savingEditTeam}
                onClick={() => setEditingTeam(null)}
              >
                ×
              </button>
            </div>

            {(editingTeam.newPhoto || editingTeam.photo) && (
              <div className="adm-speaker-preview">
                <div
                  className="adm-speaker-circle"
                  style={{ background: editingTeam.color || '#51BF9E' }}
                >
                  <img
                    src={editingTeam.newPhoto || editingTeam.photo}
                    alt={editingTeam.name || 'Team member'}
                  />
                </div>
                <span>{editingTeam.name || 'Team member'}</span>
              </div>
            )}

            {editTeamError && <div className="adm-alert">{editTeamError}</div>}

            <label className="adm-field">
              <span>Member Name *</span>
              <input
                type="text"
                required
                placeholder="e.g. Fadil Hudawi"
                value={editingTeam.name}
                onChange={(e) =>
                  setEditingTeam((prev) => ({ ...prev, name: e.target.value }))
                }
              />
            </label>

            <label className="adm-field">
              <span>Role / Designation (optional)</span>
              <input
                type="text"
                placeholder="e.g. Festival Coordinator"
                value={editingTeam.role}
                onChange={(e) =>
                  setEditingTeam((prev) => ({ ...prev, role: e.target.value }))
                }
              />
            </label>

            <div className="adm-field">
              <span>Circle Color</span>
              <div className="adm-swatches">
                {SPEAKER_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    className={`adm-swatch ${editingTeam.color === hex ? 'is-selected' : ''}`}
                    style={{ background: hex }}
                    aria-label={`Select color ${hex}`}
                    onClick={() =>
                      setEditingTeam((prev) => ({ ...prev, color: hex }))
                    }
                  />
                ))}
              </div>
            </div>

            <label className="adm-field">
              <span>Change Photo (optional)</span>
              <input type="file" accept="image/*" onChange={handleEditTeamPhotoSelect} />
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#475569', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={editTeamAutoRemoveBg}
                onChange={(e) => handleToggleEditTeamRemoveBg(e.target.checked)}
              />
              <span>Auto-remove white background (best with transparent PNGs)</span>
            </label>

            <div className="adm-modal-actions">
              <button
                type="button"
                className="adm-btn-ghost"
                disabled={savingEditTeam}
                onClick={() => setEditingTeam(null)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="adm-btn-primary"
                disabled={savingEditTeam}
              >
                {savingEditTeam ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
