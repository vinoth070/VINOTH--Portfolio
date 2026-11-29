import {
  DEFAULT_PORTFOLIO_PAYLOAD,
  VINOTH_REFERENCE_PHOTO_URL,
} from '../data/defaultPortfolio';
import type { PortfolioPayload } from '../types/portfolio';
import {
  checkPortraitCompleteness,
  validateImportedPortfolioJson,
  type ValidatedImportBundle,
} from './validators';

const DRAFT_STORAGE_KEY = 'vinoth_portfolio_draft_v2';
const PIN_STORAGE_KEY = 'vinoth_local_editor_pin_hash_v1';
const DB_NAME = 'vinoth_portfolio_assets_db';
const DB_VERSION = 1;
const STORE_NAME = 'assets';

export interface StoredDraftRecord {
  version: 2;
  savedAt: string;
  portfolio: PortfolioPayload;
  customPortraitEnabled: boolean;
  portraitMeta: {
    label: string;
    referenceImageUrl: string;
    assets: Record<string, string>;
  };
}

interface IndexedAssetRow {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  updatedAt: string;
  blob: Blob;
}

const blobUrlCache = new Map<string, string>();

function openAssetDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(req.error ?? new Error('Could not open IndexedDB storage.'));
  });
}

export async function saveBinaryAsset(
  prefix: string,
  file: Blob,
  name: string,
  mimeType: string
): Promise<string> {
  const db = await openAssetDb();
  const id = `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const row: IndexedAssetRow = {
    id,
    name,
    mimeType,
    size: file.size,
    updatedAt: new Date().toISOString(),
    blob: file,
  };
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(row);
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(
        tx.error ??
          new Error('Storage quota exceeded or IndexedDB write failed.')
      );
  });
  db.close();
  const objUrl = URL.createObjectURL(file);
  blobUrlCache.set(id, objUrl);
  return `idb://${id}`;
}

export async function getBinaryAssetRow(
  ref: string
): Promise<IndexedAssetRow | null> {
  if (!ref.startsWith('idb://')) return null;
  const id = ref.slice('idb://'.length);
  const db = await openAssetDb();
  const row = await new Promise<IndexedAssetRow | null>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(id);
    req.onsuccess = () => resolve((req.result as IndexedAssetRow) ?? null);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return row;
}

export async function resolveAssetRef(ref: string): Promise<string> {
  if (!ref || !ref.startsWith('idb://')) return ref;
  const id = ref.slice('idb://'.length);
  const cached = blobUrlCache.get(id);
  if (cached) return cached;
  try {
    const row = await getBinaryAssetRow(ref);
    if (!row?.blob) return '';
    const url = URL.createObjectURL(row.blob);
    blobUrlCache.set(id, url);
    return url;
  } catch {
    return '';
  }
}

export async function resolvePortfolioAssetRefs(
  raw: PortfolioPayload
): Promise<PortfolioPayload> {
  const profileImageUrl =
    (await resolveAssetRef(raw.profile.profileImageUrl)) ||
    VINOTH_REFERENCE_PHOTO_URL;
  const resumeUrl = await resolveAssetRef(raw.profile.resumeUrl);

  const projects = await Promise.all(
    raw.projects.map(async proj => ({
      ...proj,
      images: await Promise.all(
        proj.images.map(async img => ({
          ...img,
          url: (await resolveAssetRef(img.url)) || img.url,
        }))
      ),
    }))
  );

  let activePortraitAssets: Record<string, string> | null = null;
  if (raw.activePortraitAssets) {
    const resolved: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw.activePortraitAssets)) {
      resolved[k] = await resolveAssetRef(v);
    }
    if (checkPortraitCompleteness(resolved).isComplete) {
      activePortraitAssets = resolved;
    }
  }

  return {
    ...raw,
    profile: {
      ...raw.profile,
      profileImageUrl,
      resumeUrl,
    },
    projects,
    activePortraitAssets,
  };
}

export function createDefaultDraftRecord(): StoredDraftRecord {
  return {
    version: 2,
    savedAt: '',
    portfolio: structuredClone(DEFAULT_PORTFOLIO_PAYLOAD),
    customPortraitEnabled: false,
    portraitMeta: {
      label: 'Custom Vinoth Set (Draft)',
      referenceImageUrl: VINOTH_REFERENCE_PHOTO_URL,
      assets: {},
    },
  };
}

