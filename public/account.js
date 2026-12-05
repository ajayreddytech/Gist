// Google sign-in (Firebase Authentication) and per-user preference sync (Cloud Firestore).
// The Firebase SDK loads from Google's CDN, so the app needs no build step.
import { firebaseConfig } from './firebase-config.js';

const SDK = 'https://www.gstatic.com/firebasejs/10.14.1';
let auth = null;
let db = null;
let sdk = null;

export const isConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);

// Calls onChange(user | null) whenever the sign-in state changes.
export async function initAccount(onChange) {
  if (!isConfigured) return false;
  const [appMod, authMod, fsMod] = await Promise.all([
    import(`${SDK}/firebase-app.js`),
    import(`${SDK}/firebase-auth.js`),
    import(`${SDK}/firebase-firestore.js`),
  ]);
  const app = appMod.initializeApp(firebaseConfig);
  auth = authMod.getAuth(app);
  db = fsMod.getFirestore(app);
  sdk = { auth: authMod, fs: fsMod };
  authMod.onAuthStateChanged(auth, (user) => {
    onChange(user ? { uid: user.uid, name: user.displayName || user.email || 'Signed in', email: user.email || '', photo: user.photoURL || '' } : null);
  });
  return true;
}

export async function signInWithGoogle() {
  const provider = new sdk.auth.GoogleAuthProvider();
  await sdk.auth.signInWithPopup(auth, provider);
}

export async function signOutUser() {
  await sdk.auth.signOut(auth);
}

// The reader's saved settings and read state: { prefs, seen }, or null if nothing is saved yet.
export async function loadCloudUser(uid) {
  const snap = await sdk.fs.getDoc(sdk.fs.doc(db, 'users', uid));
  return snap.exists() ? snap.data() : null;
}

// Calls onData(data) now and again every time the reader's data changes on any device. Returns a stop function.
export function watchCloudUser(uid, onData) {
  return sdk.fs.onSnapshot(sdk.fs.doc(db, 'users', uid), (snap) => onData(snap.exists() ? snap.data() : {}), (err) => console.error('[gist] live settings stopped', err));
}

// Saves part of the reader's data (prefs or seen). Other fields are kept.
export async function saveCloudUser(uid, patch) {
  await sdk.fs.setDoc(sdk.fs.doc(db, 'users', uid), { ...patch, updatedAt: sdk.fs.serverTimestamp() }, { merge: true });
}
