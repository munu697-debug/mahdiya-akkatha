import { NextResponse } from 'next/server';
import { isAdminAuthenticated } from '../../../../lib/admin-auth';
import { removeRegistration, updateRegistration } from '../../../../lib/registrations';

const VALID_STATUSES = new Set(['confirmed', 'pending', 'cancelled']);
const VALID_PAYMENT_STATUSES = new Set(['paid', 'verified', 'unpaid']);

export async function PATCH(request, context) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const { id } = await context.params;
  const body = await request.json();
  const updates = {};

  if (body.status !== undefined) {
    if (!VALID_STATUSES.has(body.status)) {
      return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
    }
    updates.status = body.status;
  }

  if (body.paymentStatus !== undefined) {
    if (!VALID_PAYMENT_STATUSES.has(body.paymentStatus)) {
      return NextResponse.json({ error: 'Invalid payment status' }, { status: 400 });
    }
    updates.paymentStatus = body.paymentStatus;
    updates.paidAt = body.paymentStatus === 'unpaid' ? null : new Date().toISOString();
  }

  if (body.arrived !== undefined) {
    if (typeof body.arrived !== 'boolean') {
      return NextResponse.json({ error: 'Invalid arrived flag' }, { status: 400 });
    }
    updates.arrived = body.arrived;
    updates.arrivedAt = body.arrived ? new Date().toISOString() : null;
  }

  if (body.giftGiven !== undefined) {
    if (typeof body.giftGiven !== 'boolean') {
      return NextResponse.json({ error: 'Invalid giftGiven flag' }, { status: 400 });
    }
    updates.giftGiven = body.giftGiven;
    updates.giftGivenAt = body.giftGiven ? new Date().toISOString() : null;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: 'No valid fields to update' }, { status: 400 });
  }

  const updated = await updateRegistration(id, updates);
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
