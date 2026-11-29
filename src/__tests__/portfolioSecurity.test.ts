import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_PORTFOLIO_PAYLOAD } from '../data/defaultPortfolio';
import {
  formatFileSize,
  isSafeAssetOrHttpUrl,
  isSafeHttpUrl,
  validateImageFile,
  validatePdfBinary,
  validatePdfFile,
} from '../lib/validators';
import {
  base64ToUint8,
  extractCloudinaryResumePublicId,
  extractFirestoreResumeId,
  uint8ToBase64,
} from '../lib/resumeService';
import {
  createSignedResumeUploadParams,
  getCloudinaryServerConfig,
  isValidCloudinaryResumePublicId,
  validateServerResumeUploadMeta,
} from '../../api/_lib/cloudinary';
import {
  DEFAULT_OWNER_EMAIL,
  DEFAULT_OWNER_UID,
  evaluateOwnerClaims,
  extractBearerToken,
} from '../../api/_lib/serverAuth';
import {
  normalizeCloudRecord,
  PublishConflictError,
  validatePortfolioForPublish,
} from '../lib/firebasePortfolio';
import { clampLayoutBox, sanitizeLayoutsMap } from '../lib/layoutRegistry';
import {
  applyTheme,
  getSavedTheme,
  THEME_PALETTES,
  THEME_STORAGE_KEY,
} from '../lib/theme';

describe('Security Validators & XSS / URL Guards', () => {
  it('blocks javascript:, data:, and vbscript: URLs in isSafeHttpUrl', () => {
    expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeHttpUrl('JAVASCRIPT:alert(1)')).toBe(false);
    expect(isSafeHttpUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isSafeHttpUrl('vbscript:msgbox(1)')).toBe(false);
    expect(isSafeHttpUrl('https://github.com/vinoth')).toBe(true);
    expect(isSafeHttpUrl('http://localhost:3000')).toBe(true);
  });

  it('allows only safe asset or http(s) URLs in isSafeAssetOrHttpUrl', () => {
    expect(isSafeAssetOrHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeAssetOrHttpUrl('https://firebasestorage.googleapis.com/v0/b/x/o/a.png')).toBe(true);
    expect(isSafeAssetOrHttpUrl('/assets/aistudio/photo.jpg')).toBe(true);
  });

  it('rejects disallowed MIME types and oversized files for images and PDFs', () => {
    const htmlFile = new File(['<script>alert(1)</script>'], 'payload.html', {
      type: 'text/html',
    });
    expect(validateImageFile(htmlFile, true)).toMatch(/not a supported image/i);
    expect(validatePdfFile(htmlFile)).toMatch(/PDF/i);

    const svgFile = new File(['<svg onload="alert(1)"/>'], 'icon.svg', {
      type: 'image/svg+xml',
    });
    expect(validateImageFile(svgFile, true)).toMatch(/not a supported image/i);

    const okPng = new File([new Uint8Array(1024)], 'avatar.png', {
      type: 'image/png',
    });
    expect(validateImageFile(okPng, false)).toBeNull();

    const okPdf = new File([new Uint8Array(1024)], 'resume.pdf', {
      type: 'application/pdf',
    });
    expect(validatePdfFile(okPdf)).toBeNull();

    const hugePdf = new File([new Uint8Array(11 * 1024 * 1024)], 'huge.pdf', {
      type: 'application/pdf',
    });
    expect(validatePdfFile(hugePdf)).toMatch(/10 MB/i);
  });

  it('validates PDF magic header (%PDF-), %%EOF tail, Windows empty MIME, and rejects corrupted/fake PDFs', async () => {
    const validPdfPayload =
      '%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<<>>\nstartxref\n9\n%%EOF\n';

    // Valid PDF with standard application/pdf MIME
    const validPdf = new File([validPdfPayload], 'Vinoth_Resume.pdf', {
      type: 'application/pdf',
    });
    const okResult = await validatePdfBinary(validPdf);
    expect(okResult.valid).toBe(true);
    if (okResult.valid) {
      expect(okResult.sha256).toMatch(/^[a-f0-9]{64}$/);
      expect(okResult.bytes.byteLength).toBeGreaterThan(64);
    }

    // Valid PDF when Windows/mobile browser emits empty MIME type ""
    const windowsEmptyMimePdf = new File([validPdfPayload], 'Resume_Win.pdf', {
      type: '',
    });
    expect(validatePdfFile(windowsEmptyMimePdf)).toBeNull();
    const winResult = await validatePdfBinary(windowsEmptyMimePdf);
    expect(winResult.valid).toBe(true);

    // Renamed plain text / HTML disguised as .pdf (missing %PDF- signature)
    const fakePdf = new File(
      ['<html><body><script>alert(1)</script></body></html>'.repeat(3)],
      'fake_resume.pdf',
      { type: 'application/pdf' }
    );
    const fakeResult = await validatePdfBinary(fakePdf);
    expect(fakeResult.valid).toBe(false);
    if (!fakeResult.valid) {
      expect(fakeResult.error).toMatch(/valid PDF/i);
    }

    // Corrupted / truncated PDF (has %PDF- header, >= 64 bytes, missing %%EOF trailer)
    const truncatedPdf = new File(
      ['%PDF-1.4\n' + 'A'.repeat(120)],
      'truncated.pdf',
      { type: 'application/pdf' }
    );
    const truncResult = await validatePdfBinary(truncatedPdf);
    expect(truncResult.valid).toBe(false);
    if (!truncResult.valid) {
      expect(truncResult.error).toMatch(/corrupted|incomplete/i);
    }

    // Empty 0-byte PDF rejected
    const emptyPdf = new File([], 'empty.pdf', { type: 'application/pdf' });
    expect(validatePdfFile(emptyPdf)).toMatch(/empty/i);
  });

  it('round-trips PDF binary chunks through base64 without byte loss and validates firestore-resume refs', () => {
    const sample = new Uint8Array([37, 80, 68, 70, 45, 49, 46, 55, 0, 255, 128, 10]);
    const encoded = uint8ToBase64(sample);
    const decoded = base64ToUint8(encoded);
    expect(Array.from(decoded)).toEqual(Array.from(sample));

    expect(isSafeAssetOrHttpUrl('firestore-resume://res_1795971541_abcd1234')).toBe(true);
    expect(isSafeAssetOrHttpUrl('firestore-resume://bad/../../xss')).toBe(false);
    expect(extractFirestoreResumeId('firestore-resume://res_1795971541_abcd1234')).toBe(
      'res_1795971541_abcd1234'
    );
    expect(extractFirestoreResumeId('https://example.com/a.pdf')).toBeNull();
    expect(formatFileSize(1536)).toBe('1.5 KB');
    expect(formatFileSize(2 * 1024 * 1024)).toBe('2.00 MB');
  });
});

