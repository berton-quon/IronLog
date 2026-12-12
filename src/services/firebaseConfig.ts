import { initializeApp, getApps, FirebaseApp } from 'firebase/app';

/**
 * Replace these placeholders with your Firebase project config from:
 * Firebase Console -> Project Settings -> Your Apps
 *
 * Also enable Firebase App Check (Play Integrity / App Attest) and
 * Firebase AI Logic (Gemini Developer API) in the Firebase Console so
 * Gemini calls work securely without a custom backend server.
 */
const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? '',
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN ?? '',
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ?? '',
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID ?? '',
};

export function isFirebaseConfigured(): boolean {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId);
}

export function getFirebaseApp(): FirebaseApp | null {
  if (!isFirebaseConfigured()) {
    return null;
  }
  if (getApps().length > 0) {
    return getApps()[0];
  }
  return initializeApp(firebaseConfig);
}
