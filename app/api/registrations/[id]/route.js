import { NextResponse } from 'next/server';
import { isAdminAuthenticated } from '../../../../lib/admin-auth';
import { removeRegistration, updateRegistrationStatus } from '../../../../lib/registrations';

const VALID_STATUSES = new Set(['confirmed', 'pending', 'cancelled']);

export async function PATCH(request, context) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const { id } = await context.params;
  const body = await request.json();
  if (!VALID_STATUSES.has(body.status)) {
    return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
  }

  const updated = await updateRegistrationStatus(id, body.status);
  if (!updated) {
    return NextResponse.json({ error: 'Registration not found' }, { status: 404 });
  }
  return NextResponse.json({ registration: updated });
}

export async function DELETE(_request, context) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const { id } = await context.params;
  const deleted = await removeRegistration(id);
  if (!deleted) {
    return NextResponse.json({ error: 'Registration not found' }, { status: 404 });
  }

  return NextResponse.json({ deleted: id });
}