describe('Portfolio Publish Validation, Layout Clamping & Concurrency', () => {
  it('accepts the default portfolio payload for publishing', () => {
    expect(validatePortfolioForPublish(DEFAULT_PORTFOLIO_PAYLOAD)).toBeNull();
  });

  it('rejects malicious project URLs before Firestore commit', () => {
    const bad = structuredClone(DEFAULT_PORTFOLIO_PAYLOAD);
    bad.projects[0].liveUrl = 'javascript:alert(document.cookie)';
    expect(validatePortfolioForPublish(bad)).toMatch(/invalid Live URL/i);
  });

  it('clamps extreme responsive layout coordinates safely', () => {
    const clamped = clampLayoutBox('hero-heading', {
      x: 999999,
      y: -999999,
      scale: 99,
      fontSizePx: 500,
    });
    expect(clamped.x).toBe(140);
    expect(clamped.y).toBe(-40);
    expect(clamped.scale).toBe(1.25);
    expect(clamped.fontSizePx).toBe(190);

    const sanitized = sanitizeLayoutsMap({
      'hero-heading': { desktop: { x: 25, y: -10, scale: 1.1 } },
      '': { desktop: { x: 10 } },
    });
    expect(sanitized['hero-heading']?.desktop?.x).toBe(25);
  });

  it('normalizes valid Firestore document records and preserves revision metadata', () => {
    const normalized = normalizeCloudRecord({
      schemaVersion: 1,
      revision: 7,
      portfolio: DEFAULT_PORTFOLIO_PAYLOAD,
      customPortraitEnabled: false,
      portraitMeta: {
        label: 'Test Set',
        referenceImageUrl: '/assets/ref.jpg',
        assets: {},
      },
      updatedAt: '2026-11-29T18:00:00.000Z',
      updatedByUid: 'owner123',
    });

    expect(normalized).not.toBeNull();
    expect(normalized?.source).toBe('firestore');
    expect(normalized?.revision).toBe(7);
    expect(normalized?.record.portfolio.profile.displayName).toBe(
      DEFAULT_PORTFOLIO_PAYLOAD.profile.displayName
    );
  });

  it('creates descriptive PublishConflictError instances', () => {
    const err = new PublishConflictError(5, 3);
    expect(err.name).toBe('PublishConflictError');
    expect(err.serverRevision).toBe(5);
    expect(err.expectedRevision).toBe(3);
    expect(err.message).toContain('#5');
    expect(err.message).toContain('#3');
  });
});

