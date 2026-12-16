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
const GALLERY_FILE = path.join(DATA_DIR, 'gallery.json');
const COLLECTION = 'gallery';

async function ensureGalleryFile() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    await fs.access(GALLERY_FILE);
  } catch {
    await fs.writeFile(GALLERY_FILE, '[]', 'utf8');
  }
}

async function readLocalGallery() {
  await ensureGalleryFile();
  const raw = await fs.readFile(GALLERY_FILE, 'utf8');
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeLocalGallery(items) {
  await ensureGalleryFile();
  await fs.writeFile(GALLERY_FILE, JSON.stringify(items, null, 2), 'utf8');
}

export async function readGallery() {
  return cachedFetch('gallery', async () => {
    if (isFirebaseConfigured()) {
      const db = getDb();
      const q = query(collection(db, COLLECTION), orderBy('createdAt', 'desc'));
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    }
    return readLocalGallery();
  });
}

export async function createGalleryPhoto(record) {
  if (isFirebaseConfigured()) {
    const db = getDb();
    await setDoc(doc(db, COLLECTION, record.id), record);
    invalidateCache('gallery');
    return record;
  }
  const items = await readLocalGallery();
  items.unshift(record);
  await writeLocalGallery(items);
  invalidateCache('gallery');
  return record;
}

export async function removeGalleryPhoto(id) {
  if (isFirebaseConfigured()) {
    const db = getDb();
    const ref = doc(db, COLLECTION, id);
    const snap = await getDoc(ref);
    if (!snap.exists()) return false;
    const data = snap.data();
    await deleteDoc(ref);
    invalidateCache('gallery');
    if (data?.image) {
      await deleteFromB2ByUrl(data.image).catch(() => {});
    }
    return true;
  }
  const items = await readLocalGallery();
  const target = items.find((item) => item.id === id);
  if (!target) return false;
  const next = items.filter((item) => item.id !== id);
  await writeLocalGallery(next);
  invalidateCache('gallery');
  if (target.image) {
    await deleteFromB2ByUrl(target.image).catch(() => {});
  }
  return true;
}
