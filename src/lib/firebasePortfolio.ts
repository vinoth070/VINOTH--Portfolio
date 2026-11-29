import {
  doc,
  getDoc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  setDoc,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  DEFAULT_PORTFOLIO_PAYLOAD,
  VINOTH_REFERENCE_PHOTO_URL,
} from '../data/defaultPortfolio';
import type { PortfolioPayload } from '../types/portfolio';
import {
  classifyFirebaseError,
  db,
  handleFirestoreError,
  isFirebaseConfigured,
  OperationType,
} from './firebase';
import { sanitizeLayoutsMap } from './layoutRegistry';
import { getBinaryAssetRow, type StoredDraftRecord } from './localStore';
import { uploadBlobToCloudStorage } from './storageService';
import {
  checkPortraitCompleteness,
  isSafeAssetOrHttpUrl,
  isSafeHttpUrl,
  validateImportedPortfolioJson,
} from './validators';

export const PORTFOLIO_PUBLIC_COLLECTION = 'portfolio_public';
export const PORTFOLIO_PUBLIC_DOC_ID = 'published';
export const PORTFOLIO_PRIVATE_COLLECTION = 'portfolio_private';
export const PORTFOLIO_DRAFT_DOC_ID = 'draft';
export const CURRENT_SCHEMA_VERSION = 1;

export interface CloudPortfolioDocument {
  schemaVersion: number;
  revision: number;
  portfolio: PortfolioPayload;
  customPortraitEnabled: boolean;
  portraitMeta: {
    label: string;
    referenceImageUrl: string;
    assets: Record<string, string>;
  };
  updatedAt: Timestamp | string | null;
  updatedByUid: string;
}

export interface PublishedPortfolioSnapshot {
  source: 'firestore' | 'default';
  revision: number;
  updatedAtIso: string;
  record: StoredDraftRecord;
}

export class PublishConflictError extends Error {
  public readonly serverRevision: number;
  public readonly expectedRevision: number;

  constructor(serverRevision: number, expectedRevision: number) {
    super(
      `Publishing conflict: another session published revision #${serverRevision} while you were editing revision #${expectedRevision}. Reload the latest live version or explicitly overwrite.`
    );
    this.name = 'PublishConflictError';
    this.serverRevision = serverRevision;
    this.expectedRevision = expectedRevision;
  }
}

function timestampToIso(value: unknown): string {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate?: unknown }).toDate === 'function'
  ) {
    try {
      return (value as Timestamp).toDate().toISOString();
    } catch {
      return '';
    }
  }
  return '';
}

function stripUndefinedDeep<T>(input: T): T {
  if (Array.isArray(input)) {
    return input.map(item => stripUndefinedDeep(item)) as unknown as T;
  }
  if (input && typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return input;
}

export function normalizeCloudRecord(raw: unknown): PublishedPortfolioSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Partial<CloudPortfolioDocument>;
  const validated = validateImportedPortfolioJson({
    portfolio: data.portfolio,
    customPortraitEnabled: data.customPortraitEnabled,
    portraitMeta: data.portraitMeta,
  });

  if (!validated.valid) {
    return null;
  }

  const customPortraitEnabled = Boolean(data.customPortraitEnabled);
  const portraitMeta = validated.data.portraitMeta ?? {
    label: 'Custom Vinoth Set',
    referenceImageUrl: VINOTH_REFERENCE_PHOTO_URL,
    assets: {},
  };

  const isComplete = checkPortraitCompleteness(portraitMeta.assets).isComplete;
  const effectiveCustom = customPortraitEnabled && isComplete;

  const portfolio: PortfolioPayload = {
    ...validated.data.portfolio,
    layouts: sanitizeLayoutsMap(validated.data.portfolio.layouts),
    activePortraitAssets: effectiveCustom ? portraitMeta.assets : null,
  };

  const updatedAtIso = timestampToIso(data.updatedAt);
  const revision =
    typeof data.revision === 'number' && Number.isInteger(data.revision) && data.revision >= 0
      ? data.revision
      : 0;

  return {
    source: 'firestore',
    revision,
    updatedAtIso,
    record: {
      version: 2,
      savedAt: updatedAtIso,
      portfolio,
      customPortraitEnabled: effectiveCustom,
      portraitMeta,
    },
  };
}

