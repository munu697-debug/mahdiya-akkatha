import { NextResponse } from 'next/server';
import { isAdminAuthenticated } from '../../../lib/admin-auth';
import { invalidateCache } from '../../../lib/cache';
import { readPaymentSettings, savePaymentSettings } from '../../../lib/payment-settings';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const fresh = searchParams.get('fresh') === '1';
  if (fresh) {
    invalidateCache('payment_settings');
  }
  const settings = await readPaymentSettings();
  return NextResponse.json(
    settings,
    fresh
      ? { headers: { 'Cache-Control': 'no-store' } }
      : { headers: { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60' } }
  );
}

export async function PUT(request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const upiId = String(body.upiId ?? '').trim();
    const payeeName = String(body.payeeName ?? '').trim();
    const qrNote = String(body.qrNote ?? '').trim();

    if (upiId && !/^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9.-]{2,}$/.test(upiId)) {
      return NextResponse.json(
        { error: 'Please enter a valid UPI ID (e.g. name@okaxis).' },
        { status: 400 }
      );
    }

    const saved = await savePaymentSettings({ upiId, payeeName, qrNote });
    return NextResponse.json(saved);
  } catch {
    return NextResponse.json({ error: 'Failed to save payment settings.' }, { status: 500 });
  }
}
