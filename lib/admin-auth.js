import { cookies } from 'next/headers';

export const ADMIN_COOKIE = 'mfl_admin_session';

export function getAdminPassword() {
  return process.env.ADMIN_PASSWORD || 'mahdiyaa2026';
}

export async function isAdminAuthenticated() {
  const store = await cookies();
  const token = store.get(ADMIN_COOKIE)?.value;
  return Boolean(token && token === getAdminPassword());
}
