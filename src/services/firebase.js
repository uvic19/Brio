import { initializeApp } from 'firebase/app';
import { GoogleAuthProvider, getAuth, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { collection, doc, getDoc, getDocs, getFirestore, setDoc, writeBatch } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

export function isFirebaseConfigured() {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
}

let cachedServices = null;

function getFirebaseServices() {
  if (!isFirebaseConfigured()) return null;
  if (cachedServices) return cachedServices;

  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const db = getFirestore(app);
  cachedServices = { app, auth, db };
  return cachedServices;
}

const YT_TOKEN_KEY = 'brio_yt_oauth_token';

export function getStoredYouTubeToken() {
  try {
    return sessionStorage.getItem(YT_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export async function signInWithGoogle(includeYouTubeScope = true) {
  const services = getFirebaseServices();
  if (!services) {
    throw new Error('Firebase is not configured. Add VITE_FIREBASE_* keys to .env');
  }
  const provider = new GoogleAuthProvider();
  if (includeYouTubeScope) {
    provider.addScope('https://www.googleapis.com/auth/youtube.readonly');
  }
  const result = await signInWithPopup(services.auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (credential?.accessToken) {
    try {
      sessionStorage.setItem(YT_TOKEN_KEY, credential.accessToken);
    } catch {
      // Ignore storage errors
    }
  }
  return result.user;
}

export async function fetchMyYouTubePlaylists(accessToken) {
  if (!accessToken) {
    throw new Error('Reconnect Google Sign-In to grant YouTube playlist access.');
  }
  const res = await fetch(
    'https://www.googleapis.com/youtube/v3/playlists?part=snippet,contentDetails&mine=true&maxResults=50',
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  const payload = await res.json();
  if (!res.ok) {
    throw new Error(payload?.error?.message || 'Could not load YouTube playlists.');
  }
  return (payload.items || []).map((item) => ({
    id: item.id,
    title: item.snippet?.title || 'Untitled Playlist',
    itemCount: item.contentDetails?.itemCount || 0,
    artworkUrl: item.snippet?.thumbnails?.medium?.url || item.snippet?.thumbnails?.default?.url || '',
  }));
}

export async function signOutUser() {
  const services = getFirebaseServices();
  try {
    sessionStorage.removeItem(YT_TOKEN_KEY);
  } catch {
    // Ignore storage errors
  }
  if (!services) return;
  await signOut(services.auth);
}

export function subscribeToAuthChanges(callback) {
  const services = getFirebaseServices();
  if (!services) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(services.auth, callback);
}

export async function fetchUserTracks(userId) {
  const services = getFirebaseServices();
  if (!services || !userId) return [];
  const snap = await getDocs(collection(services.db, 'users', userId, 'tracks'));
  return snap.docs.map((d) => ({ videoId: d.id, ...d.data() }));
}

export async function saveTrackUpdate(userId, track) {
  const services = getFirebaseServices();
  if (!services || !userId || !track?.videoId) return;
  const ref = doc(services.db, 'users', userId, 'tracks', track.videoId);
  await setDoc(ref, track, { merge: true });
}

export async function fetchPlaybackState(userId) {
  const services = getFirebaseServices();
  if (!services || !userId) return null;
  const snap = await getDoc(doc(services.db, 'users', userId, 'playback', 'lastPlayed'));
  return snap.exists() ? snap.data() : null;
}

export async function savePlaybackState(userId, state) {
  const services = getFirebaseServices();
  if (!services || !userId || !state?.activeTrackId) return;
  const ref = doc(services.db, 'users', userId, 'playback', 'lastPlayed');
  await setDoc(ref, { ...state, updatedAt: Date.now() }, { merge: true });
}

const FIRESTORE_BATCH_LIMIT = 450;

export async function applyDeltaSyncBatch(userId, toAdd = [], toRemove = [], onProgress = null) {
  const services = getFirebaseServices();
  if (!services || !userId) return;

  const ops = [
    ...toAdd.map((track) => ({ type: 'set', track })),
    ...toRemove.map((track) => ({ type: 'delete', track })),
  ];
  const total = ops.length;
  if (total === 0) return;

  for (let i = 0; i < total; i += FIRESTORE_BATCH_LIMIT) {
    const chunk = ops.slice(i, i + FIRESTORE_BATCH_LIMIT);
    const batch = writeBatch(services.db);
    for (const op of chunk) {
      const ref = doc(services.db, 'users', userId, 'tracks', op.track.videoId);
      if (op.type === 'set') batch.set(ref, op.track, { merge: true });
      else batch.delete(ref);
    }
    await batch.commit();
    onProgress?.({ written: Math.min(total, i + chunk.length), total });
  }
}
