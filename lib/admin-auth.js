import { cookies } from 'next/headers';
import { createHmac, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';

import { doc, getDoc, setDoc } from 'firebase/firestore';
import { cachedFetch, invalidateCache } from './cache';
import { getDb, isFirebaseConfigured } from './firebase';

export const ADMIN_COOKIE = 'mfl_admin_session';
const CREDENTIAL_FILE = path.join(process.cwd(), 'data', 'admin-credentials.json');
const ADMIN_CONFIG_COLLECTION = 'admin_config';
const ADMIN_CONFIG_DOC = 'credentials';
const SESSION_LIFETIME = 60 * 60 * 24 * 7;
const scrypt = promisify(scryptCallback);

async function readCredential() {
  return cachedFetch(
    'admin_credential',
    async () => {
      if (isFirebaseConfigured()) {
        try {
          const snap = await getDoc(doc(getDb(), ADMIN_CONFIG_COLLECTION, ADMIN_CONFIG_DOC));
          if (snap.exists()) {
            const credential = snap.data();
            if (typeof credential?.salt === 'string' && typeof credential?.hash === 'string') {
              return { salt: credential.salt, hash: credential.hash };
            }
          }
        } catch {
          // Fall back to ADMIN_PASSWORD if Firestore rules block admin_config
        }
        return null;
      }
      try {
        const credential = JSON.parse(await fs.readFile(CREDENTIAL_FILE, 'utf8'));
        if (typeof credential.salt === 'string' && typeof credential.hash === 'string') return credential;
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
      return null;
    },
    10 * 60_000,
    60 * 60_000
  );
}

export function warmAdminCredential() {
  return readCredential().catch(() => null);
}

async function credentialKey() {
  const stored = await readCredential();
  return stored ? stored.hash : process.env.ADMIN_PASSWORD || '';
}

export async function hasAdminPassword() {
  return Boolean(await credentialKey());
}

export async function verifyAdminPassword(password) {
  if (typeof password !== 'string' || !password) return false;
  const stored = await readCredential();
  if (stored) {
    const expected = Buffer.from(stored.hash, 'hex');
    const actual = await scrypt(password, stored.salt, expected.length);
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  }
  const initial = process.env.ADMIN_PASSWORD || '';
  if (!initial) return false;
  const actual = Buffer.from(password);
  const expected = Buffer.from(initial);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function canChangeAdminPassword() {
  return isFirebaseConfigured() || !process.env.VERCEL;
}

export async function changeAdminPassword(password) {
  if (!canChangeAdminPassword()) {
    throw new Error('VERCEL_ENV_MANAGED');
  }
  const salt = randomBytes(32).toString('hex');
  const hash = (await scrypt(password, salt, 64)).toString('hex');
  if (isFirebaseConfigured()) {
    await setDoc(doc(getDb(), ADMIN_CONFIG_COLLECTION, ADMIN_CONFIG_DOC), {
      salt,
      hash,
      updatedAt: new Date().toISOString(),
    });
    invalidateCache('admin_credential');
    return;
  }
  await fs.mkdir(path.dirname(CREDENTIAL_FILE), { recursive: true });
  const temporary = `${CREDENTIAL_FILE}.${randomBytes(8).toString('hex')}.tmp`;
  await fs.writeFile(temporary, JSON.stringify({ salt, hash }), { mode: 0o600 });
  await fs.rename(temporary, CREDENTIAL_FILE);
  invalidateCache('admin_credential');
}

async function sessionSignature(payload) {
  return createHmac('sha256', await credentialKey()).update(payload).digest('hex');
}

export async function createAdminSession() {
  const payload = `${Math.floor(Date.now() / 1000)}.${randomBytes(16).toString('hex')}`;
  return `${payload}.${await sessionSignature(payload)}`;
}

export async function isAdminAuthenticated() {
  const store = await cookies();
  const token = store.get(ADMIN_COOKIE)?.value;
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 3 || !/^[a-f0-9]{32}$/.test(parts[1]) || !/^[a-f0-9]{64}$/.test(parts[2])) return false;
  const issuedAt = Number(parts[0]);
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isSafeInteger(issuedAt) || issuedAt > now || now - issuedAt > SESSION_LIFETIME) return false;
  if (!(await hasAdminPassword())) return false;
  const expected = Buffer.from(await sessionSignature(`${parts[0]}.${parts[1]}`), 'hex');
  const received = Buffer.from(parts[2], 'hex');
  return timingSafeEqual(received, expected);
}
