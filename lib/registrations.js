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
  updateDoc,
} from 'firebase/firestore';
import { getDb, isFirebaseConfigured } from './firebase';
import { cachedFetch, invalidateCache } from './cache';

const DATA_DIR = path.join(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'registrations.json');
const COLLECTION = 'registrations';

export const PASS_CATALOG = {
  delegate: { id: 'delegate', name: 'Delegate Pass', price: 159, priceLabel: '₹159' },
  premium: { id: 'premium', name: 'Premium Pass', price: 349, priceLabel: '₹349' },
  group: { id: 'group', name: 'Group Pass', price: 3499, priceLabel: '₹3499' },
};

async function ensureFile() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    await fs.access(DATA_FILE);
  } catch {
    await fs.writeFile(DATA_FILE, '[]', 'utf8');
  }
}

async function readLocalRegistrations() {
  await ensureFile();
  const raw = await fs.readFile(DATA_FILE, 'utf8');
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeLocalRegistrations(items) {
  await ensureFile();
  await fs.writeFile(DATA_FILE, JSON.stringify(items, null, 2), 'utf8');
}

export async function readRegistrations() {
  return cachedFetch('registrations', async () => {
    if (isFirebaseConfigured()) {
      const db = getDb();
      const q = query(collection(db, COLLECTION), orderBy('createdAt', 'desc'));
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    }
    return readLocalRegistrations();
  });
}

export async function createRegistration(record) {
  if (isFirebaseConfigured()) {
    const db = getDb();
    await setDoc(doc(db, COLLECTION, record.id), record);
    invalidateCache('registrations');
    return record;
  }
  const items = await readLocalRegistrations();
  items.unshift(record);
  await writeLocalRegistrations(items);
  invalidateCache('registrations');
  return record;
}

export async function updateRegistration(id, updates) {
  if (isFirebaseConfigured()) {
    const db = getDb();
    const ref = doc(db, COLLECTION, id);
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    await updateDoc(ref, updates);
    invalidateCache('registrations');
    return { id: snap.id, ...snap.data(), ...updates };
  }
  const items = await readLocalRegistrations();
  const idx = items.findIndex((item) => item.id === id);
  if (idx === -1) return null;
  items[idx] = { ...items[idx], ...updates };
  await writeLocalRegistrations(items);
  invalidateCache('registrations');
  return items[idx];
}

export async function updateRegistrationStatus(id, status) {
  return updateRegistration(id, { status });
}

export async function removeRegistration(id) {
  if (isFirebaseConfigured()) {
    const db = getDb();
    const ref = doc(db, COLLECTION, id);
    const snap = await getDoc(ref);
    if (!snap.exists()) return false;
    await deleteDoc(ref);
    invalidateCache('registrations');
    return true;
  }
  const items = await readLocalRegistrations();
  const next = items.filter((item) => item.id !== id);
  if (next.length === items.length) return false;
  await writeLocalRegistrations(next);
  invalidateCache('registrations');
  return true;
}
