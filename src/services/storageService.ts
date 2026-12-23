// ============================================================================
// NTRIP PRO — MEGA RELEASE 11 · SECTION 09
// Supabase Storage Helper (Public Media & Private Documents)
// Enforces bucket separation, tenant-scoped paths, MIME & size validation,
// and short-lived signed URLs for private documents.
// ============================================================================

export const PUBLIC_MEDIA_BUCKET = 'ntrip-public-media' as const;
export const PRIVATE_DOCS_BUCKET = 'ntrip-private-docs' as const;

export type StorageBucketName = typeof PUBLIC_MEDIA_BUCKET | typeof PRIVATE_DOCS_BUCKET;

export type MediaAssetPurpose =
  | 'BUSINESS_LOGO'
  | 'SERVICE_PHOTO'
  | 'CUSTOMER_AVATAR'
  | 'PARTNER_DOCUMENT'
  | 'BOOKING_VOUCHER'
  | 'INVOICE_RECEIPT'
  | 'SUPPORTING_DOCUMENT';

const PRIVATE_PURPOSES = new Set<MediaAssetPurpose>([
  'PARTNER_DOCUMENT',
  'BOOKING_VOUCHER',
  'INVOICE_RECEIPT',
  'SUPPORTING_DOCUMENT',
]);

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export const MAX_PUBLIC_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_PRIVATE_DOC_BYTES = 10 * 1024 * 1024; // 10 MB

export function resolveBucketForPurpose(purpose: MediaAssetPurpose): StorageBucketName {
  return PRIVATE_PURPOSES.has(purpose) ? PRIVATE_DOCS_BUCKET : PUBLIC_MEDIA_BUCKET;
}

export function sanitizeStorageSegment(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/\.{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function buildTenantStoragePath(params: {
  tenantId: string;
  purpose: MediaAssetPurpose;
  filename: string;
  entityId?: string;
}): string {
  const safeTenant = sanitizeStorageSegment(params.tenantId);
  const safePurpose = sanitizeStorageSegment(params.purpose);
  const safeName = sanitizeStorageSegment(params.filename) || 'file';
  if (!safeTenant) {
    throw new Error('Tenant ID is required for scoped storage paths.');
  }
  const safeEntity = params.entityId ? `${sanitizeStorageSegment(params.entityId)}/` : '';
  return `${safeTenant}/${safePurpose}/${safeEntity}${Date.now().toString(36)}-${safeName}`;
}

export interface FileValidationResult {
  ok: boolean;
  error?: string;
  bucket: StorageBucketName;
}

export function validateUploadFile(params: {
  purpose: MediaAssetPurpose;
  mimeType: string;
  sizeBytes: number;
}): FileValidationResult {
  const bucket = resolveBucketForPurpose(params.purpose);
  const normalizedMime = params.mimeType.trim().toLowerCase();

  if (params.sizeBytes <= 0) {
    return { ok: false, bucket, error: 'File must not be empty.' };
  }

  if (bucket === PUBLIC_MEDIA_BUCKET) {
    if (!ALLOWED_IMAGE_MIMES.has(normalizedMime)) {
      return {
        ok: false,
        bucket,
        error: 'Public media supports JPEG, PNG, or WebP images only.',
      };
    }
    if (params.sizeBytes > MAX_PUBLIC_IMAGE_BYTES) {
      return { ok: false, bucket, error: 'Public image must be 5 MB or smaller.' };
    }
  } else {
    if (!ALLOWED_DOC_MIMES.has(normalizedMime)) {
      return {
        ok: false,
        bucket,
        error: 'Private documents support PDF, JPEG, PNG, or WebP files only.',
      };
    }
    if (params.sizeBytes > MAX_PRIVATE_DOC_BYTES) {
      return { ok: false, bucket, error: 'Private document must be 10 MB or smaller.' };
    }
  }

  return { ok: true, bucket };
}

export async function createPrivateSignedUrl(params: {
  supabaseUrl: string;
  anonKey: string;
  accessToken: string;
  objectPath: string;
  expiresInSeconds?: number;
  fetchImpl?: typeof fetch;
}): Promise<string> {
  if (params.anonKey.trim().startsWith('sb_secret_')) {
    throw new Error('Refusing to call Supabase Storage from browser helper with a secret server key.');
  }
  if (
    params.accessToken.trim().startsWith('sb_publishable_') ||
    params.accessToken.trim().startsWith('sb_secret_')
  ) {
    throw new Error('Storage signed URL requests require a verified user JWT access token, not an API key.');
  }
  const expiresIn = Math.min(Math.max(params.expiresInSeconds ?? 300, 60), 900);
  const cleanBase = params.supabaseUrl.replace(/\/+$/, '');
  const safePath = params.objectPath
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  const fetcher = params.fetchImpl ?? fetch;

  const response = await fetcher(
    `${cleanBase}/storage/v1/object/sign/${PRIVATE_DOCS_BUCKET}/${safePath}`,
    {
      method: 'POST',
      headers: {
        apikey: params.anonKey,
        Authorization: `Bearer ${params.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ expiresIn }),
    }
  );
  if (!response.ok) {
    throw new Error(`Unable to generate signed URL (HTTP ${response.status}).`);
  }
  const data = (await response.json()) as { signedURL?: string; signedUrl?: string };
  const relative = data.signedURL ?? data.signedUrl;
  if (!relative) {
    throw new Error('Storage service returned no signed URL.');
  }
  return relative.startsWith('http') ? relative : `${cleanBase}/storage/v1${relative}`;
}