export function subscribePublishedPortfolio(
  onUpdate: (snapshot: PublishedPortfolioSnapshot) => void,
  onError: (friendlyMessage: string) => void
): Unsubscribe {
  if (!isFirebaseConfigured || !db) {
    onUpdate({
      source: 'default',
      revision: 0,
      updatedAtIso: '',
      record: {
        version: 2,
        savedAt: '',
        portfolio: structuredClone(DEFAULT_PORTFOLIO_PAYLOAD),
        customPortraitEnabled: false,
        portraitMeta: {
          label: 'Custom Vinoth Set (Draft)',
          referenceImageUrl: VINOTH_REFERENCE_PHOTO_URL,
          assets: {},
        },
      },
    });
    return () => {};
  }

  const docPath = `${PORTFOLIO_PUBLIC_COLLECTION}/${PORTFOLIO_PUBLIC_DOC_ID}`;
  const docRef = doc(db, PORTFOLIO_PUBLIC_COLLECTION, PORTFOLIO_PUBLIC_DOC_ID);

  return onSnapshot(
    docRef,
    snap => {
      if (!snap.exists()) {
        onUpdate({
          source: 'default',
          revision: 0,
          updatedAtIso: '',
          record: {
            version: 2,
            savedAt: '',
            portfolio: structuredClone(DEFAULT_PORTFOLIO_PAYLOAD),
            customPortraitEnabled: false,
            portraitMeta: {
              label: 'Custom Vinoth Set (Draft)',
              referenceImageUrl: VINOTH_REFERENCE_PHOTO_URL,
              assets: {},
            },
          },
        });
        return;
      }

      const normalized = normalizeCloudRecord(snap.data());
      if (!normalized) {
        onError(
          'Published portfolio document had unexpected data. Showing built-in fallback until republished.'
        );
        return;
      }
      onUpdate(normalized);
    },
    error => {
      handleFirestoreError(error, OperationType.GET, docPath, false);
      onError(classifyFirebaseError(error));
    }
  );
}

/**
 * Verifies whether the signed-in Firebase Auth user is recognized as the owner
 * by the server-side Firestore security rules (never trusts client-side flags).
 */
export async function verifyOwnerAccess(user: User | null): Promise<{
  isOwner: boolean;
  reason?: string;
}> {
  if (!user || !db) {
    return { isOwner: false, reason: 'Not signed in.' };
  }
  if (!user.emailVerified) {
    return {
      isOwner: false,
      reason:
        'Your Firebase account email must be verified before owner access is permitted.',
    };
  }

  // Optional UI-level UID guard if VITE_OWNER_UID is configured on Vercel
  const expectedUid = (
    (import.meta.env as Record<string, string | undefined>).VITE_OWNER_UID ?? ''
  ).trim();
  if (expectedUid && user.uid !== expectedUid) {
    return {
      isOwner: false,
      reason: 'This account is not authorized as the portfolio owner.',
    };
  }

  // Authoritative server-side verification against Firestore security rules:
  // /portfolio_private/draft allows `get` ONLY if `isAdmin()` passes in firestore.rules.
  try {
    await getDoc(
      doc(db, PORTFOLIO_PRIVATE_COLLECTION, PORTFOLIO_DRAFT_DOC_ID)
    );
    return { isOwner: true };
  } catch (error) {
    const code =
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      typeof (error as { code?: unknown }).code === 'string'
        ? (error as { code: string }).code
        : '';
    if (code === 'permission-denied') {
      return {
        isOwner: false,
        reason: 'This account is not authorized as the portfolio owner.',
      };
    }
    handleFirestoreError(
      error,
      OperationType.GET,
      `${PORTFOLIO_PRIVATE_COLLECTION}/${PORTFOLIO_DRAFT_DOC_ID}`,
      false
    );
    return {
      isOwner: false,
      reason: classifyFirebaseError(error),
    };
  }
}

export async function fetchOwnerPrivateDraft(): Promise<PublishedPortfolioSnapshot | null> {
  if (!db) return null;
  const docPath = `${PORTFOLIO_PRIVATE_COLLECTION}/${PORTFOLIO_DRAFT_DOC_ID}`;
  try {
    const snap = await getDoc(
      doc(db, PORTFOLIO_PRIVATE_COLLECTION, PORTFOLIO_DRAFT_DOC_ID)
    );
    if (!snap.exists()) return null;
    return normalizeCloudRecord(snap.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath, false);
    throw new Error(classifyFirebaseError(error));
  }
}

