import { NextResponse } from 'next/server';
import { isAdminAuthenticated } from '../../../lib/admin-auth';
import { isB2Configured, uploadDataUrlToB2 } from '../../../lib/b2';
import { invalidateCache } from '../../../lib/cache';
import { createTeamMember, readTeam, reorderTeam, TEAM_COLORS } from '../../../lib/team';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const fresh = searchParams.get('fresh') === '1';
  if (fresh) {
    invalidateCache('team');
  }
  const team = await readTeam();
  return NextResponse.json(
    { team },
    fresh
      ? { headers: { 'Cache-Control': 'no-store' } }
      : { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } }
  );
}

export async function POST(request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const name = String(body.name ?? '').trim();
    const role = String(body.role ?? '').trim();
    const photo = String(body.photo ?? '').trim();
    const colorInput = String(body.color ?? '').trim();

    if (!name || !photo) {
      return NextResponse.json(
        { error: 'Member name and photo are required.' },
        { status: 400 }
      );
    }

    const items = await readTeam();
    const maxOrder = items.reduce(
      (max, item, idx) => Math.max(max, typeof item.order === 'number' ? item.order : idx),
      -1
    );
    const color =
      /^#[0-9A-Fa-f]{6}$/.test(colorInput)
        ? colorInput
        : TEAM_COLORS[items.length % TEAM_COLORS.length];

    const photoUrl = isB2Configured()
      ? (await uploadDataUrlToB2(photo, 'team')).url
      : photo;

    const record = {
      id: `TEAM-${Date.now().toString(36).toUpperCase()}`,
      name,
      role: role || null,
      photo: photoUrl,
      color,
      order: maxOrder + 1,
      createdAt: new Date().toISOString(),
    };

    await createTeamMember(record);

    return NextResponse.json({ member: record }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Failed to add team member.' }, { status: 500 });
  }
}

export async function PATCH(request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const orderedIds = Array.isArray(body.orderedIds)
      ? body.orderedIds.map((id) => String(id).trim()).filter(Boolean)
      : [];

    if (orderedIds.length === 0) {
      return NextResponse.json(
        { error: 'orderedIds array is required.' },
        { status: 400 }
      );
    }

    const team = await reorderTeam(orderedIds);
    return NextResponse.json({ team });
  } catch {
    return NextResponse.json({ error: 'Failed to reorder team members.' }, { status: 500 });
  }
}
