import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_PORTFOLIO_PAYLOAD } from '../data/defaultPortfolio';
import {
  isSafeAssetOrHttpUrl,
  isSafeHttpUrl,
  validateImageFile,
  validatePdfFile,
} from '../lib/validators';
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
});