async function promoteLocalAssetToCloud(
  refUrl: string,
  scope: 'profile' | 'project' | 'portrait' | 'resume',
  subKey?: string
): Promise<string> {
  const trimmed = refUrl.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('firestore-resume://')) {
    return trimmed;
  }
  if (trimmed.startsWith('blob:')) {
    throw new Error(
      'A temporary browser preview URL cannot be published globally. Re-select the file so it uploads to Firebase.'
    );
  }
  if (!trimmed.startsWith('idb://')) {
    return trimmed;
  }

  const row = await getBinaryAssetRow(trimmed);
  if (!row) {
    throw new Error(
      'One of the locally staged files could not be found in browser storage. Please re-upload it before publishing.'
    );
  }

  const uploaded = await uploadBlobToCloudStorage({
    scope,
    blob: row.blob,
    fileName: row.name,
    contentType: row.mimeType,
    subKey,
  });
  return uploaded.downloadUrl;
}

export function validatePortfolioForPublish(
  portfolio: PortfolioPayload
): string | null {
  if (!portfolio.profile.displayName.trim()) {
    return 'Display name is required before publishing.';
  }
  if (portfolio.profile.displayName.trim().length > 80) {
    return 'Display name must be 80 characters or fewer.';
  }
  if (
    portfolio.profile.linkedinUrl.trim() &&
    !isSafeHttpUrl(portfolio.profile.linkedinUrl)
  ) {
    return 'LinkedIn URL must start with https:// or http://.';
  }
  if (
    portfolio.profile.githubUrl.trim() &&
    !isSafeHttpUrl(portfolio.profile.githubUrl)
  ) {
    return 'GitHub URL must start with https:// or http://.';
  }
  for (const s of portfolio.profile.extraSocials) {
    if ((s.label.trim() || s.url.trim()) && !isSafeHttpUrl(s.url)) {
      return `Social link "${s.label || 'Extra'}" must use a valid http(s) URL.`;
    }
  }
  if (portfolio.projects.length > 50) {
    return 'Maximum 50 projects are allowed per portfolio document.';
  }
  for (const p of portfolio.projects) {
    if (!p.title.trim()) {
      return 'Every project must have a title before publishing.';
    }
    if (p.liveUrl.trim() && !isSafeHttpUrl(p.liveUrl)) {
      return `Project "${p.title}" has an invalid Live URL.`;
    }
    if (p.githubUrl.trim() && !isSafeHttpUrl(p.githubUrl)) {
      return `Project "${p.title}" has an invalid GitHub URL.`;
    }
    for (const img of p.images) {
      if (img.url.trim() && !isSafeAssetOrHttpUrl(img.url)) {
        return `Project "${p.title}" contains an unsupported image URL.`;
      }
    }
  }
  if (portfolio.skills.length > 60) {
    return 'Maximum 60 skills are allowed.';
  }
  if (portfolio.education.length > 30) {
    return 'Maximum 30 education entries are allowed.';
  }
  if (portfolio.services.length > 30) {
    return 'Maximum 30 services are allowed.';
  }
  return null;
}

async function prepareCloudReadyPayload(
  record: Omit<StoredDraftRecord, 'version' | 'savedAt'>,
  onStatus?: (message: string) => void
): Promise<{
  portfolio: PortfolioPayload;
  customPortraitEnabled: boolean;
  portraitMeta: StoredDraftRecord['portraitMeta'];
}> {
  const err = validatePortfolioForPublish(record.portfolio);
  if (err) {
    throw new Error(err);
  }

  onStatus?.('Checking media assets for cloud upload...');

  const nextProfile = {
    ...record.portfolio.profile,
    profileImageUrl: await promoteLocalAssetToCloud(
      record.portfolio.profile.profileImageUrl,
      'profile'
    ),
    resumeUrl: await promoteLocalAssetToCloud(
      record.portfolio.profile.resumeUrl,
      'resume'
    ),
  };

  const nextProjects = await Promise.all(
    record.portfolio.projects.map(async (proj, idx) => ({
      ...proj,
      sortOrder: idx,
      images: await Promise.all(
        proj.images
          .filter(img => img.url.trim().length > 0)
          .map(async img => ({
            ...img,
            url: await promoteLocalAssetToCloud(img.url, 'project', proj.id),
          }))
      ),
    }))
  );

  const nextPortraitAssets: Record<string, string> = {};
  for (const [key, val] of Object.entries(record.portraitMeta.assets ?? {})) {
    if (val && val.trim()) {
      nextPortraitAssets[key] = await promoteLocalAssetToCloud(
        val,
        'portrait',
        key
      );
    }
  }

  const nextPortraitRef = await promoteLocalAssetToCloud(
    record.portraitMeta.referenceImageUrl || VINOTH_REFERENCE_PHOTO_URL,
    'portrait',
    'reference'
  );

  const nextPortraitMeta = {
    label: (record.portraitMeta.label || 'Custom Vinoth Set').slice(0, 80),
    referenceImageUrl: nextPortraitRef || VINOTH_REFERENCE_PHOTO_URL,
    assets: nextPortraitAssets,
  };

  const isPortraitReady =
    record.customPortraitEnabled &&
    checkPortraitCompleteness(nextPortraitAssets).isComplete;

  const cleanPortfolio: PortfolioPayload = stripUndefinedDeep({
    profile: nextProfile,
    skills: record.portfolio.skills.map((s, idx) => ({ ...s, sortOrder: idx })),
    education: record.portfolio.education.map((e, idx) => ({
      ...e,
      sortOrder: idx,
    })),
    projects: nextProjects,
    services: record.portfolio.services.map((s, idx) => ({
      ...s,
      sortOrder: idx,
    })),
    activePortraitAssets: isPortraitReady ? nextPortraitAssets : null,
    layouts: sanitizeLayoutsMap(record.portfolio.layouts),
  });

  return {
    portfolio: cleanPortfolio,
    customPortraitEnabled: isPortraitReady,
    portraitMeta: stripUndefinedDeep(nextPortraitMeta),
  };
}

