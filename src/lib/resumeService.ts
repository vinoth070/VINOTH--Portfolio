import { deleteDoc, doc, getDoc } from 'firebase/firestore';
import {
  auth,
  classifyFirebaseError,
  db,
  handleFirestoreError,
  OperationType,
} from './firebase';
import { resolveAssetRef } from './localStore';
import { validatePdfBinary } from './validators';

export const PORTFOLIO_RESUMES_COLLECTION = 'portfolio_resumes';
export const FIRESTORE_RESUME_PREFIX = 'firestore-resume://';

const RESUME_SIGN_ENDPOINT = '/api/resume/sign';
const RESUME_DELETE_ENDPOINT = '/api/resume/delete';
const CLOUDINARY_UPLOAD_TIMEOUT_MS = 120_000;

const CLOUDINARY_RESUME_PUBLIC_ID_RE =
  /^vinoth-portfolio\/resumes\/resume_\d{10,16}_[a-f0-9]{12,32}\.pdf$/;

export type ResumeUploadStage =
  | 'idle'
  | 'selected'
  | 'preparing'
  | 'uploading'
  | 'saving'
  | 'success'
  | 'error';

export interface ResumeUploadResult {
  resumeUrl: string;
  publicId: string | null;
  fileName: string;
  sizeBytes: number;
  uploadedAt: string;
  sha256: string;
  storageBackend: 'cloudinary';
}

export interface ResolvedResumeBlob {
  blobUrl: string;
  fileName: string;
  sizeBytes: number | null;
  isObjectUrl: boolean;
  revoke: () => void;
}

interface SignedCloudinaryResponse {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  publicId: string;
  overwrite: 'false';
  resourceType: 'raw';
  uploadUrl: string;
}

let activeUploadLock = false;

export function isFirestoreResumeRef(url: string | null | undefined): boolean {
  return typeof url === 'string' && url.startsWith(FIRESTORE_RESUME_PREFIX);
}

export function extractFirestoreResumeId(
  url: string | null | undefined
): string | null {
  if (!isFirestoreResumeRef(url)) return null;
  const id = (url as string).slice(FIRESTORE_RESUME_PREFIX.length).trim();
  return /^[a-zA-Z0-9_\-]{8,128}$/.test(id) ? id : null;
}

export function extractCloudinaryResumePublicId(
  url: string | null | undefined
): string | null {
  if (typeof url !== 'string' || !url.trim()) return null;
  try {
    const parsed = new URL(url.trim());
    if (!parsed.hostname.endsWith('cloudinary.com')) return null;
    const match = /\/raw\/upload\/(?:v\d+\/)?(.+)$/.exec(parsed.pathname);
    if (!match?.[1]) return null;
    const decoded = decodeURIComponent(match[1]);
    return CLOUDINARY_RESUME_PUBLIC_ID_RE.test(decoded) ? decoded : null;
  } catch {
    return null;
  }
}

