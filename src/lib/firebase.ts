import { initializeApp, getApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  setPersistence,
  type Auth,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  type Firestore,
} from 'firebase/firestore';
import { getStorage, type FirebaseStorage } from 'firebase/storage';
import appletConfig from '../../firebase-applet-config.json';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

interface ResolvedFirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  firestoreDatabaseId?: string;
  source: 'env' | 'applet-config' | 'unconfigured';
}

function readEnv(key: string): string {
  const val = (import.meta.env as Record<string, string | undefined>)[key];
  return typeof val === 'string' ? val.trim() : '';
}

function resolveFirebaseConfig(): ResolvedFirebaseConfig {
  const envApiKey = readEnv('VITE_FIREBASE_API_KEY');
  const envProjectId = readEnv('VITE_FIREBASE_PROJECT_ID');

  // If Vercel / local .env provides explicit public Firebase web config, prefer it.
  if (envApiKey && envProjectId) {
    return {
      apiKey: envApiKey,
      authDomain:
        readEnv('VITE_FIREBASE_AUTH_DOMAIN') || `${envProjectId}.firebaseapp.com`,
      projectId: envProjectId,
      storageBucket:
        readEnv('VITE_FIREBASE_STORAGE_BUCKET') ||
        `${envProjectId}.firebasestorage.app`,
      messagingSenderId: readEnv('VITE_FIREBASE_MESSAGING_SENDER_ID'),
      appId: readEnv('VITE_FIREBASE_APP_ID'),
      firestoreDatabaseId: readEnv('VITE_FIREBASE_DATABASE_ID') || undefined,
      source: 'env',
    };
  }

  // Fallback to AI Studio provisioned firebase-applet-config.json
  const cfg = appletConfig as Partial<ResolvedFirebaseConfig>;
  if (
    cfg.apiKey &&
    cfg.projectId &&
    cfg.projectId !== 'remixed-project-id'
  ) {
    return {
      apiKey: cfg.apiKey,
      authDomain: cfg.authDomain || `${cfg.projectId}.firebaseapp.com`,
      projectId: cfg.projectId,
      storageBucket:
        cfg.storageBucket || `${cfg.projectId}.firebasestorage.app`,
      messagingSenderId: cfg.messagingSenderId || '',
      appId: cfg.appId || '',
      firestoreDatabaseId: cfg.firestoreDatabaseId || undefined,
      source: 'applet-config',
    };
  }

  return {
    apiKey: '',
    authDomain: '',
    projectId: '',
    storageBucket: '',
    messagingSenderId: '',
    appId: '',
    source: 'unconfigured',
  };
}

export const firebaseConfigMeta = resolveFirebaseConfig();
export const isFirebaseConfigured = firebaseConfigMeta.source !== 'unconfigured';

let firebaseApp: FirebaseApp | null = null;
let firebaseAuth: Auth | null = null;
let firestoreDb: Firestore | null = null;
let firebaseStorage: FirebaseStorage | null = null;

if (isFirebaseConfigured) {
  firebaseApp =
    getApps().length > 0
      ? getApp()
      : initializeApp({
          apiKey: firebaseConfigMeta.apiKey,
          authDomain: firebaseConfigMeta.authDomain,
          projectId: firebaseConfigMeta.projectId,
          storageBucket: firebaseConfigMeta.storageBucket,
          messagingSenderId: firebaseConfigMeta.messagingSenderId,
          appId: firebaseConfigMeta.appId,
        });

  firebaseAuth = getAuth(firebaseApp);
  setPersistence(firebaseAuth, browserLocalPersistence).catch(() => {
    // Fallback to default persistence if browser blocks local storage persistence
  });

  firestoreDb = firebaseConfigMeta.firestoreDatabaseId
    ? getFirestore(firebaseApp, firebaseConfigMeta.firestoreDatabaseId)
    : getFirestore(firebaseApp);

  firebaseStorage = getStorage(firebaseApp);
}

export const app = firebaseApp;
export const auth = firebaseAuth;
export const db = firestoreDb;
export const storage = firebaseStorage;

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
  rethrow = true
): FirestoreErrorInfo {
  const user = auth?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: user?.uid ?? null,
      email: user?.email ?? null,
      emailVerified: user?.emailVerified ?? null,
      isAnonymous: user?.isAnonymous ?? null,
      tenantId: user?.tenantId ?? null,
      providerInfo:
        user?.providerData?.map(provider => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  if (rethrow) {
    throw new Error(JSON.stringify(errInfo));
  }
  return errInfo;
}

export function classifyFirebaseError(error: unknown): string {
  const raw =
    error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  const code =
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof (error as { code?: unknown }).code === 'string'
      ? (error as { code: string }).code
      : '';

  const combined = `${code} ${raw}`.toLowerCase();

  if (
    combined.includes('auth/invalid-credential') ||
    combined.includes('auth/wrong-password') ||
    combined.includes('auth/user-not-found') ||
    combined.includes('auth/invalid-email')
  ) {
    return 'Invalid owner credentials. Verify your Firebase account and try again.';
  }
  if (combined.includes('auth/too-many-requests')) {
    return 'Too many failed sign-in attempts. Please wait a few minutes and try again.';
  }
  if (combined.includes('auth/popup-closed-by-user')) {
    return 'Sign-in popup was closed before completion.';
  }
  if (combined.includes('auth/operation-not-allowed')) {
    return 'This sign-in provider is not enabled in Firebase Authentication Console yet.';
  }
  if (combined.includes('auth/unauthorized-domain')) {
    return 'This domain is not yet allowlisted in Firebase Authentication Authorized Domains.';
  }
  if (combined.includes('auth/network-request-failed')) {
    return 'Network error while contacting Firebase Authentication. Check your connection.';
  }
  if (combined.includes('permission-denied') || combined.includes('permission_denied')) {
    return 'Permission denied by Firebase security rules. Ensure you are signed in as the configured owner.';
  }
  if (combined.includes('unauthenticated')) {
    return 'Your owner session has expired. Please sign in again to continue.';
  }
  if (combined.includes('resource-exhausted') || combined.includes('quota')) {
    return 'Firebase quota limit reached. Your unsaved draft is preserved — try again after quota resets.';
  }
  if (combined.includes('unavailable') || combined.includes('client is offline')) {
    return 'Firebase is temporarily unreachable. Your draft is preserved locally until connection returns.';
  }
  if (combined.includes('storage/unauthorized')) {
    return 'Storage upload denied by Firebase Storage security rules. Verify owner permissions and storage.rules deployment.';
  }
  if (combined.includes('storage/canceled')) {
    return 'File upload was cancelled.';
  }
  if (combined.includes('storage/retry-limit-exceeded')) {
    return 'Upload timed out due to network interruption. Please retry.';
  }
  if (combined.includes('storage/bucket-not-found') || combined.includes('storage/unknown')) {
    return 'Firebase Storage bucket is not enabled or unreachable. Enable Storage in Firebase Console and deploy storage.rules.';
  }

  return 'Unable to complete the Firebase request. Please retry in a moment.';
}

// Startup connectivity verification per Firebase integration guidelines
let connectionChecked = false;
async function testConnection() {
  if (connectionChecked || !db || typeof window === 'undefined') return;
  connectionChecked = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