export async function loadLocalDraft(): Promise<{
  record: StoredDraftRecord;
  resolvedPortfolio: PortfolioPayload;
  hasSavedDraft: boolean;
  error?: string;
}> {
  const fallback = createDefaultDraftRecord();
  try {
    const rawStr = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!rawStr) {
      return {
        record: fallback,
        resolvedPortfolio: DEFAULT_PORTFOLIO_PAYLOAD,
        hasSavedDraft: false,
      };
    }
    const parsed = JSON.parse(rawStr);
    const validated = validateImportedPortfolioJson(parsed);
    if (!validated.valid) {
      return {
        record: fallback,
        resolvedPortfolio: DEFAULT_PORTFOLIO_PAYLOAD,
        hasSavedDraft: false,
        error: `Saved local draft had invalid structure (${validated.error}). Showing defaults without overwriting your stored entry.`,
      };
    }

    const customPortraitEnabled = Boolean(parsed.customPortraitEnabled);
    const portraitMeta = validated.data.portraitMeta ?? fallback.portraitMeta;
    const rawPortfolio: PortfolioPayload = {
      ...validated.data.portfolio,
      activePortraitAssets:
        customPortraitEnabled &&
        checkPortraitCompleteness(portraitMeta.assets).isComplete
          ? portraitMeta.assets
          : null,
    };

    const resolvedPortfolio = await resolvePortfolioAssetRefs(rawPortfolio);
    return {
      record: {
        version: 2,
        savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : '',
        portfolio: rawPortfolio,
        customPortraitEnabled,
        portraitMeta,
      },
      resolvedPortfolio,
      hasSavedDraft: true,
    };
  } catch (err) {
    return {
      record: fallback,
      resolvedPortfolio: DEFAULT_PORTFOLIO_PAYLOAD,
      hasSavedDraft: false,
      error:
        err instanceof Error
          ? `Could not read local draft: ${err.message}`
          : 'Could not read local draft.',
    };
  }
}

export function saveLocalDraft(
  record: Omit<StoredDraftRecord, 'version' | 'savedAt'>
): { ok: true; savedAt: string } | { ok: false; error: string } {
  const savedAt = new Date().toISOString();
  const fullRecord: StoredDraftRecord = {
    version: 2,
    savedAt,
    ...record,
  };
  try {
    const serialized = JSON.stringify(fullRecord);
    localStorage.setItem(DRAFT_STORAGE_KEY, serialized);
    return { ok: true, savedAt };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? `Failed to save on this device (${err.message}). Large images must be uploaded via IndexedDB.`
          : 'Storage quota exceeded on this device.',
    };
  }
}

export async function resetLocalDraft(): Promise<void> {
  localStorage.removeItem(DRAFT_STORAGE_KEY);
  try {
    const db = await openAssetDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore if IndexedDB is unavailable
  }
  for (const url of blobUrlCache.values()) {
    URL.revokeObjectURL(url);
  }
  blobUrlCache.clear();
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === 'string'
        ? resolve(reader.result)
        : reject(new Error('Failed to encode file.'));
    reader.onerror = () => reject(reader.error ?? new Error('Read error'));
    reader.readAsDataURL(blob);
  });
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, b64] = dataUrl.split(',');
  const mime = header.match(/data:([^;]+)/)?.[1] ?? 'application/octet-stream';
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

