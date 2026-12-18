import { NextResponse } from 'next/server';
import { isAdminAuthenticated } from '../../../lib/admin-auth';
import { invalidateCache } from '../../../lib/cache';
import { readWorkshops, saveWorkshops } from '../../../lib/workshops';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  if (searchParams.get('fresh') === '1') {
    invalidateCache('workshops');
  }
  const workshops = await readWorkshops();
  return NextResponse.json(
    { workshops },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function PUT(request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const rawList = Array.isArray(body.workshops) ? body.workshops : [];
    const trimmed = rawList.map((w) => String(w ?? '').trim());

    if (trimmed.length === 0) {
      return NextResponse.json(
        { error: 'Please add at least one workshop.' },
        { status: 400 }
      );
    }

    if (trimmed.some((w) => !w)) {
      return NextResponse.json(
        { error: 'Workshop names cannot be empty.' },
        { status: 400 }
      );
    }

    const uniqueKeys = new Set(trimmed.map((w) => w.toLowerCase()));
    if (uniqueKeys.size !== trimmed.length) {
      return NextResponse.json(
        { error: 'Workshop names must be unique.' },
        { status: 400 }
      );
    }

    const workshops = await saveWorkshops(trimmed);
    return NextResponse.json({ workshops });
  } catch (err) {
    return NextResponse.json(
      { error: err?.message || 'Failed to save workshops.' },
      { status: 500 }
    );
  }
}
