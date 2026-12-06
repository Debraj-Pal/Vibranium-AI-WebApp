import { initializeApp, getApps, deleteApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const AI_STUDIO_DEFAULT_PROJECT = 'stone-ivy-zttsj';
const AI_STUDIO_DEFAULT_DB = 'ai-studio-e02cd6e0-fb0b-404c-a861-2b79907bb840';

const cleanVal = (val?: string): string => {
  if (!val || typeof val !== 'string') return '';
  return val.trim().replace(/^["']+|["']+$/g, '').trim();
};

const resolveFirestoreDatabaseId = (projectId: string, rawDbId?: string): string | undefined => {
  const cleaned = cleanVal(rawDbId);
  if (projectId === AI_STUDIO_DEFAULT_PROJECT) {
    return cleaned && cleaned !== '(default)' ? cleaned : AI_STUDIO_DEFAULT_DB;
  }
  if (cleaned && cleaned !== '(default)' && cleaned !== AI_STUDIO_DEFAULT_DB) {
    return cleaned;
  }
  return undefined;
};

const metaEnv = (import.meta as any).env || {};

const currentProjectId = cleanVal(metaEnv.VITE_FIREBASE_PROJECT_ID) || 'vibranium-web-app';
const defaultFirebaseConfig = {
  apiKey: cleanVal(metaEnv.VITE_FIREBASE_API_KEY),
  authDomain: cleanVal(metaEnv.VITE_FIREBASE_AUTH_DOMAIN),
  projectId: currentProjectId,
  storageBucket: cleanVal(metaEnv.VITE_FIREBASE_STORAGE_BUCKET),
  messagingSenderId: cleanVal(metaEnv.VITE_FIREBASE_MESSAGING_SENDER_ID),
  appId: cleanVal(metaEnv.VITE_FIREBASE_APP_ID)
};

const defaultDbId = resolveFirestoreDatabaseId(currentProjectId, metaEnv.VITE_FIREBASE_DATABASE_ID);

// Initialize statically with default configurations first to prevent load-time errors
let appInstance = initializeApp(defaultFirebaseConfig);
export let db = defaultDbId ? getFirestore(appInstance, defaultDbId) : getFirestore(appInstance);
export let auth = getAuth(appInstance);

// Runtime helper to update/re-initialize Firebase configuration dynamically
export async function initFirebaseWithConfig(config: {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  databaseId?: string;
}) {
  try {
    const apps = getApps();
    if (apps.length > 0) {
      await Promise.all(apps.map(app => deleteApp(app)));
    }
    const cleanProjectId = cleanVal(config.projectId) || 'vibranium-web-app';
    const cleanConfig = {
      apiKey: cleanVal(config.apiKey),
      authDomain: cleanVal(config.authDomain),
      projectId: cleanProjectId,
      storageBucket: cleanVal(config.storageBucket),
      messagingSenderId: cleanVal(config.messagingSenderId),
      appId: cleanVal(config.appId),
    };
    const resolvedDbId = resolveFirestoreDatabaseId(cleanProjectId, config.databaseId);

    appInstance = initializeApp(cleanConfig);
    db = resolvedDbId ? getFirestore(appInstance, resolvedDbId) : getFirestore(appInstance);
    auth = getAuth(appInstance);
    console.log('[Firebase] Initialized runtime config:', cleanProjectId, 'db:', resolvedDbId || '(default)');
  } catch (err) {
    console.error('[Firebase] Error re-initializing with dynamic config:', err);
  }
}


