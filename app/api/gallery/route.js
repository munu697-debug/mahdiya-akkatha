import { NextResponse } from 'next/server';
import { isAdminAuthenticated } from '../../../lib/admin-auth';
import { isB2Configured, uploadDataUrlToB2 } from '../../../lib/b2';
import { invalidateCache } from '../../../lib/cache';
import { createGalleryPhoto, readGallery } from '../../../lib/gallery';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const fresh = searchParams.get('fresh') === '1';
  if (fresh) {
    invalidateCache('gallery');
  }
  const photos = await readGallery();
  return NextResponse.json(
    { photos },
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
    const title = String(body.title ?? '').trim();
    const image = String(body.image ?? '').trim();

    if (!image) {
      return NextResponse.json(
        { error: 'Please upload a photo.' },
        { status: 400 }
      );
    }

    const imageUrl = isB2Configured()
      ? (await uploadDataUrlToB2(image, 'gallery')).url
      : image;

    const record = {
      id: `GAL-${Date.now().toString(36).toUpperCase()}`,
      title: title || 'Festival Moment',
      image: imageUrl,
      createdAt: new Date().toISOString(),
    };

    await createGalleryPhoto(record);

    return NextResponse.json({ photo: record }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Failed to add photo.' }, { status: 500 });
  }
}
