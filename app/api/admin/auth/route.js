import { NextResponse } from 'next/server';
import { ADMIN_COOKIE, getAdminPassword, isAdminAuthenticated } from '../../../../lib/admin-auth';

export async function GET() {
  const authenticated = await isAdminAuthenticated();
  return NextResponse.json({ authenticated });
}

export async function POST(request) {
  try {
    const { password } = await request.json();
    if (!password || password !== getAdminPassword()) {
      return NextResponse.json({ error: 'Invalid admin password.' }, { status: 401 });
    }
    const response = NextResponse.json({ authenticated: true });
    response.cookies.set(ADMIN_COOKIE, getAdminPassword(), {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    });
    return response;
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }
}

export async function DELETE() {
  const response = NextResponse.json({ authenticated: false });
  response.cookies.delete(ADMIN_COOKIE);
  return response;
}
