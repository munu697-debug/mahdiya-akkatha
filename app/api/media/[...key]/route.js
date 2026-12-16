import { NextResponse } from 'next/server';
import { getFromB2, isB2Configured } from '../../../../lib/b2';

export async function GET(_request, context) {
  if (!isB2Configured()) {
    return NextResponse.json({ error: 'Storage not configured' }, { status: 503 });
  }

  const { key: segments } = await context.params;
  const key = Array.isArray(segments) ? segments.join('/') : '';
  if (!key || key.includes('..')) {
    return NextResponse.json({ error: 'Invalid media key' }, { status: 400 });
  }

  try {
    const obj = await getFromB2(key);
    const bytes = await obj.Body.transformToByteArray();
    return new NextResponse(bytes, {
      status: 200,
      headers: {
        'Content-Type': obj.ContentType || 'application/octet-stream',
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  } catch {
    return NextResponse.json({ error: 'Media not found' }, { status: 404 });
  }
}
