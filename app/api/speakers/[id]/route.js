import { NextResponse } from 'next/server';
import { isAdminAuthenticated } from '../../../../lib/admin-auth';
import { isB2Configured, uploadDataUrlToB2 } from '../../../../lib/b2';
import { removeSpeaker, updateSpeaker } from '../../../../lib/speakers';

export async function PATCH(request, context) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const body = await request.json();
    const name = String(body.name ?? '').trim();
    const role = String(body.role ?? '').trim();
    const colorInput = String(body.color ?? '').trim();
    const photoInput = String(body.photo ?? '').trim();

    if (!name) {
      return NextResponse.json(
        { error: 'Speaker name is required.' },
        { status: 400 }
      );
    }

    const color = /^#[0-9A-Fa-f]{6}$/.test(colorInput) ? colorInput : undefined;
    const photo = photoInput
      ? isB2Configured() && photoInput.startsWith('data:image/')
        ? (await uploadDataUrlToB2(photoInput, 'speakers')).url
        : photoInput
      : undefined;

    const updated = await updateSpeaker(id, {
      name,
      role: role || null,
      color,
      photo,
    });

    if (!updated) {
      return NextResponse.json({ error: 'Speaker not found' }, { status: 404 });
    }

    return NextResponse.json({ speaker: updated });
  } catch {
    return NextResponse.json({ error: 'Failed to update speaker.' }, { status: 500 });
  }
}

export async function DELETE(_request, context) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await context.params;
  const deleted = await removeSpeaker(id);
  if (!deleted) {
    return NextResponse.json({ error: 'Speaker not found' }, { status: 404 });
  }

  return NextResponse.json({ deleted: id });
}
