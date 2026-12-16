import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';

const keyId = process.env.B2_KEY_ID;
const applicationKey = process.env.B2_APPLICATION_KEY;
const bucketName = process.env.B2_BUCKET_NAME;
const rawEndpoint = process.env.B2_S3_ENDPOINT || '';

function normalizeEndpoint(endpoint) {
  if (!endpoint) return '';
  return endpoint.startsWith('http://') || endpoint.startsWith('https://')
    ? endpoint.replace(/\/+$/, '')
    : `https://${endpoint.replace(/\/+$/, '')}`;
}

function extractRegion(endpoint) {
  const match = endpoint.match(/s3\.([a-z0-9-]+)\.backblazeb2\.com/i);
  return match ? match[1] : 'us-east-005';
}

export function isB2Configured() {
  return Boolean(keyId && applicationKey && bucketName && rawEndpoint);
}

let cachedClient = null;

function getS3Client() {
  if (!isB2Configured()) {
    throw new Error('Backblaze B2 is not configured in environment variables.');
  }
  if (!cachedClient) {
    const endpoint = normalizeEndpoint(rawEndpoint);
    cachedClient = new S3Client({
      endpoint,
      region: extractRegion(endpoint),
      credentials: {
        accessKeyId: keyId,
        secretAccessKey: applicationKey,
      },
      forcePathStyle: true,
    });
  }
  return cachedClient;
}

const MIME_TO_EXT = {
  'image/webp': 'webp',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
};

export function getB2PublicUrl(key) {
  return `/api/media/${key}`;
}

export async function getFromB2(key) {
  const client = getS3Client();
  return client.send(
    new GetObjectCommand({
      Bucket: bucketName,
      Key: key,
    })
  );
}

export async function uploadDataUrlToB2(dataUrl, keyPrefix) {
  if (!dataUrl || typeof dataUrl !== 'string') {
    throw new Error('Invalid image data.');
  }
  if (/^https?:\/\//i.test(dataUrl)) {
    return { url: dataUrl, key: null };
  }

  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    throw new Error('Unsupported image format.');
  }

  const contentType = match[1];
  const base64Data = match[2];
  const buffer = Buffer.from(base64Data, 'base64');
  const ext = MIME_TO_EXT[contentType] || 'bin';
  const unique = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const key = `${keyPrefix}/${unique}.${ext}`;

  const client = getS3Client();
  await client.send(
    new PutObjectCommand({
      Bucket: bucketName,
      Key: key,
      Body: buffer,
      ContentType: contentType,
    })
  );

  return {
    url: getB2PublicUrl(key),
    key,
  };
}

export async function deleteFromB2ByUrl(url) {
  if (!url || !isB2Configured()) return;
  let key = '';
  if (url.startsWith('/api/media/')) {
    key = url.slice('/api/media/'.length);
  } else {
    const prefix = `${normalizeEndpoint(rawEndpoint)}/${bucketName}/`;
    if (url.startsWith(prefix)) {
      key = url.slice(prefix.length);
    }
  }
  if (!key) return;

  const client = getS3Client();
  await client.send(
    new DeleteObjectCommand({
      Bucket: bucketName,
      Key: key,
    })
  );
}