export async function savePrivateCloudDraft(params: {
  record: Omit<StoredDraftRecord, 'version' | 'savedAt'>;
  uid: string;
  revision: number;
  onStatus?: (message: string) => void;
}): Promise<{
  savedAt: string;
  record: StoredDraftRecord;
}> {
  if (!db) {
    throw new Error('Firebase Firestore is not configured.');
  }
  const prepared = await prepareCloudReadyPayload(params.record, params.onStatus);
  const docPath = `${PORTFOLIO_PRIVATE_COLLECTION}/${PORTFOLIO_DRAFT_DOC_ID}`;
  const draftRef = doc(db, PORTFOLIO_PRIVATE_COLLECTION, PORTFOLIO_DRAFT_DOC_ID);

  try {
    params.onStatus?.('Saving private cloud draft...');
    await setDoc(draftRef, {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      revision: Math.max(1, params.revision || 1),
      portfolio: prepared.portfolio,
      customPortraitEnabled: prepared.customPortraitEnabled,
      portraitMeta: prepared.portraitMeta,
      updatedAt: serverTimestamp(),
      updatedByUid: params.uid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath, false);
    throw new Error(classifyFirebaseError(error));
  }

  const savedAt = new Date().toISOString();
  return {
    savedAt,
    record: {
      version: 2,
      savedAt,
      portfolio: prepared.portfolio,
      customPortraitEnabled: prepared.customPortraitEnabled,
      portraitMeta: prepared.portraitMeta,
    },
  };
}

export async function publishPortfolioToCloud(params: {
  record: Omit<StoredDraftRecord, 'version' | 'savedAt'>;
  expectedRevision: number;
  forceOverwrite?: boolean;
  uid: string;
  onStatus?: (message: string) => void;
}): Promise<{
  revision: number;
  publishedAt: string;
  record: StoredDraftRecord;
}> {
  if (!db) {
    throw new Error('Firebase Firestore is not configured.');
  }

  const prepared = await prepareCloudReadyPayload(params.record, params.onStatus);
  const publicPath = `${PORTFOLIO_PUBLIC_COLLECTION}/${PORTFOLIO_PUBLIC_DOC_ID}`;
  const publicRef = doc(db, PORTFOLIO_PUBLIC_COLLECTION, PORTFOLIO_PUBLIC_DOC_ID);
  const draftRef = doc(db, PORTFOLIO_PRIVATE_COLLECTION, PORTFOLIO_DRAFT_DOC_ID);

  params.onStatus?.('Publishing globally to Firebase Firestore...');

  let committedRevision = 1;
  try {
    committedRevision = await runTransaction(db, async transaction => {
      const currentSnap = await transaction.get(publicRef);
      const serverRevision = currentSnap.exists()
        ? typeof currentSnap.data()?.revision === 'number'
          ? (currentSnap.data().revision as number)
          : 0
        : 0;

      if (
        !params.forceOverwrite &&
        serverRevision > params.expectedRevision
      ) {
        throw new PublishConflictError(serverRevision, params.expectedRevision);
      }

      const nextRevision = serverRevision + 1;
      const payloadDoc = {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        revision: nextRevision,
        portfolio: prepared.portfolio,
        customPortraitEnabled: prepared.customPortraitEnabled,
        portraitMeta: prepared.portraitMeta,
        updatedAt: serverTimestamp(),
        updatedByUid: params.uid,
      };

      transaction.set(publicRef, payloadDoc);
      transaction.set(draftRef, payloadDoc);
      return nextRevision;
    });
  } catch (error) {
    if (error instanceof PublishConflictError) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, publicPath, false);
    throw new Error(classifyFirebaseError(error));
  }

  const publishedAt = new Date().toISOString();
  return {
    revision: committedRevision,
    publishedAt,
    record: {
      version: 2,
      savedAt: publishedAt,
      portfolio: prepared.portfolio,
      customPortraitEnabled: prepared.customPortraitEnabled,
      portraitMeta: prepared.portraitMeta,
    },
  };
}

