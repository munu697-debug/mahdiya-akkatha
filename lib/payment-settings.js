import { promises as fs } from 'fs';
import path from 'path';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { cachedFetch, invalidateCache } from './cache';
import { getDb, isFirebaseConfigured } from './firebase';

const DATA_DIR = path.join(process.cwd(), 'data');
const SETTINGS_FILE = path.join(DATA_DIR, 'payment-settings.json');
const COLLECTION = 'payment_settings';
const DOC_ID = 'default';

function getEnvDefaults() {
  return {
    upiId: (process.env.NEXT_PUBLIC_UPI_ID || '').trim(),
    payeeName: (process.env.NEXT_PUBLIC_UPI_NAME || 'Mahdiyyah Festival').trim(),
    qrNote: (process.env.NEXT_PUBLIC_UPI_NOTE || 'Mahdiyyah Festival Pass').trim(),
  };
}

async function readLocalSettings() {
  try {
    const raw = await fs.readFile(SETTINGS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export async function readPaymentSettings() {
  return cachedFetch('payment_settings', async () => {
    const defaults = getEnvDefaults();
    if (isFirebaseConfigured()) {
      try {
        const snap = await getDoc(doc(getDb(), COLLECTION, DOC_ID));
        if (snap.exists()) {
          const data = snap.data() || {};
          return {
            upiId: String(data.upiId ?? defaults.upiId).trim(),
            payeeName: String(data.payeeName ?? defaults.payeeName).trim() || 'Mahdiyyah Festival',
            qrNote: String(data.qrNote ?? defaults.qrNote).trim() || 'Mahdiyyah Festival Pass',
          };
        }
      } catch {
        // Fall back to env defaults if Firestore rules block payment_settings
      }
      return defaults;
    }

    const local = await readLocalSettings();
    if (!local) return defaults;
    return {
      upiId: String(local.upiId ?? defaults.upiId).trim(),
      payeeName: String(local.payeeName ?? defaults.payeeName).trim() || 'Mahdiyyah Festival',
      qrNote: String(local.qrNote ?? defaults.qrNote).trim() || 'Mahdiyyah Festival Pass',
    };
  });
}

export async function savePaymentSettings({ upiId, payeeName, qrNote }) {
  const clean = {
    upiId: String(upiId ?? '').trim(),
    payeeName: String(payeeName ?? '').trim() || 'Mahdiyyah Festival',
    qrNote: String(qrNote ?? '').trim() || 'Mahdiyyah Festival Pass',
    updatedAt: new Date().toISOString(),
  };

  if (isFirebaseConfigured()) {
    await setDoc(doc(getDb(), COLLECTION, DOC_ID), clean);
    invalidateCache('payment_settings');
    return clean;
  }

  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(SETTINGS_FILE, JSON.stringify(clean, null, 2), 'utf8');
  invalidateCache('payment_settings');
  return clean;
}