describe('Theme Switcher Persistence', () => {
  const storageMap = new Map<string, string>();

  beforeEach(() => {
    storageMap.clear();
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => storageMap.get(k) ?? null,
        setItem: (k: string, v: string) => {
          storageMap.set(k, v);
        },
        removeItem: (k: string) => {
          storageMap.delete(k);
        },
      },
    });
  });

  it('exposes Studio Light, Dark Mode, Ocean Blue, and Warm Sunset palettes', () => {
    const ids = THEME_PALETTES.map(p => p.id);
    expect(ids).toEqual(['light', 'dark', 'ocean', 'sunset']);
  });

  it('persists selected theme in localStorage and rejects invalid values', () => {
    expect(getSavedTheme()).toBe('light');
    applyTheme('ocean');
    expect(storageMap.get(THEME_STORAGE_KEY)).toBe('ocean');
    expect(getSavedTheme()).toBe('ocean');

    storageMap.set(THEME_STORAGE_KEY, 'unknown-theme');
    expect(getSavedTheme()).toBe('light');
  });
});

describe('Static Verification of firestore.rules and storage.rules', () => {
  const firestoreRules = readFileSync(
    resolve(process.cwd(), 'firestore.rules'),
    'utf8'
  );
  const storageRules = readFileSync(
    resolve(process.cwd(), 'storage.rules'),
    'utf8'
  );

  it('enforces default-deny catch-all and forbids open read/write wildcards', () => {
    expect(firestoreRules).toContain('match /{document=**}');
    expect(firestoreRules).toContain('allow read, write: if false;');
    expect(firestoreRules).not.toMatch(/allow\s+read\s*,\s*write\s*:\s*if\s+true/);
    expect(storageRules).toContain('match /{allPaths=**}');
    expect(storageRules).toContain('allow read, write: if false;');
    expect(storageRules).not.toMatch(/allow\s+read\s*,\s*write\s*:\s*if\s+true/);
  });

  it('enforces verified owner auth, strict schema keys, server timestamps, and monotonic revision', () => {
    expect(firestoreRules).toContain('request.auth.token.email_verified == true');
    expect(firestoreRules).toContain('isValidPortfolioDoc(incoming())');
    expect(firestoreRules).toContain('incoming().revision == existing().revision + 1');
    expect(firestoreRules).toContain('data.updatedAt == request.time');
    expect(firestoreRules).toContain('data.updatedByUid == request.auth.uid');
    expect(firestoreRules).toContain('allow list, create, update, delete: if false;');
  });

  it('enforces Storage MIME types, 10 MB size cap, and verified owner writes', () => {
    expect(storageRules).toContain('request.auth.token.email_verified == true');
    expect(storageRules).toContain('10 * 1024 * 1024');
    expect(storageRules).toContain('image/(jpeg|png|webp)');
    expect(storageRules).toContain("contentType == 'application/pdf'");
  });

  it('enforces /portfolio_resumes owner-only writes, ready-only public get, chunk immutability, and 10 MB cap', () => {
    expect(firestoreRules).toContain('match /portfolio_resumes/{resumeId}');
    expect(firestoreRules).toContain("existing().status == 'ready'");
    expect(firestoreRules).toContain("data.contentType == 'application/pdf'");
    expect(firestoreRules).toContain('data.sizeBytes <= 10485760');
    expect(firestoreRules).toContain("existing().status == 'uploading'");
    expect(firestoreRules).toContain("incoming().status == 'ready'");
    expect(firestoreRules).toContain('match /chunks/{chunkId}');
    expect(firestoreRules).toContain('allow update: if false;');
    expect(firestoreRules).toContain("'resumePublicId'");
  });
});