/**
 * Atomically persists an uploaded, replaced, or deleted resume reference
 * onto `/portfolio_public/published` and `/portfolio_private/draft` so the
 * resume immediately survives page refreshes and is visible on all devices.
 */
export async function persistResumeMetadataToCloud(params: {
  resume: {
    resumeUrl: string;
    resumeFileName: string;
    resumeSizeBytes: number | null;
    resumePublicId?: string | null;
    resumeUploadedAt: string | null;
  };
  fallbackRecord: Omit<StoredDraftRecord, 'version' | 'savedAt'>;
  uid: string;
}): Promise<{
  revision: number;
  publishedAt: string;
  record: StoredDraftRecord;
}> {
  if (!db) {
    throw new Error('Firebase Firestore is not configured.');
  }

  const publicPath = `${PORTFOLIO_PUBLIC_COLLECTION}/${PORTFOLIO_PUBLIC_DOC_ID}`;
  const publicRef = doc(db, PORTFOLIO_PUBLIC_COLLECTION, PORTFOLIO_PUBLIC_DOC_ID);
  const draftRef = doc(db, PORTFOLIO_PRIVATE_COLLECTION, PORTFOLIO_DRAFT_DOC_ID);

  let committedRevision = 1;
  let committedPayload: {
    portfolio: PortfolioPayload;
    customPortraitEnabled: boolean;
    portraitMeta: StoredDraftRecord['portraitMeta'];
  } | null = null;

  try {
    committedRevision = await runTransaction(db, async transaction => {
      const currentSnap = await transaction.get(publicRef);
      const existingNormalized = currentSnap.exists()
        ? normalizeCloudRecord(currentSnap.data())
        : null;

      const baseRecord = existingNormalized
        ? {
            portfolio: existingNormalized.record.portfolio,
            customPortraitEnabled: existingNormalized.record.customPortraitEnabled,
            portraitMeta: existingNormalized.record.portraitMeta,
          }
        : params.fallbackRecord;

      const serverRevision = existingNormalized ? existingNormalized.revision : 0;
      const nextRevision = serverRevision + 1;

      const updatedPortfolio: PortfolioPayload = stripUndefinedDeep({
        ...baseRecord.portfolio,
        profile: {
          ...baseRecord.portfolio.profile,
          resumeUrl: params.resume.resumeUrl,
          resumeFileName: params.resume.resumeFileName,
          resumeSizeBytes: params.resume.resumeSizeBytes,
          resumePublicId: params.resume.resumePublicId ?? null,
          resumeUploadedAt: params.resume.resumeUploadedAt,
        },
        layouts: sanitizeLayoutsMap(baseRecord.portfolio.layouts),
      });

      const updatedPortraitMeta = stripUndefinedDeep(baseRecord.portraitMeta);

      committedPayload = {
        portfolio: updatedPortfolio,
        customPortraitEnabled: baseRecord.customPortraitEnabled,
        portraitMeta: updatedPortraitMeta,
      };

      const docPayload = {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        revision: nextRevision,
        portfolio: updatedPortfolio,
        customPortraitEnabled: baseRecord.customPortraitEnabled,
        portraitMeta: updatedPortraitMeta,
        updatedAt: serverTimestamp(),
        updatedByUid: params.uid,
      };

      transaction.set(publicRef, docPayload);
      transaction.set(draftRef, docPayload);
      return nextRevision;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, publicPath, false);
    throw new Error(classifyFirebaseError(error));
  }

  const publishedAt = new Date().toISOString();
  const finalPayload = committedPayload ?? {
    portfolio: params.fallbackRecord.portfolio,
    customPortraitEnabled: params.fallbackRecord.customPortraitEnabled,
    portraitMeta: params.fallbackRecord.portraitMeta,
  };

  return {
    revision: committedRevision,
    publishedAt,
    record: {
      version: 2,
      savedAt: publishedAt,
      portfolio: finalPayload.portfolio,
      customPortraitEnabled: finalPayload.customPortraitEnabled,
      portraitMeta: finalPayload.portraitMeta,
    },
  };
}