export async function exportDraftJsonBundle(
  record: StoredDraftRecord
): Promise<{ jsonString: string; skippedLargeAssets: string[] }> {
  const refs = new Set<string>();
  const collect = (v?: string) => {
    if (v && v.startsWith('idb://')) refs.add(v);
  };
  collect(record.portfolio.profile.profileImageUrl);
  collect(record.portfolio.profile.resumeUrl);
  for (const proj of record.portfolio.projects) {
    for (const img of proj.images) collect(img.url);
  }
  collect(record.portraitMeta.referenceImageUrl);
  for (const val of Object.values(record.portraitMeta.assets)) collect(val);

  const embeddedAssets: NonNullable<ValidatedImportBundle['embeddedAssets']> = {};
  const skippedLargeAssets: string[] = [];

  for (const ref of refs) {
    const row = await getBinaryAssetRow(ref);
    if (!row) continue;
    if (row.size > 3 * 1024 * 1024) {
      skippedLargeAssets.push(`${row.name} (${(row.size / 1024 / 1024).toFixed(1)} MB)`);
      continue;
    }
    embeddedAssets[ref] = {
      name: row.name,
      mimeType: row.mimeType,
      dataUrl: await blobToDataUrl(row.blob),
    };
  }

  return {
    jsonString: JSON.stringify(
      {
        version: 2,
        exportedAt: new Date().toISOString(),
        note: 'Local portfolio backup exported from browser storage.',
        portfolio: record.portfolio,
        customPortraitEnabled: record.customPortraitEnabled,
        portraitMeta: record.portraitMeta,
        embeddedAssets,
      },
      null,
      2
    ),
    skippedLargeAssets,
  };
}

export async function restoreImportedBundle(
  bundle: ValidatedImportBundle,
  customPortraitEnabled: boolean
): Promise<StoredDraftRecord> {
  const refMap = new Map<string, string>();
  if (bundle.embeddedAssets) {
    for (const [oldRef, entry] of Object.entries(bundle.embeddedAssets)) {
      const blob = dataUrlToBlob(entry.dataUrl);
      const newRef = await saveBinaryAsset(
        'import',
        blob,
        entry.name,
        entry.mimeType
      );
      refMap.set(oldRef, newRef);
    }
  }

  const remap = (v: string) => refMap.get(v) ?? v;

  const remappedPortfolio: PortfolioPayload = {
    ...bundle.portfolio,
    profile: {
      ...bundle.portfolio.profile,
      profileImageUrl: remap(bundle.portfolio.profile.profileImageUrl),
      resumeUrl: remap(bundle.portfolio.profile.resumeUrl),
    },
    projects: bundle.portfolio.projects.map(p => ({
      ...p,
      images: p.images.map(img => ({ ...img, url: remap(img.url) })),
    })),
    activePortraitAssets: null,
  };

  const remappedAssets: Record<string, string> = {};
  if (bundle.portraitMeta?.assets) {
    for (const [k, v] of Object.entries(bundle.portraitMeta.assets)) {
      remappedAssets[k] = remap(v);
    }
  }

  const portraitMeta = {
    label: bundle.portraitMeta?.label || 'Imported Set',
    referenceImageUrl: remap(
      bundle.portraitMeta?.referenceImageUrl || VINOTH_REFERENCE_PHOTO_URL
    ),
    assets: remappedAssets,
  };

  const isPortraitReady =
    customPortraitEnabled && checkPortraitCompleteness(remappedAssets).isComplete;
  remappedPortfolio.activePortraitAssets = isPortraitReady
    ? remappedAssets
    : null;

  const res = saveLocalDraft({
    portfolio: remappedPortfolio,
    customPortraitEnabled: isPortraitReady,
    portraitMeta,
  });

  if (!res.ok) {
    throw new Error(res.error);
  }

  return {
    version: 2,
    savedAt: res.savedAt,
    portfolio: remappedPortfolio,
    customPortraitEnabled: isPortraitReady,
    portraitMeta,
  };
}

// Optional device-local PIN convenience helper (NEVER claims cryptographic security; no hardcoded secret)
async function hashLocalPin(pin: string): Promise<string> {
  const enc = new TextEncoder().encode(`vinoth-local-gate:${pin}`);
  const digest = await crypto.subtle.digest('SHA-256', enc);
  return Array.from(new Uint8Array(digest))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

export function hasLocalPin(): boolean {
  try {
    return Boolean(localStorage.getItem(PIN_STORAGE_KEY));
  } catch {
    return false;
  }
}

export async function verifyLocalPin(pin: string): Promise<boolean> {
  const stored = localStorage.getItem(PIN_STORAGE_KEY);
  if (!stored) return true;
  const h = await hashLocalPin(pin);
  return h === stored;
}

export async function setLocalPin(pin: string | null): Promise<void> {
  if (!pin || !pin.trim()) {
    localStorage.removeItem(PIN_STORAGE_KEY);
    return;
  }
  const h = await hashLocalPin(pin.trim());
  localStorage.setItem(PIN_STORAGE_KEY, h);
}