function sanitizePdfDisplayName(rawName: string): string {
  const base = rawName.trim().replace(/[/\\?%*:|"<>]/g, '_');
  const ensured = base.toLowerCase().endsWith('.pdf') ? base : `${base}.pdf`;
  return ensured.slice(0, 160) || 'resume.pdf';
}

export function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const blockSize = 0x8000;
  for (let i = 0; i < bytes.length; i += blockSize) {
    const slice = bytes.subarray(i, Math.min(i + blockSize, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function base64ToUint8(base64: string): Uint8Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function parseErrorResponse(resp: Response, fallback: string): Promise<string> {
  try {
    const rawText = await resp.text();
    if (rawText) {
      try {
        const data = JSON.parse(rawText) as { error?: unknown; message?: unknown };
        if (typeof data.error === 'string' && data.error.trim()) {
          return data.error.trim();
        }
        if (typeof data.message === 'string' && data.message.trim()) {
          return data.message.trim();
        }
      } catch {
        // Non-JSON error body from platform/proxy
      }
    }
  } catch {
    // Ignore read errors and fall through to friendly message
  }
  if (resp.status === 404) {
    return 'Resume upload API endpoint (/api/resume/sign) was not found. Ensure the app is deployed on Vercel with /api routes enabled.';
  }
  if (resp.status >= 500) {
    return `Resume upload authorization failed on the server (HTTP ${resp.status}). Check Vercel Function logs and server environment variables.`;
  }
  return fallback;
}

async function requestSignedCloudinaryUpload(params: {
  idToken: string;
  fileName: string;
  sizeBytes: number;
  signal?: AbortSignal;
}): Promise<SignedCloudinaryResponse> {
  let resp: Response;
  try {
    resp = await fetch(RESUME_SIGN_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.idToken}`,
      },
      body: JSON.stringify({
        fileName: params.fileName,
        contentType: 'application/pdf',
        sizeBytes: params.sizeBytes,
      }),
      signal: params.signal,
    });
  } catch (err) {
    if (params.signal?.aborted) {
      throw new Error('Upload cancelled.');
    }
    throw new Error(
      err instanceof Error && err.message
        ? `Could not reach resume upload server: ${err.message}`
        : 'Could not reach resume upload server. Check your network connection.'
    );
  }

  if (!resp.ok) {
    const message = await parseErrorResponse(
      resp,
      `Resume upload authorization failed (HTTP ${resp.status}).`
    );
    throw new Error(message);
  }

  const data = (await resp.json()) as Partial<SignedCloudinaryResponse>;
  if (
    !data.uploadUrl ||
    !data.apiKey ||
    !data.signature ||
    !data.publicId ||
    typeof data.timestamp !== 'number'
  ) {
    throw new Error(
      'Server returned an incomplete Cloudinary upload signature. Please check server environment configuration.'
    );
  }

  return data as SignedCloudinaryResponse;
}

function uploadSignedPdfToCloudinary(params: {
  file: File;
  signed: SignedCloudinaryResponse;
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}): Promise<{ secureUrl: string; publicId: string; bytes: number }> {
  return new Promise((resolve, reject) => {
    if (params.signal?.aborted) {
      reject(new Error('Upload cancelled.'));
      return;
    }

    const xhr = new XMLHttpRequest();
    xhr.open('POST', params.signed.uploadUrl, true);
    xhr.timeout = CLOUDINARY_UPLOAD_TIMEOUT_MS;

    const onAbort = () => {
      xhr.abort();
      reject(new Error('Upload cancelled.'));
    };

    if (params.signal) {
      params.signal.addEventListener('abort', onAbort, { once: true });
    }

    const cleanup = () => {
      if (params.signal) {
        params.signal.removeEventListener('abort', onAbort);
      }
    };

    xhr.upload.onprogress = event => {
      if (event.lengthComputable && event.total > 0) {
        const pct = Math.min(99, Math.round((event.loaded / event.total) * 100));
        params.onProgress?.(pct);
      }
    };

    xhr.onerror = () => {
      cleanup();
      reject(
        new Error(
          'Network error while uploading PDF to Cloudinary. Check your internet connection and retry.'
        )
      );
    };

    xhr.ontimeout = () => {
      cleanup();
      reject(
        new Error(
          'Resume upload to Cloudinary timed out. Please check your connection and retry.'
        )
      );
    };

    xhr.onabort = () => {
      cleanup();
      reject(new Error('Upload cancelled.'));
    };

    xhr.onload = () => {
      cleanup();
      let payload: Record<string, unknown> = {};
      try {
        payload = JSON.parse(xhr.responseText || '{}') as Record<
          string,
          unknown
        >;
      } catch {
        payload = {};
      }

      if (xhr.status < 200 || xhr.status >= 300) {
        const cloudErr =
          payload.error &&
          typeof payload.error === 'object' &&
          'message' in payload.error &&
          typeof (payload.error as { message?: unknown }).message === 'string'
            ? (payload.error as { message: string }).message
            : `Cloudinary upload failed (HTTP ${xhr.status}).`;
        reject(new Error(cloudErr));
        return;
      }

      const secureUrl =
        typeof payload.secure_url === 'string' ? payload.secure_url.trim() : '';
      const publicId =
        typeof payload.public_id === 'string'
          ? payload.public_id.trim()
          : params.signed.publicId;
      const bytes =
        typeof payload.bytes === 'number' && payload.bytes > 0
          ? payload.bytes
          : params.file.size;

      if (!secureUrl.startsWith('https://')) {
        reject(
          new Error(
            'Cloudinary did not return a valid HTTPS URL for the uploaded PDF.'
          )
        );
        return;
      }

      params.onProgress?.(100);
      resolve({ secureUrl, publicId, bytes });
    };

    const formData = new FormData();
    formData.append('file', params.file, params.file.name);
    formData.append('api_key', params.signed.apiKey);
    formData.append('timestamp', String(params.signed.timestamp));
    formData.append('public_id', params.signed.publicId);
    formData.append('overwrite', params.signed.overwrite);
    formData.append('signature', params.signed.signature);

    xhr.send(formData);
  });
}

/**
 * Validates and uploads a PDF resume to Cloudinary using a server-signed Vercel API endpoint
 * authenticated via Firebase Admin SDK. Existing resume data is never modified if upload fails.
 */
export async function uploadResumePdf(params: {
  file: File;
  previousResumeUrl?: string;
  onStage?: (stage: ResumeUploadStage) => void;
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}): Promise<ResumeUploadResult> {
  if (activeUploadLock) {
    throw new Error(
      'Another resume upload is already in progress. Please wait for it to finish or cancel it first.'
    );
  }

  const user = auth?.currentUser;
  if (!user) {
    throw new Error(
      'Your owner session is not active. Please sign in as the portfolio owner to upload a resume.'
    );
  }
  if (!user.emailVerified) {
    throw new Error(
      'Your owner account email must be verified before uploading a resume.'
    );
  }

  activeUploadLock = true;
  try {
    params.onStage?.('preparing');
    params.onProgress?.(0);

    // 1. Validate extension, MIME, 10 MB limit, %PDF- header signature, %%EOF trailer, SHA-256
    const validation = await validatePdfBinary(params.file);
    if (!validation.valid) {
      throw new Error(validation.error);
    }

    if (params.signal?.aborted) {
      throw new Error('Upload cancelled.');
    }

    const safeFileName = sanitizePdfDisplayName(params.file.name);

    // 2. Obtain fresh Firebase Auth ID token for server-side Firebase Admin verification
    let idToken: string;
    try {
      idToken = await user.getIdToken(true);
    } catch {
      try {
        idToken = await user.getIdToken();
      } catch {
        throw new Error(
          'Could not refresh your Firebase authentication token. Please sign in again.'
        );
      }
    }

    // 3. Request server-signed Cloudinary upload parameters (API secret stays exclusively on server)
    const signed = await requestSignedCloudinaryUpload({
      idToken,
      fileName: safeFileName,
      sizeBytes: validation.bytes.byteLength,
      signal: params.signal,
    });

    if (params.signal?.aborted) {
      throw new Error('Upload cancelled.');
    }

    // 4. Upload PDF directly to Cloudinary with real progress & cancellation
    params.onStage?.('uploading');
    const uploaded = await uploadSignedPdfToCloudinary({
      file: params.file,
      signed,
      onProgress: params.onProgress,
      signal: params.signal,
    });

    return {
      resumeUrl: uploaded.secureUrl,
      publicId: uploaded.publicId,
      fileName: safeFileName,
      sizeBytes: uploaded.bytes,
      uploadedAt: new Date().toISOString(),
      sha256: validation.sha256,
      storageBackend: 'cloudinary',
    };
  } finally {
    activeUploadLock = false;
  }
}

/**
 * Deletes a previously stored resume from Cloudinary (via server-side Firebase Admin verified endpoint)
 * or cleans up legacy Firestore chunked resume documents.
 */
export async function deleteCloudResume(
  resumeUrl: string,
  explicitPublicId?: string | null
): Promise<void> {
  // 1. Cloudinary asset deletion via authenticated server endpoint
  const cloudinaryPublicId =
    (explicitPublicId && CLOUDINARY_RESUME_PUBLIC_ID_RE.test(explicitPublicId.trim())
      ? explicitPublicId.trim()
      : null) ?? extractCloudinaryResumePublicId(resumeUrl);

  if (cloudinaryPublicId) {
    const user = auth?.currentUser;
    if (!user) return;
    try {
      const idToken = await user.getIdToken();
      await fetch(RESUME_DELETE_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ publicId: cloudinaryPublicId }),
      });
    } catch (err) {
      console.warn(
        'Non-blocking cleanup warning while deleting old Cloudinary resume:',
        err instanceof Error ? err.message : String(err)
      );
    }
    return;
  }

  // 2. Legacy Firestore chunk cleanup (backward compatibility for previously uploaded resumes)
  const resumeId = extractFirestoreResumeId(resumeUrl);
  if (!resumeId || !db) return;

  try {
    const metaRef = doc(db, PORTFOLIO_RESUMES_COLLECTION, resumeId);
    const metaSnap = await getDoc(metaRef);
    const chunkCount =
      metaSnap.exists() && typeof metaSnap.data()?.chunkCount === 'number'
        ? (metaSnap.data().chunkCount as number)
        : 0;

    for (let i = 0; i < chunkCount; i++) {
      await deleteDoc(
        doc(db, PORTFOLIO_RESUMES_COLLECTION, resumeId, 'chunks', String(i))
      ).catch(() => {});
    }
    await deleteDoc(metaRef).catch(() => {});
  } catch (err) {
    console.warn(
      'Non-blocking cleanup warning while removing legacy Firestore resume:',
      err instanceof Error ? err.message : String(err)
    );
  }
}

/**
 * Resolves any resume reference (Cloudinary HTTPS URL, legacy `firestore-resume://`, `/assets/`, `idb://`)
 * into a displayable & downloadable PDF Blob URL with strict cleanup (`revoke()`).
 */
export async function resolveResumeToBlobUrl(
  resumeUrl: string,
  fallbackFileName = 'resume.pdf'
): Promise<ResolvedResumeBlob> {
  const trimmed = (resumeUrl || '').trim();
  if (!trimmed) {
    throw new Error('No resume PDF is currently available.');
  }

  // Legacy Firestore chunked resume support
  const resumeId = extractFirestoreResumeId(trimmed);
  if (resumeId) {
    if (!db) {
      throw new Error('Firebase Firestore is not configured.');
    }
    const firestoreDb = db;
    const metaPath = `${PORTFOLIO_RESUMES_COLLECTION}/${resumeId}`;
    try {
      const metaSnap = await getDoc(
        doc(firestoreDb, PORTFOLIO_RESUMES_COLLECTION, resumeId)
      );
      if (!metaSnap.exists()) {
        throw new Error(
          'The resume PDF could not be found. It may have been replaced or removed.'
        );
      }

      const meta = metaSnap.data();
      const chunkCount = Number(meta.chunkCount) || 0;
      const sizeBytes = Number(meta.sizeBytes) || 0;
      const fileName =
        typeof meta.fileName === 'string' && meta.fileName.trim()
          ? meta.fileName.trim()
          : fallbackFileName;

      if (chunkCount <= 0 || chunkCount > 24) {
        throw new Error('Stored resume metadata is invalid.');
      }

      const chunkSnaps = await Promise.all(
        Array.from({ length: chunkCount }, (_, idx) =>
          getDoc(
            doc(
              firestoreDb,
              PORTFOLIO_RESUMES_COLLECTION,
              resumeId,
              'chunks',
              String(idx)
            )
          )
        )
      );

      const decodedParts: Uint8Array[] = [];
      let assembledSize = 0;
      for (let i = 0; i < chunkCount; i++) {
        const snap = chunkSnaps[i];
        if (!snap.exists() || typeof snap.data()?.data !== 'string') {
          throw new Error(
            'Resume file is incomplete. Please ask the owner to re-upload.'
          );
        }
        const bytes = base64ToUint8(snap.data().data as string);
        decodedParts.push(bytes);
        assembledSize += bytes.byteLength;
      }

      const fullBytes = new Uint8Array(assembledSize);
      let offset = 0;
      for (const part of decodedParts) {
        fullBytes.set(part, offset);
        offset += part.byteLength;
      }

      const blob = new Blob([fullBytes], { type: 'application/pdf' });
      const blobUrl = URL.createObjectURL(blob);

      return {
        blobUrl,
        fileName,
        sizeBytes: sizeBytes || assembledSize,
        isObjectUrl: true,
        revoke: () => URL.revokeObjectURL(blobUrl),
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, metaPath, false);
      if (
        err instanceof Error &&
        (err.message.includes('could not be found') ||
          err.message.includes('incomplete') ||
          err.message.includes('invalid'))
      ) {
        throw err;
      }
      throw new Error(classifyFirebaseError(err));
    }
  }

  // Legacy IndexedDB reference support
  if (trimmed.startsWith('idb://')) {
    const resolved = await resolveAssetRef(trimmed);
    if (!resolved) {
      throw new Error(
        'This local resume asset is no longer available on this device.'
      );
    }
    return {
      blobUrl: resolved,
      fileName: fallbackFileName,
      sizeBytes: null,
      isObjectUrl: false,
      revoke: () => {},
    };
  }

  // Cloudinary / HTTPS PDF URL: fetch as typed application/pdf Blob so inline <iframe> preview
  // and custom filename downloads work reliably across browsers even for raw Cloudinary assets.
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const resp = await fetch(trimmed);
      if (!resp.ok) {
        throw new Error(`Resume file returned HTTP ${resp.status}.`);
      }
      const buffer = await resp.arrayBuffer();
      const blob = new Blob([buffer], { type: 'application/pdf' });
      const blobUrl = URL.createObjectURL(blob);
      return {
        blobUrl,
        fileName: fallbackFileName,
        sizeBytes: buffer.byteLength || null,
        isObjectUrl: true,
        revoke: () => URL.revokeObjectURL(blobUrl),
      };
    } catch {
      // Fallback to direct HTTPS URL if a third-party host restricts CORS
      return {
        blobUrl: trimmed,
        fileName: fallbackFileName,
        sizeBytes: null,
        isObjectUrl: false,
        revoke: () => {},
      };
    }
  }

  // Static relative asset path
  return {
    blobUrl: trimmed,
    fileName: fallbackFileName,
    sizeBytes: null,
    isObjectUrl: false,
    revoke: () => {},
  };
}

/**
 * Reliably downloads the resume PDF with the original `.pdf` filename on desktop and mobile.
 */
export async function downloadResumePdf(
  resumeUrl: string,
  fileName = 'resume.pdf'
): Promise<void> {
  const safeName = sanitizePdfDisplayName(fileName);
  const resolved = await resolveResumeToBlobUrl(resumeUrl, safeName);

  const a = document.createElement('a');
  a.href = resolved.blobUrl;
  a.download = resolved.fileName || safeName;
  a.rel = 'noopener noreferrer';
  if (!resolved.isObjectUrl) {
    a.target = '_blank';
  }
  document.body.appendChild(a);
  a.click();
  a.remove();

  // Delay object URL revocation briefly so the browser finishes starting the download
  setTimeout(() => {
    resolved.revoke();
  }, 60_000);
}
