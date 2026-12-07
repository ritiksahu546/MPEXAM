import { initializeApp, getApps, getApp, deleteApp, FirebaseApp } from 'firebase/app';
import { getFirestore, initializeFirestore, terminate, Firestore, FirestoreSettings } from 'firebase/firestore';
import appletConfig from '../../firebase-applet-config.json';

export interface FirebaseConfigType {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  measurementId?: string;
  firestoreDatabaseId?: string;
}

function normalizeDatabaseId(rawId?: string): string | undefined {
  const cleaned = (rawId || '').trim();
  if (
    !cleaned ||
    cleaned === '(default)' ||
    cleaned === 'ai-studio-mpexamupdate-c809543d-0e47-4e0b-9dcb-d61e111aad1b'
  ) {
    return undefined;
  }
  return cleaned;
}

function resolveFirebaseConfig(): FirebaseConfigType {
  // 1. Browser / Vite build-time validated config (blocks stale legacy host env vars)
  if (typeof __MPEXAM_FIREBASE_CONFIG__ !== 'undefined' && __MPEXAM_FIREBASE_CONFIG__) {
    return {
      apiKey: __MPEXAM_FIREBASE_CONFIG__.apiKey || '',
      authDomain: __MPEXAM_FIREBASE_CONFIG__.authDomain || '',
      projectId: __MPEXAM_FIREBASE_CONFIG__.projectId || '',
      storageBucket: __MPEXAM_FIREBASE_CONFIG__.storageBucket || '',
      messagingSenderId: __MPEXAM_FIREBASE_CONFIG__.messagingSenderId || '',
      appId: __MPEXAM_FIREBASE_CONFIG__.appId || '',
      measurementId: __MPEXAM_FIREBASE_CONFIG__.measurementId || appletConfig.measurementId || 'G-FE9JTF1RKL',
      firestoreDatabaseId: normalizeDatabaseId(__MPEXAM_FIREBASE_CONFIG__.firestoreDatabaseId),
    };
  }

  // 2. Node.js / Vercel Serverless / CLI scripts: accept env overrides ONLY if projectId matches target
  const nodeEnv = typeof process !== 'undefined' && process.env ? process.env : {};
  const envProjectId = (nodeEnv.VITE_FIREBASE_PROJECT_ID || nodeEnv.FIREBASE_PROJECT_ID || '').trim();
  const useEnvOverrides = Boolean(envProjectId && envProjectId === appletConfig.projectId);

  const pick = (viteKey: string, nodeKey: string, fallbackVal?: string): string => {
    if (useEnvOverrides) {
      const val = (nodeEnv[viteKey] || nodeEnv[nodeKey] || '').trim();
      if (val) return val;
    }
    return (fallbackVal || '').trim();
  };

  return {
    apiKey: pick('VITE_FIREBASE_API_KEY', 'FIREBASE_API_KEY', appletConfig.apiKey),
    authDomain: pick('VITE_FIREBASE_AUTH_DOMAIN', 'FIREBASE_AUTH_DOMAIN', appletConfig.authDomain),
    projectId: appletConfig.projectId,
    storageBucket: pick('VITE_FIREBASE_STORAGE_BUCKET', 'FIREBASE_STORAGE_BUCKET', appletConfig.storageBucket),
    messagingSenderId: pick('VITE_FIREBASE_MESSAGING_SENDER_ID', 'FIREBASE_MESSAGING_SENDER_ID', appletConfig.messagingSenderId),
    appId: pick('VITE_FIREBASE_APP_ID', 'FIREBASE_APP_ID', appletConfig.appId),
    measurementId: appletConfig.measurementId || 'G-FE9JTF1RKL',
    firestoreDatabaseId: normalizeDatabaseId(appletConfig.firestoreDatabaseId),
  };
}

/**
 * Single authoritative Firebase configuration for project `mpexam2-c4af5`.
 * Google Analytics 4 uses the website's single official tag (`G-FE9JTF1RKL`) natively in index.html
 * without calling getAnalytics() to prevent duplicate tracking hits.
 */
export const firebaseConfig: FirebaseConfigType = resolveFirebaseConfig();

export const isFirebaseConfigured: boolean = Boolean(
  firebaseConfig.apiKey &&
  firebaseConfig.projectId &&
  firebaseConfig.appId
);

export const missingFirebaseEnvVars: string[] = [];
if (!firebaseConfig.apiKey) missingFirebaseEnvVars.push('VITE_FIREBASE_API_KEY');
if (!firebaseConfig.projectId) missingFirebaseEnvVars.push('VITE_FIREBASE_PROJECT_ID');
if (!firebaseConfig.authDomain) missingFirebaseEnvVars.push('VITE_FIREBASE_AUTH_DOMAIN');
if (!firebaseConfig.storageBucket) missingFirebaseEnvVars.push('VITE_FIREBASE_STORAGE_BUCKET');
if (!firebaseConfig.appId) missingFirebaseEnvVars.push('VITE_FIREBASE_APP_ID');

let sharedApp: FirebaseApp | null = null;
let sharedFirestore: Firestore | null = null;

/**
 * Returns the single shared FirebaseApp instance across client, API routes, and build scripts.
 */
export function getSharedFirebaseApp(): FirebaseApp | null {
  if (!isFirebaseConfigured) return null;
  if (sharedApp) return sharedApp;

  const existingApps = getApps();
  if (existingApps.length > 0) {
    sharedApp = getApp();
  } else {
    // Pass only core Web SDK fields (explicitly excluding measurementId to prevent duplicate GA4 hits)
    sharedApp = initializeApp({
      apiKey: firebaseConfig.apiKey,
      authDomain: firebaseConfig.authDomain,
      projectId: firebaseConfig.projectId,
      storageBucket: firebaseConfig.storageBucket,
      messagingSenderId: firebaseConfig.messagingSenderId,
      appId: firebaseConfig.appId,
    });
  }
  return sharedApp;
}

/**
 * Returns the single shared Firestore instance for the configured database.
 * Uses the standard `(default)` database unless a non-default database ID is explicitly configured.
 */
export function getSharedFirestore(options?: { forceLongPolling?: boolean }): Firestore | null {
  if (sharedFirestore) return sharedFirestore;
  const app = getSharedFirebaseApp();
  if (!app) return null;

  const dbId = firebaseConfig.firestoreDatabaseId;
  const useLongPolling = options?.forceLongPolling ?? typeof window !== 'undefined';

  if (useLongPolling) {
    const settings: FirestoreSettings = {
      experimentalForceLongPolling: true,
    };
    try {
      sharedFirestore = dbId
        ? initializeFirestore(app, settings, dbId)
        : initializeFirestore(app, settings);
      return sharedFirestore;
    } catch {
      // Firestore was already initialized on this FirebaseApp instance; reuse it
    }
  }

  sharedFirestore = dbId ? getFirestore(app, dbId) : getFirestore(app);
  return sharedFirestore;
}

/**
 * Cleanly terminates the shared Firestore client in Node.js CLI / build scripts
 * so Vite and tsx processes exit immediately without dangling network sockets.
 */
export async function closeSharedFirestore(): Promise<void> {
  if (sharedFirestore) {
    const instance = sharedFirestore;
    sharedFirestore = null;
    try {
      await terminate(instance);
    } catch {
      // Ignore if already terminated
    }
  }
  if (sharedApp) {
    const appToClose = sharedApp;
    sharedApp = null;
    try {
      await deleteApp(appToClose);
    } catch {
      // Ignore if already deleted
    }
  }
}
