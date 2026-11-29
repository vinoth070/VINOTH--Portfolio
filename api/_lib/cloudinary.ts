import crypto from 'node:crypto';
import { v2 as cloudinary } from 'cloudinary';

export const RESUME_CLOUDINARY_FOLDER = 'vinoth-portfolio/resumes';
export const MAX_RESUME_BYTES = 10 * 1024 * 1024; // 10 MB
export const MIN_RESUME_BYTES = 64;

export const CLOUDINARY_RESUME_PUBLIC_ID_RE =
  /^vinoth-portfolio\/resumes\/resume_\d{10,16}_[a-f0-9]{12,32}\.pdf$/;

const ALLOWED_PDF_MIMES = new Set([
  '',
  'application/pdf',
  'application/x-pdf',
  'application/acrobat',
  'application/vnd.pdf',
  'text/pdf',
  'text/x-pdf',
  'application/octet-stream',
]);

export interface CloudinaryServerConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

const CLOUD_NAME_RE = /^[a-z0-9_-]{2,80}$/i;

function cleanCloudinaryEnv(raw: string | undefined): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/^["']|["']$/g, '').trim();
}

function isPlaceholderValue(val: string): boolean {
  const lower = val.toLowerCase();
  return (
    !val ||
    lower.startsWith('your_') ||
    lower.startsWith('<') ||
    lower.includes('placeholder')
  );
}

function parseCloudinaryUrlFallback(): {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
} | null {
  const rawUrl = cleanCloudinaryEnv(process.env.CLOUDINARY_URL);
  if (!rawUrl || !rawUrl.toLowerCase().startsWith('cloudinary://')) return null;
  try {
    const parsed = new URL(rawUrl);
    const cloudName = decodeURIComponent(parsed.hostname || '').trim();
    const apiKey = decodeURIComponent(parsed.username || '').trim();
    const apiSecret = decodeURIComponent(parsed.password || '').trim();
    if (cloudName && apiKey && apiSecret) {
      return { cloudName, apiKey, apiSecret };
    }
  } catch {
    return null;
  }
  return null;
}

export function getCloudinaryServerConfig():
  | { ok: true; config: CloudinaryServerConfig }
  | { ok: false; missing: string[]; error: string } {
  let cloudName = cleanCloudinaryEnv(process.env.CLOUDINARY_CLOUD_NAME);
  let apiKey = cleanCloudinaryEnv(process.env.CLOUDINARY_API_KEY);
  let apiSecret = cleanCloudinaryEnv(process.env.CLOUDINARY_API_SECRET);

  if (!cloudName || !apiKey || !apiSecret) {
    const fallback = parseCloudinaryUrlFallback();
    if (fallback) {
      cloudName = cloudName || fallback.cloudName;
      apiKey = apiKey || fallback.apiKey;
      apiSecret = apiSecret || fallback.apiSecret;
    }
  }

  const missing: string[] = [];
  if (isPlaceholderValue(cloudName)) missing.push('CLOUDINARY_CLOUD_NAME');
  if (isPlaceholderValue(apiKey)) missing.push('CLOUDINARY_API_KEY');
  if (isPlaceholderValue(apiSecret)) missing.push('CLOUDINARY_API_SECRET');

  if (missing.length > 0) {
    return {
      ok: false,
      missing,
      error: `Cloudinary is not configured on the server. Missing environment variable(s): ${missing.join(', ')}.`,
    };
  }

  if (!CLOUD_NAME_RE.test(cloudName)) {
    return {
      ok: false,
      missing: [],
      error:
        'Invalid CLOUDINARY_CLOUD_NAME format in server environment variables. Use only your Cloudinary Cloud Name (not a full URL).',
    };
  }

  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });

  return {
    ok: true,
    config: { cloudName, apiKey, apiSecret },
  };
}

export function validateServerResumeUploadMeta(input: {
  fileName?: unknown;
  contentType?: unknown;
  sizeBytes?: unknown;
}): { valid: true; fileName: string; sizeBytes: number } | { valid: false; error: string } {
  if (typeof input.fileName !== 'string' || !input.fileName.trim()) {
    return { valid: false, error: 'A valid PDF fileName is required.' };
  }
  const fileName = input.fileName.trim();
  if (fileName.length > 160) {
    return { valid: false, error: 'File name must be 160 characters or fewer.' };
  }
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  if (ext !== 'pdf') {
    return { valid: false, error: 'Only .pdf files are allowed for resume uploads.' };
  }

  const mime =
    typeof input.contentType === 'string'
      ? input.contentType.trim().toLowerCase()
      : '';
  if (!ALLOWED_PDF_MIMES.has(mime)) {
    return {
      valid: false,
      error: `Unsupported MIME type "${input.contentType}". Only application/pdf files are allowed.`,
    };
  }

  const sizeBytes = Number(input.sizeBytes);
  if (
    !Number.isFinite(sizeBytes) ||
    !Number.isInteger(sizeBytes) ||
    sizeBytes < MIN_RESUME_BYTES
  ) {
    return {
      valid: false,
      error: 'Selected PDF file is empty or too small to be a valid PDF.',
    };
  }
  if (sizeBytes > MAX_RESUME_BYTES) {
    return {
      valid: false,
      error: 'Resume PDF exceeds the maximum allowed size of 10 MB.',
    };
  }

  return { valid: true, fileName, sizeBytes };
}

export function isValidCloudinaryResumePublicId(publicId: unknown): publicId is string {
  return (
    typeof publicId === 'string' &&
    CLOUDINARY_RESUME_PUBLIC_ID_RE.test(publicId.trim())
  );
}

export interface SignedCloudinaryUploadPayload {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  publicId: string;
  overwrite: 'false';
  resourceType: 'raw';
  uploadUrl: string;
}

/**
 * Generates a short-lived server-signed Cloudinary upload payload using `resource_type: 'raw'`
 * and a unique `.pdf` public_id. Never exposes `CLOUDINARY_API_SECRET`.
 */
export function createSignedResumeUploadParams(
  cfg: CloudinaryServerConfig
): SignedCloudinaryUploadPayload {
  const randomSuffix = crypto.randomBytes(8).toString('hex');
  const publicId = `${RESUME_CLOUDINARY_FOLDER}/resume_${Date.now()}_${randomSuffix}.pdf`;
  const timestamp = Math.floor(Date.now() / 1000);
  const overwrite: 'false' = 'false';

  const signature = cloudinary.utils.api_sign_request(
    {
      overwrite,
      public_id: publicId,
      timestamp,
    },
    cfg.apiSecret
  );

  return {
    cloudName: cfg.cloudName,
    apiKey: cfg.apiKey,
    timestamp,
    signature,
    publicId,
    overwrite,
    resourceType: 'raw',
    uploadUrl: `https://api.cloudinary.com/v1_1/${encodeURIComponent(
      cfg.cloudName
    )}/raw/upload`,
  };
}

export async function destroyCloudinaryResume(
  publicId: string
): Promise<{ result: string }> {
  if (!isValidCloudinaryResumePublicId(publicId)) {
    throw new Error('Invalid Cloudinary resume publicId.');
  }
  const res = (await cloudinary.uploader.destroy(publicId.trim(), {
    resource_type: 'raw',
    invalidate: true,
  })) as { result?: string };
  return { result: res?.result || 'unknown' };
}
