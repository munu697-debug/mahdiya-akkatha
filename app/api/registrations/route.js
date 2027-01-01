import { NextResponse } from 'next/server';
import { isAdminAuthenticated } from '../../../lib/admin-auth';
import { invalidateCache } from '../../../lib/cache';
import { createRegistration, PASS_CATALOG, readRegistrations } from '../../../lib/registrations';
import { readWorkshops } from '../../../lib/workshops';

const VALID_OCCUPATIONS = new Set([
  'Student',
  'Working Professional',
  'Business',
  'Others',
]);

export async function GET(request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const { searchParams } = new URL(request.url);
  if (searchParams.get('fresh') === '1') {
    invalidateCache('registrations');
  }
  const items = await readRegistrations();
  return NextResponse.json({ registrations: items });
}

export async function POST(request) {
  try {
    const body = await request.json();
    const passKey = PASS_CATALOG[body.passId] ? body.passId : 'delegate';
    const passInfo = PASS_CATALOG[passKey];

    const id = `MFL-${Date.now().toString(36).toUpperCase()}`;
    const transactionId = String(body.transactionId ?? '').trim();
    const paymentMeta = transactionId
      ? {
          paymentStatus: 'paid',
          paymentMethod: 'UPI QR',
          transactionId,
          paidAmount: passInfo.price,
          paidAt: new Date().toISOString(),
        }
      : {
          paymentStatus: 'unpaid',
          paymentMethod: null,
          transactionId: null,
          paidAmount: 0,
          paidAt: null,
        };
    let record;

    if (passInfo.id === 'group') {
      const institution = String(body.institution ?? '').trim();
      const place = String(body.place ?? '').trim();
      const coordinatorName = String(body.coordinatorName ?? '').trim();
      const number = String(body.number ?? '').trim();

      if (!institution || !place || !coordinatorName || !number) {
        return NextResponse.json(
          { error: 'Please fill in all required group details.' },
          { status: 400 }
        );
      }

      record = {
        id,
        passId: passInfo.id,
        passName: passInfo.name,
        passPrice: passInfo.price,
        name: coordinatorName,
        coordinatorName,
        place,
        number,
        age: null,
        email: null,
        occupation: 'Group (25 students)',
        institution,
        course: null,
        workshop: null,
        status: 'confirmed',
        arrived: false,
        arrivedAt: null,
        giftGiven: false,
        giftGivenAt: null,
        ...paymentMeta,
        createdAt: new Date().toISOString(),
      };
    } else {
      const name = String(body.name ?? '').trim();
      const place = String(body.place ?? '').trim();
      const number = String(body.number ?? '').trim();
      const age = String(body.age ?? '').trim();
      const email = String(body.email ?? '').trim();
      const occupation = String(body.occupation ?? '').trim();
      const institution = String(body.institution ?? '').trim();
      const course = String(body.course ?? '').trim();
      const workshop = String(body.workshop ?? '').trim();

      if (!name || !place || !number || !email || !occupation) {
        return NextResponse.json(
          { error: 'Please fill in all required fields.' },
          { status: 400 }
        );
      }
      if (!VALID_OCCUPATIONS.has(occupation)) {
        return NextResponse.json(
          { error: 'Please select a valid occupation.' },
          { status: 400 }
        );
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return NextResponse.json(
          { error: 'Please enter a valid email address.' },
          { status: 400 }
        );
      }
      if (passInfo.id === 'premium') {
        const availableWorkshops = await readWorkshops();
        if (!availableWorkshops.includes(workshop)) {
          return NextResponse.json(
            { error: 'Please select a workshop to attend.' },
            { status: 400 }
          );
        }
      }

      record = {
        id,
        passId: passInfo.id,
        passName: passInfo.name,
        passPrice: passInfo.price,
        name,
        place,
        number,
        age: age || null,
        email,
        occupation,
        institution: institution || null,
        course: course || null,
        workshop: passInfo.id === 'premium' ? workshop : null,
        status: 'confirmed',
        arrived: false,
        arrivedAt: null,
        giftGiven: false,
        giftGivenAt: null,
        ...paymentMeta,
        createdAt: new Date().toISOString(),
      };
    }

    await createRegistration(record);

    return NextResponse.json({ registration: record }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Failed to submit registration.' }, { status: 500 });
  }
}
