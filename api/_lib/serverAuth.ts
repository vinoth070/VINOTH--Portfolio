import fs from 'node:fs';
import path from 'node:path';
import { getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';

export const DEFAULT_FIREBASE_PROJECT_ID = 'sublime-tempo-3bcxw';
export const DEFAULT_OWNER_UID = 'uJJk2Yl64jOxSMJMj8DLoXVf80y2';
export const DEFAULT_OWNER_EMAIL = 'kalikalivino17@gmail.com';

const RESUME_ADMIN_APP_NAME = 'portfolio-resume-auth';
const PROJECT_ID_RE = /^[a-z0-9][a-z0-9-]{2,62}$/i;
const PLACEHOLDER_VALUES = new Set([
  '',
  'YOUR_FIREBASE_OWNER_UID',
  'YOUR_FIREBASE_PROJECT_ID',
  'remixed-project-id',
]);

function cleanEnvValue(raw: string | undefined): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/^["']|["']$/g, '').trim();
}

export function resolveFirebaseProjectId(): {
  ok: true;
  projectId: string;
} | {
  ok: false;
  error: string;
} {
  const candidates = [
    process.env.FIREBASE_PROJECT_ID,
    process.env.VITE_FIREBASE_PROJECT_ID,
    process.env.GOOGLE_CLOUD_PROJECT,
    process.env.GCLOUD_PROJECT,
  ];

  for (const raw of candidates) {
    const cleaned = cleanEnvValue(raw);
    if (!cleaned || PLACEHOLDER_VALUES.has(cleaned)) continue;
    if (!PROJECT_ID_RE.test(cleaned)) {
      return {
        ok: false,
        error:
          'Invalid FIREBASE_PROJECT_ID format in server environment variables. Check Vercel Project Settings.',
      };
    }
    return { ok: true, projectId: cleaned };
  }

  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
        projectId?: string;
      };
      const cleaned = cleanEnvValue(parsed.projectId);
      if (cleaned && !PLACEHOLDER_VALUES.has(cleaned) && PROJECT_ID_RE.test(cleaned)) {
        return { ok: true, projectId: cleaned };
      }
    }
  } catch {
    // Ignore local file read errors in serverless bundles
  }

  return { ok: true, projectId: DEFAULT_FIREBASE_PROJECT_ID };
}

