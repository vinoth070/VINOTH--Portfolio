import {
  getDownloadURL,
  ref,
  uploadBytesResumable,
  type UploadTaskSnapshot,
} from 'firebase/storage';
import { auth, classifyFirebaseError, storage } from './firebase';
import { validateImageFile, validatePdfFile } from './validators';

export type UploadAssetScope = 'profile' | 'project' | 'portrait' | 'resume';

export interface CloudUploadResult {
  downloadUrl: string;
  storagePath: string;
  contentType: string;
  size: number;
}

const DEFAULT_UPLOAD_TIMEOUT_MS = 30_000;

function sanitizeFileName(rawName: string): string {
  const cleaned = rawName
    .toLowerCase()
    .replace(/[^a-z0-9.\-_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 96);
  return cleaned || 'asset';
}

function sanitizePathSegment(raw: string): string {
  const cleaned = raw
    .replace(/[^a-zA-Z0-9_\-]+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 64);
  return cleaned || 'default';
}

function buildStoragePath(
  scope: UploadAssetScope,
  fileName: string,
  subKey?: string
): string {
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const safeName = sanitizeFileName(fileName);

  switch (scope) {
    case 'profile':
      return `portfolio/profile/${stamp}-${safeName}`;
    case 'project':
      return `portfolio/projects/${sanitizePathSegment(subKey || 'general')}/${stamp}-${safeName}`;
    case 'portrait':
      return `portfolio/portrait/${sanitizePathSegment(subKey || 'frame')}/${stamp}-${safeName}`;
    case 'resume':
      return subKey
        ? `portfolio/resume/${sanitizePathSegment(subKey)}/${stamp}-${safeName}`
        : `portfolio/resume/${stamp}-${safeName}`;
  }
}

export async function uploadBlobToCloudStorage(params: {
  scope: UploadAssetScope;
  blob: Blob;
  fileName: string;
  contentType: string;
  subKey?: string;
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
  timeoutMs?: number;
}): Promise<CloudUploadResult> {
  if (!storage) {
    throw new Error(
      'Firebase Storage is not configured. Configure your Firebase project before uploading media to the cloud.'
    );
  }
  if (!auth?.currentUser) {
    throw new Error('Sign in as the portfolio owner before uploading media.');
  }

  const storagePath = buildStoragePath(
    params.scope,
    params.fileName,
    params.subKey
  );
  const storageRef = ref(storage, storagePath);
  const normalizedContentType =
    params.scope === 'resume'
      ? 'application/pdf'
      : params.contentType || 'application/octet-stream';

  return new Promise<CloudUploadResult>((resolve, reject) => {
    let settled = false;
    const timeoutMs = params.timeoutMs ?? DEFAULT_UPLOAD_TIMEOUT_MS;

    const task = uploadBytesResumable(storageRef, params.blob, {
      contentType: normalizedContentType,
      cacheControl: 'public, max-age=31536000, immutable',
    });

    const cleanup = () => {
      clearTimeout(timer);
      params.signal?.removeEventListener('abort', onAbort);
    };

    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    const onAbort = () => {
      task.cancel();
      fail(new Error('Upload was cancelled.'));
    };

    if (params.signal?.aborted) {
      task.cancel();
      reject(new Error('Upload was cancelled.'));
      return;
    }
    params.signal?.addEventListener('abort', onAbort, { once: true });

    let timer = setTimeout(() => {
      task.cancel();
      fail(
        new Error(
          'Upload timed out while contacting Firebase Storage. Check your connection or Storage configuration.'
        )
      );
    }, timeoutMs);

    task.on(
      'state_changed',
      (snapshot: UploadTaskSnapshot) => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          task.cancel();
          fail(
            new Error(
              'Upload stalled due to network interruption. Please retry.'
            )
          );
        }, timeoutMs);

        if (params.onProgress && snapshot.totalBytes > 0) {
          const pct = Math.round(
            (snapshot.bytesTransferred / snapshot.totalBytes) * 100
          );
          params.onProgress(pct);
        }
      },
      error => {
        fail(new Error(classifyFirebaseError(error)));
      },
      async () => {
        if (settled) return;
        try {
          const downloadUrl = await getDownloadURL(task.snapshot.ref);
          settled = true;
          cleanup();
          resolve({
            downloadUrl,
            storagePath,
            contentType: normalizedContentType,
            size: params.blob.size,
          });
        } catch (err) {
          fail(new Error(classifyFirebaseError(err)));
        }
      }
    );
  });
}

export async function uploadPortfolioImage(
  scope: 'profile' | 'project' | 'portrait',
  file: File,
  subKey?: string,
  onProgress?: (percent: number) => void
): Promise<CloudUploadResult> {
  const allowGif = scope === 'project';
  const validationError = validateImageFile(file, allowGif);
  if (validationError) {
    throw new Error(validationError);
  }

  return uploadBlobToCloudStorage({
    scope,
    blob: file,
    fileName: file.name,
    contentType: file.type,
    subKey,
    onProgress,
  });
}

export async function uploadPortfolioResume(
  file: File,
  onProgress?: (percent: number) => void,
  signal?: AbortSignal
): Promise<CloudUploadResult> {
  const validationError = validatePdfFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  return uploadBlobToCloudStorage({
    scope: 'resume',
    blob: file,
    fileName: file.name,
    contentType: 'application/pdf',
    subKey: auth?.currentUser?.uid,
    onProgress,
    signal,
  });
}
