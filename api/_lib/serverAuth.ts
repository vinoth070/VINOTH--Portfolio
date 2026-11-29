import fs from 'node:fs';
import path from 'node:path';
import { getApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';

const DEFAULT_OWNER_EMAIL = 'kalikalivino17@gmail.com';
const PLACEHOLDER_UIDS = new Set(['YOUR_FIREBASE_OWNER_UID', '']);

let cachedProjectId: string | null = null;

function resolveFirebaseProjectId(): string {
  if (cachedProjectId) return cachedProjectId;

  const fromEnv = (
    process.env.FIREBASE_PROJECT_ID ||
    process.env.VITE_FIREBASE_PROJECT_ID ||
    ''
  ).trim();
  if (fromEnv && fromEnv !== 'YOUR_FIREBASE_PROJECT_ID') {
    cachedProjectId = fromEnv;
    return fromEnv;
  }

  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
        projectId?: string;
      };
      if (
        parsed.projectId &&
        parsed.projectId.trim() &&
        parsed.projectId !== 'remixed-project-id'
      ) {
        cachedProjectId = parsed.projectId.trim();
        return cachedProjectId;
      }
    }
  } catch {
    // Ignore file read errors in serverless bundle if env var is used instead
  }

  return '';
}

function getFirebaseAdminApp(): App {
  if (getApps().length > 0) {
    return getApp();
  }
  const projectId = resolveFirebaseProjectId();
  if (!projectId) {
    throw new Error(
      'Server Firebase configuration missing: set FIREBASE_PROJECT_ID in environment variables.'
    );
  }
  // verifyIdToken() validates JWT signatures against Google public keys and needs no IAM or service account key
  return initializeApp({ projectId });
}

export type OwnerAuthResult =
  | {
      ok: true;
      uid: string;
      email: string;
      token: DecodedIdToken;
    }
  | {
      ok: false;
      status: number;
      error: string;
    };

export function extractBearerToken(
  authorizationHeader: string | string[] | undefined
): string | null {
  const raw = Array.isArray(authorizationHeader)
    ? authorizationHeader[0]
    : authorizationHeader;
  if (typeof raw !== 'string') return null;
  const match = /^Bearer\s+([A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+)$/.exec(
    raw.trim()
  );
  return match ? match[1] : null;
}

/**
 * Verifies the caller's Firebase ID token server-side using Firebase Admin SDK
 * and enforces verified email + configured owner UID/email lock.
 */
export async function verifyPortfolioOwnerRequest(
  authorizationHeader: string | string[] | undefined
): Promise<OwnerAuthResult> {
  const idToken = extractBearerToken(authorizationHeader);
  if (!idToken) {
    return {
      ok: false,
      status: 401,
      error: 'Authentication required. Please sign in as the portfolio owner.',
    };
  }

  let decoded: DecodedIdToken;
  try {
    const adminApp = getFirebaseAdminApp();
    decoded = await getAuth(adminApp).verifyIdToken(idToken);
  } catch (err) {
    const message = err instanceof Error ? err.message : '';
    if (message.includes('FIREBASE_PROJECT_ID')) {
      return {
        ok: false,
        status: 503,
        error:
          'Server Firebase authentication is not configured. Set FIREBASE_PROJECT_ID in Vercel environment variables.',
      };
    }
    return {
      ok: false,
      status: 401,
      error:
        'Your owner authentication token is invalid or expired. Please sign in again.',
    };
  }

  if (decoded.email_verified !== true) {
    return {
      ok: false,
      status: 403,
      error:
        'Your Firebase owner account email must be verified before managing resumes.',
    };
  }

  const configuredOwnerUid = (
    process.env.OWNER_UID ||
    process.env.VITE_OWNER_UID ||
    ''
  ).trim();
  const configuredOwnerEmail = (
    process.env.OWNER_EMAIL || DEFAULT_OWNER_EMAIL
  )
    .trim()
    .toLowerCase();

  const callerEmail = (decoded.email || '').trim().toLowerCase();

  if (
    configuredOwnerUid &&
    !PLACEHOLDER_UIDS.has(configuredOwnerUid) &&
    decoded.uid !== configuredOwnerUid
  ) {
    return {
      ok: false,
      status: 403,
      error: 'Forbidden: this account UID is not authorized as the portfolio owner.',
    };
  }

  if (configuredOwnerEmail && callerEmail !== configuredOwnerEmail) {
    return {
      ok: false,
      status: 403,
      error: 'Forbidden: this account is not authorized as the portfolio owner.',
    };
  }

  return {
    ok: true,
    uid: decoded.uid,
    email: callerEmail,
    token: decoded,
  };
}
