import { promises as fs } from 'fs';
import path from 'path';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { getDb, isFirebaseConfigured } from './firebase';
import { cachedFetch, invalidateCache } from './cache';

const DATA_DIR = path.join(process.cwd(), 'data');
const WORKSHOPS_FILE = path.join(DATA_DIR, 'workshops.json');
const SETTINGS_COLLECTION = 'settings';
const WORKSHOPS_DOC_ID = 'workshops';

export const DEFAULT_WORKSHOPS = ['Workshop 1', 'Workshop 2'];

function normalizeWorkshops(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const result = [];
  for (const item of list) {
    const name = String(item ?? '').trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(name);
  }
  return result;
}

async function ensureWorkshopsFile() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    await fs.access(WORKSHOPS_FILE);
  } catch {
    await fs.writeFile(WORKSHOPS_FILE, JSON.stringify(DEFAULT_WORKSHOPS, null, 2), 'utf8');
  }
}

async function readLocalWorkshops() {
  await ensureWorkshopsFile();
  const raw = await fs.readFile(WORKSHOPS_FILE, 'utf8');
  try {
    const parsed = JSON.parse(raw);
    const list = normalizeWorkshops(Array.isArray(parsed) ? parsed : parsed?.workshops);
    return list.length > 0 ? list : [...DEFAULT_WORKSHOPS];
  } catch {
    return [...DEFAULT_WORKSHOPS];
  }
}

async function writeLocalWorkshops(workshops) {
  await ensureWorkshopsFile();
  await fs.writeFile(WORKSHOPS_FILE, JSON.stringify(workshops, null, 2), 'utf8');
}

export async function readWorkshops() {
  return cachedFetch('workshops', async () => {
    if (isFirebaseConfigured()) {
      try {
        const db = getDb();
        const snap = await getDoc(doc(db, SETTINGS_COLLECTION, WORKSHOPS_DOC_ID));
        if (snap.exists()) {
          const list = normalizeWorkshops(snap.data()?.workshops);
          if (list.length > 0) return list;
        }
        return [...DEFAULT_WORKSHOPS];
      } catch {
        return readLocalWorkshops();
      }
    }
    return readLocalWorkshops();
  });
}

export async function saveWorkshops(workshopsInput) {
  const workshops = normalizeWorkshops(workshopsInput);
  if (workshops.length === 0) {
    throw new Error('At least one workshop is required.');
  }

  if (isFirebaseConfigured()) {
    try {
      const db = getDb();
      await setDoc(doc(db, SETTINGS_COLLECTION, WORKSHOPS_DOC_ID), {
        workshops,
        updatedAt: new Date().toISOString(),
      });
      invalidateCache('workshops');
      return workshops;
    } catch (err) {
      if (err?.code === 'permission-denied') {
        throw new Error(
          'Firestore blocked saving to the "settings" collection (PERMISSION_DENIED). Please allow read/write for "settings/workshops" in Firebase Console -> Firestore Database -> Rules.'
        );
      }
      throw err;
    }
  }

  await writeLocalWorkshops(workshops);
  invalidateCache('workshops');
  return workshops;
}
