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

// Returns the saved preferences for this user, or null if none are saved yet.
export async function loadCloudPrefs(uid) {
  const snap = await sdk.fs.getDoc(sdk.fs.doc(db, 'users', uid));
  return snap.exists() ? snap.data().prefs : null;
}

export async function saveCloudPrefs(uid, prefs) {
  await sdk.fs.setDoc(sdk.fs.doc(db, 'users', uid), { prefs, updatedAt: sdk.fs.serverTimestamp() }, { merge: true });
}
