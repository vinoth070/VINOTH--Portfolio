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
      return `portfolio/resume/${stamp}-${safeName}`;
  }
}

export async function uploadBlobToCloudStorage(params: {
  scope: UploadAssetScope;
  blob: Blob;
  fileName: string;
  contentType: string;
  subKey?: string;
  onProgress?: (percent: number) => void;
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

  return new Promise<CloudUploadResult>((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, params.blob, {
      contentType: params.contentType,
      cacheControl: 'public, max-age=31536000, immutable',
    });

    task.on(
      'state_changed',
      (snapshot: UploadTaskSnapshot) => {
        if (params.onProgress && snapshot.totalBytes > 0) {
          const pct = Math.round(
            (snapshot.bytesTransferred / snapshot.totalBytes) * 100
          );
          params.onProgress(pct);
        }
      },
      error => {
        reject(new Error(classifyFirebaseError(error)));
      },
      async () => {
        try {
          const downloadUrl = await getDownloadURL(task.snapshot.ref);
          resolve({
            downloadUrl,
            storagePath,
            contentType: params.contentType,
            size: params.blob.size,
          });
        } catch (err) {
          reject(new Error(classifyFirebaseError(err)));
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
  onProgress?: (percent: number) => void
): Promise<CloudUploadResult> {
  const validationError = validatePdfFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  return uploadBlobToCloudStorage({
    scope: 'resume',
    blob: file,
    fileName: file.name,
    contentType: file.type,
    onProgress,
  });
}