describe('Cloudinary Server-Side Signed Resume API Security', () => {
  it('validates server-side PDF upload metadata and rejects non-PDF or >10MB inputs', () => {
    expect(
      validateServerResumeUploadMeta({
        fileName: 'Vinoth_Resume.pdf',
        contentType: 'application/pdf',
        sizeBytes: 250_000,
      }).valid
    ).toBe(true);

    expect(
      validateServerResumeUploadMeta({
        fileName: 'evil.html',
        contentType: 'text/html',
        sizeBytes: 500,
      }).valid
    ).toBe(false);

    expect(
      validateServerResumeUploadMeta({
        fileName: 'too-big.pdf',
        contentType: 'application/pdf',
        sizeBytes: 11 * 1024 * 1024,
      }).valid
    ).toBe(false);

    expect(
      validateServerResumeUploadMeta({
        fileName: 'tiny.pdf',
        contentType: 'application/pdf',
        sizeBytes: 10,
      }).valid
    ).toBe(false);
  });

  it('generates signed Cloudinary raw upload params with unique .pdf public_id and never leaks apiSecret', () => {
    const signed = createSignedResumeUploadParams({
      cloudName: 'demo-cloud',
      apiKey: '123456789012345',
      apiSecret: 'SUPER_SECRET_KEY_NEVER_EXPOSE',
    });

    expect(signed.cloudName).toBe('demo-cloud');
    expect(signed.apiKey).toBe('123456789012345');
    expect(signed.resourceType).toBe('raw');
    expect(signed.overwrite).toBe('false');
    expect(signed.uploadUrl).toBe(
      'https://api.cloudinary.com/v1_1/demo-cloud/raw/upload'
    );
    expect(isValidCloudinaryResumePublicId(signed.publicId)).toBe(true);
    expect(signed.signature).toMatch(/^[a-f0-9]{40}$/);
    expect(JSON.stringify(signed)).not.toContain('SUPER_SECRET_KEY_NEVER_EXPOSE');
  });

  it('strictly restricts deletable Cloudinary publicIds and extracts only valid portfolio resume IDs', () => {
    const validId = 'vinoth-portfolio/resumes/resume_1795971541000_0123456789abcdef.pdf';
    expect(isValidCloudinaryResumePublicId(validId)).toBe(true);
    expect(isValidCloudinaryResumePublicId('../other-folder/secret.pdf')).toBe(false);
    expect(isValidCloudinaryResumePublicId('other-app/image.png')).toBe(false);

    const cloudUrl = `https://res.cloudinary.com/demo/raw/upload/v1795971541/${validId}`;
    expect(extractCloudinaryResumePublicId(cloudUrl)).toBe(validId);
    expect(
      extractCloudinaryResumePublicId('https://evil.example.com/raw/upload/a.pdf')
    ).toBeNull();
  });

  it('extracts only structurally valid JWT Bearer tokens and excludes /api/* from Vercel SPA rewrite', () => {
    expect(extractBearerToken(undefined)).toBeNull();
    expect(extractBearerToken('Basic abc')).toBeNull();
    expect(extractBearerToken('Bearer invalid')).toBeNull();
    expect(extractBearerToken('Bearer aaa.bbb.ccc')).toBe('aaa.bbb.ccc');

    const vercelConfig = readFileSync(resolve(process.cwd(), 'vercel.json'), 'utf8');
    expect(vercelConfig).toContain('/((?!api/).*)');
  });

  it('enforces exact owner UID, owner email, and email_verified === true on verified token claims', () => {
    const ok = evaluateOwnerClaims({
      uid: DEFAULT_OWNER_UID,
      email: DEFAULT_OWNER_EMAIL,
      email_verified: true,
    });
    expect(ok.ok).toBe(true);
    expect(DEFAULT_OWNER_UID).toBe('uJJk2Yl64jOxSMJMj8DLoXVf80y2');
    expect(DEFAULT_OWNER_EMAIL).toBe('kalikalivino17@gmail.com');

    const unverified = evaluateOwnerClaims({
      uid: DEFAULT_OWNER_UID,
      email: DEFAULT_OWNER_EMAIL,
      email_verified: false,
    });
    expect(unverified.ok).toBe(false);
    if (!unverified.ok) expect(unverified.status).toBe(403);

    const wrongUid = evaluateOwnerClaims({
      uid: 'differentUserUid123456',
      email: DEFAULT_OWNER_EMAIL,
      email_verified: true,
    });
    expect(wrongUid.ok).toBe(false);
    if (!wrongUid.ok) expect(wrongUid.status).toBe(403);

    const wrongEmail = evaluateOwnerClaims({
      uid: DEFAULT_OWNER_UID,
      email: 'attacker@example.com',
      email_verified: true,
    });
    expect(wrongEmail.ok).toBe(false);
    if (!wrongEmail.ok) expect(wrongEmail.status).toBe(403);
  });

  it('validates Cloudinary server env vars without leaking secrets and enforces ESM .js imports in Vercel API routes', () => {
    const prevName = process.env.CLOUDINARY_CLOUD_NAME;
    const prevKey = process.env.CLOUDINARY_API_KEY;
    const prevSecret = process.env.CLOUDINARY_API_SECRET;
    const prevUrl = process.env.CLOUDINARY_URL;
    try {
      delete process.env.CLOUDINARY_CLOUD_NAME;
      delete process.env.CLOUDINARY_API_KEY;
      delete process.env.CLOUDINARY_API_SECRET;
      delete process.env.CLOUDINARY_URL;
      const missingRes = getCloudinaryServerConfig();
      expect(missingRes.ok).toBe(false);
      if (!missingRes.ok) {
        expect(missingRes.missing).toEqual([
          'CLOUDINARY_CLOUD_NAME',
          'CLOUDINARY_API_KEY',
          'CLOUDINARY_API_SECRET',
        ]);
      }

      process.env.CLOUDINARY_CLOUD_NAME = 'https://res.cloudinary.com/bad';
      process.env.CLOUDINARY_API_KEY = '123456';
      process.env.CLOUDINARY_API_SECRET = 'TOP_SECRET_NEVER_LEAK';
      const invalidNameRes = getCloudinaryServerConfig();
      expect(invalidNameRes.ok).toBe(false);
      if (!invalidNameRes.ok) {
        expect(invalidNameRes.error).not.toContain('TOP_SECRET_NEVER_LEAK');
        expect(invalidNameRes.error).toMatch(/CLOUDINARY_CLOUD_NAME/i);
      }
    } finally {
      if (prevName === undefined) delete process.env.CLOUDINARY_CLOUD_NAME;
      else process.env.CLOUDINARY_CLOUD_NAME = prevName;
      if (prevKey === undefined) delete process.env.CLOUDINARY_API_KEY;
      else process.env.CLOUDINARY_API_KEY = prevKey;
      if (prevSecret === undefined) delete process.env.CLOUDINARY_API_SECRET;
      else process.env.CLOUDINARY_API_SECRET = prevSecret;
      if (prevUrl === undefined) delete process.env.CLOUDINARY_URL;
      else process.env.CLOUDINARY_URL = prevUrl;
    }

    const signSource = readFileSync(resolve(process.cwd(), 'api/resume/sign.ts'), 'utf8');
    const deleteSource = readFileSync(resolve(process.cwd(), 'api/resume/delete.ts'), 'utf8');
    expect(signSource).toContain("from '../_lib/cloudinary.js'");
    expect(signSource).toContain("from '../_lib/serverAuth.js'");
    expect(deleteSource).toContain("from '../_lib/cloudinary.js'");
    expect(deleteSource).toContain("from '../_lib/serverAuth.js'");
  });
});
