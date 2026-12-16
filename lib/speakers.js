import { promises as fs } from 'fs';
import path from 'path';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  setDoc,
} from 'firebase/firestore';
import { getDb, isFirebaseConfigured } from './firebase';
import { cachedFetch, invalidateCache } from './cache';
import { deleteFromB2ByUrl } from './b2';

const DATA_DIR = path.join(process.cwd(), 'data');
const SPEAKERS_FILE = path.join(DATA_DIR, 'speakers.json');
const COLLECTION = 'speakers';

export const SPEAKER_COLORS = [
  '#51BF9E',
  '#EE343E',
  '#E2A926',
  '#2F64B0',
  '#EE343E',
  '#5A2E8E',
];

async function ensureSpeakersFile() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    await fs.access(SPEAKERS_FILE);
  } catch {
    await fs.writeFile(SPEAKERS_FILE, '[]', 'utf8');
  }
}

async function readLocalSpeakers() {
  await ensureSpeakersFile();
  const raw = await fs.readFile(SPEAKERS_FILE, 'utf8');
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeLocalSpeakers(items) {
  await ensureSpeakersFile();
  await fs.writeFile(SPEAKERS_FILE, JSON.stringify(items, null, 2), 'utf8');
}

export async function readSpeakers() {
  return cachedFetch('speakers', async () => {
    if (isFirebaseConfigured()) {
      const db = getDb();
      const q = query(collection(db, COLLECTION), orderBy('createdAt', 'asc'));
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    }
    return readLocalSpeakers();
  });
}

export async function createSpeaker(record) {
  if (isFirebaseConfigured()) {
    const db = getDb();
    await setDoc(doc(db, COLLECTION, record.id), record);
    invalidateCache('speakers');
    return record;
  }
  const items = await readLocalSpeakers();
  items.push(record);
  await writeLocalSpeakers(items);
  invalidateCache('speakers');
  return record;
}

export async function removeSpeaker(id) {
  if (isFirebaseConfigured()) {
    const db = getDb();
    const ref = doc(db, COLLECTION, id);
    const snap = await getDoc(ref);
    if (!snap.exists()) return false;
    const data = snap.data();
    await deleteDoc(ref);
    invalidateCache('speakers');
    if (data?.photo) {
      await deleteFromB2ByUrl(data.photo).catch(() => {});
    }
    return true;
  }
  const items = await readLocalSpeakers();
  const target = items.find((item) => item.id === id);
  if (!target) return false;
  const next = items.filter((item) => item.id !== id);
  await writeLocalSpeakers(next);
  invalidateCache('speakers');
  if (target.photo) {
    await deleteFromB2ByUrl(target.photo).catch(() => {});
  }
  return true;
}
