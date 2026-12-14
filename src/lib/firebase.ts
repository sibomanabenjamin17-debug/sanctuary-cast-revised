import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import {
  doc,
  enableNetwork,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

function createFirestoreInstance(): Firestore {
  const databaseId = firebaseConfig.firestoreDatabaseId;
  if (typeof window === 'undefined') {
    return getFirestore(app, databaseId);
  }
  try {
    // Force long-polling in browser contexts so buffering proxies, antivirus TLS
    // inspection, mobile ISP gateways, and embedded iframes do not stall WebChannel
    // streaming requests until the 10-second offline timeout.
    return initializeFirestore(
      app,
      {
        experimentalForceLongPolling: true,
        experimentalLongPollingOptions: { timeoutSeconds: 20 },
        ignoreUndefinedProperties: true,
      },
      databaseId,
    );
  } catch {
    return getFirestore(app, databaseId);
  }
}

export const db = createFirestoreInstance();
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function isFirestoreOfflineError(error: unknown): boolean {
  if (!error) return false;
  const code = typeof error === 'object' && 'code' in error ? String((error as { code?: unknown }).code) : '';
  if (code === 'unavailable') return true;
  const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return (
    msg.includes('the client is offline') ||
    msg.includes('could not reach cloud firestore') ||
    msg.includes('backend didn\'t respond') ||
    msg.includes('failed to get document from server')
  );
}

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

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function signOutUser() {
  return signOut(auth);
}

async function verifyFirestoreConfigViaRest(): Promise<'ok' | 'misconfigured' | 'unreachable'> {
  if (typeof fetch === 'undefined') return 'unreachable';
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), 8000);
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      firebaseConfig.projectId,
    )}/databases/${encodeURIComponent(
      firebaseConfig.firestoreDatabaseId,
    )}/documents/test/connection?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
    const resp = await fetch(url, { signal: controller.signal });
    // 403 PERMISSION_DENIED confirms database exists, rules are active, and network is reachable
    if (resp.status === 200 || resp.status === 403) return 'ok';
    if (resp.status === 400 || resp.status === 404) return 'misconfigured';
    return 'unreachable';
  } catch {
    return 'unreachable';
  } finally {
    globalThis.clearTimeout(timer);
  }
}

// Startup connectivity verification per Firebase skill guidelines
let connectionChecked = false;
let onlineRetryAttached = false;

function scheduleOnlineRetry() {
  if (onlineRetryAttached || typeof window === 'undefined') return;
  onlineRetryAttached = true;
  window.addEventListener(
    'online',
    () => {
      onlineRetryAttached = false;
      connectionChecked = false;
      void enableNetwork(db)
        .catch(() => {})
        .finally(() => {
          void testFirestoreConnection();
        });
    },
    { once: true },
  );
}

export async function testFirestoreConnection() {
  if (connectionChecked) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    scheduleOnlineRetry();
    return;
  }
  connectionChecked = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        scheduleOnlineRetry();
        return;
      }
      const probe = await verifyFirestoreConfigViaRest();
      if (probe === 'misconfigured') {
        console.error('Please check your Firebase configuration.');
      } else if (probe === 'ok') {
        console.warn('Cloud Firestore responded slowly on startup; continuing while reconnecting.');
        void enableNetwork(db).catch(() => {});
      } else {
        console.warn('Cloud Firestore is temporarily unreachable; running in local offline mode.');
        scheduleOnlineRetry();
      }
    }
    // Expected permission-denied on default-deny test doc confirms online reachability
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    void enableNetwork(db).catch(() => {});
  });
}

void testFirestoreConnection();