function getFirebaseAdminApp():
  | { ok: true; app: App; projectId: string }
  | { ok: false; status: number; error: string } {
  const resolved = resolveFirebaseProjectId();
  if (!resolved.ok) {
    return { ok: false, status: 503, error: resolved.error };
  }

  const { projectId } = resolved;
  const existing = getApps().find(app => app.name === RESUME_ADMIN_APP_NAME);
  if (existing) {
    if (existing.options.projectId === projectId) {
      return { ok: true, app: existing, projectId };
    }
  }

  try {
    // verifyIdToken() validates JWT signatures against Google's public x509 certs
    // and requires only projectId — no service account private key or IAM role needed.
    const appName = existing
      ? `${RESUME_ADMIN_APP_NAME}-${projectId}`
      : RESUME_ADMIN_APP_NAME;
    const namedExisting = getApps().find(app => app.name === appName);
    const app = namedExisting ?? initializeApp({ projectId }, appName);
    return { ok: true, app, projectId };
  } catch (err) {
    console.error(
      '[resume-auth] Firebase Admin initialization failed:',
      err instanceof Error ? err.message : 'Unknown error'
    );
    return {
      ok: false,
      status: 503,
      error:
        'Firebase Admin authentication could not initialize on the server. Verify FIREBASE_PROJECT_ID in Vercel environment variables.',
    };
  }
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
  const match =
    /^Bearer\s+([A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+)$/.exec(
      raw.trim()
    );
  return match ? match[1] : null;
}

export function getExpectedOwnerIdentity(): {
  ownerUid: string;
  ownerEmail: string;
} {
  const envUid =
    cleanEnvValue(process.env.OWNER_UID) ||
    cleanEnvValue(process.env.VITE_OWNER_UID);
  const ownerUid =
    envUid && !PLACEHOLDER_VALUES.has(envUid) ? envUid : DEFAULT_OWNER_UID;

  const envEmail = cleanEnvValue(process.env.OWNER_EMAIL).toLowerCase();
  const ownerEmail = envEmail || DEFAULT_OWNER_EMAIL;

  return { ownerUid, ownerEmail };
}

/**
 * Pure owner-claim authorization check against verified Firebase ID token claims.
 * Enforces: email_verified === true, exact owner UID match, and exact owner email match.
 */
export function evaluateOwnerClaims(
  claims: Pick<DecodedIdToken, 'uid' | 'email' | 'email_verified'>,
  expected: { ownerUid: string; ownerEmail: string } = getExpectedOwnerIdentity()
): { ok: true; uid: string; email: string } | { ok: false; status: number; error: string } {
  if (claims.email_verified !== true) {
    return {
      ok: false,
      status: 403,
      error:
        'Your Firebase owner account email must be verified before managing resumes.',
    };
  }

  const callerUid = typeof claims.uid === 'string' ? claims.uid.trim() : '';
  if (!callerUid || callerUid !== expected.ownerUid) {
    return {
      ok: false,
      status: 403,
      error:
        'Forbidden: this authenticated account UID is not authorized as the portfolio owner.',
    };
  }

  const callerEmail = (claims.email || '').trim().toLowerCase();
  if (!callerEmail || callerEmail !== expected.ownerEmail.toLowerCase()) {
    return {
      ok: false,
      status: 403,
      error:
        'Forbidden: this authenticated account email is not authorized as the portfolio owner.',
    };
  }

  return {
    ok: true,
    uid: callerUid,
    email: callerEmail,
  };
}

function classifyVerifyIdTokenError(err: unknown): {
  status: number;
  error: string;
} {
  const code =
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    typeof (err as { code?: unknown }).code === 'string'
      ? (err as { code: string }).code
      : '';
  const message = err instanceof Error ? err.message : '';
  const lower = `${code} ${message}`.toLowerCase();

  if (code === 'auth/id-token-expired' || lower.includes('token has expired')) {
    return {
      status: 401,
      error: 'Your owner sign-in session expired. Please refresh or sign in again.',
    };
  }

  if (code === 'auth/id-token-revoked') {
    return {
      status: 401,
      error: 'Your owner sign-in session was revoked. Please sign in again.',
    };
  }

  if (
    lower.includes('incorrect "aud"') ||
    lower.includes('incorrect "iss"') ||
    lower.includes('audience')
  ) {
    return {
      status: 401,
      error:
        'Firebase project mismatch while verifying your sign-in token. Ensure FIREBASE_PROJECT_ID in Vercel matches your frontend Firebase project.',
    };
  }

  if (
    lower.includes('enotfound') ||
    lower.includes('etimedout') ||
    lower.includes('econnrefused') ||
    lower.includes('fetch') ||
    lower.includes('network') ||
    lower.includes('public key')
  ) {
    return {
      status: 503,
      error:
        'Could not reach Google authentication servers to verify your token. Please retry in a moment.',
    };
  }

  return {
    status: 401,
    error:
      'Your owner authentication token is invalid or expired. Please sign in again.',
  };
}

/**
 * Verifies the caller's Firebase ID token server-side using Firebase Admin SDK
 * and enforces verified email + configured owner UID + owner email lock.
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

  const adminInit = getFirebaseAdminApp();
  if (!adminInit.ok) {
    return {
      ok: false,
      status: adminInit.status,
      error: adminInit.error,
    };
  }

  let decoded: DecodedIdToken;
  try {
    decoded = await getAuth(adminInit.app).verifyIdToken(idToken);
  } catch (err) {
    const classified = classifyVerifyIdTokenError(err);
    console.warn(
      '[resume-auth] Firebase ID token verification failed:',
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : 'unknown-error'
    );
    return {
      ok: false,
      status: classified.status,
      error: classified.error,
    };
  }

  const claimCheck = evaluateOwnerClaims(decoded);
  if (!claimCheck.ok) {
    return claimCheck;
  }

  return {
    ok: true,
    uid: claimCheck.uid,
    email: claimCheck.email,
    token: decoded,
  };
}

