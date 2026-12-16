import { NextResponse } from 'next/server';
import { isAdminAuthenticated } from '../../../../lib/admin-auth';
import { removeSpeaker } from '../../../../lib/speakers';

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
