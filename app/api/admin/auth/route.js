import { NextResponse } from 'next/server';
import { ADMIN_COOKIE, canChangeAdminPassword, changeAdminPassword, createAdminSession, hasAdminPassword, isAdminAuthenticated, verifyAdminPassword, warmAdminCredential } from '../../../../lib/admin-auth';

export async function GET() {
  const authenticated = await isAdminAuthenticated();
  if (!authenticated) {
    void warmAdminCredential();
  }
  return NextResponse.json({ authenticated, canChangePassword: canChangeAdminPassword() });
}

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  try {
    const { password } = body || {};
    if (!(await hasAdminPassword())) {
      return NextResponse.json({ error: 'Admin login is not configured.' }, { status: 503 });
    }
    if (!(await verifyAdminPassword(password))) {
      return NextResponse.json({ error: 'Invalid admin password.' }, { status: 401 });
    }
    const response = NextResponse.json({ authenticated: true });
    response.cookies.set(ADMIN_COOKIE, await createAdminSession(), {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    });
    return response;
  } catch {
    return NextResponse.json({ error: 'Authentication service error.' }, { status: 500 });
  }
}

export async function PATCH(request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (!canChangeAdminPassword()) {
    return NextResponse.json(
      { error: 'On Vercel, update ADMIN_PASSWORD in Project Settings → Environment Variables.' },
      { status: 400 }
    );
  }
  try {
    const { currentPassword, newPassword } = await request.json();
    if (!(await verifyAdminPassword(currentPassword))) {
      return NextResponse.json({ error: 'Current password is incorrect.' }, { status: 400 });
    }
    if (typeof newPassword !== 'string' || newPassword.length < 12 || newPassword.length > 128) {
      return NextResponse.json({ error: 'Use a password of 12 to 128 characters.' }, { status: 400 });
    }
    if (newPassword === currentPassword) {
      return NextResponse.json({ error: 'Choose a different password.' }, { status: 400 });
    }
    await changeAdminPassword(newPassword);
    const response = NextResponse.json({ changed: true });
    response.cookies.delete(ADMIN_COOKIE);
    return response;
  } catch {
    return NextResponse.json({ error: 'Could not change the password.' }, { status: 500 });
  }
}

export async function DELETE() {
  const response = NextResponse.json({ authenticated: false });
  response.cookies.delete(ADMIN_COOKIE);
  return response;
}
