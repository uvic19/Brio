import { registerPlugin } from '@capacitor/core';
import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { collection, doc, getDoc, getDocs, getFirestore, onSnapshot, setDoc, writeBatch } from 'firebase/firestore';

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
    const raw = localStorage.getItem(YT_TOKEN_KEY);
    if (!raw) return '';
    const parsed = JSON.parse(raw);
    if (parsed?.token && parsed?.expiresAt > Date.now()) {
      return parsed.token;
    }
    localStorage.removeItem(YT_TOKEN_KEY);
    return '';
  } catch {
    return '';
  }
}

function storeYouTubeToken(accessToken) {
  if (!accessToken) return;
  try {
    // Google OAuth access tokens expire in ~60 min; cache for 55 min across reloads/restarts
    localStorage.setItem(
      YT_TOKEN_KEY,
      JSON.stringify({ token: accessToken, expiresAt: Date.now() + 55 * 60 * 1000 })
    );
  } catch {
    // Ignore storage errors
  }
}

export async function completeBrowserOAuthPopup(includeYouTubeScope = true) {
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
  return {
    idToken: credential?.idToken || '',
    accessToken: credential?.accessToken || '',
  };
}

export async function signInWithGoogle(includeYouTubeScope = true) {
  const services = getFirebaseServices();
  if (!services) {
    throw new Error('Firebase is not configured. Add VITE_FIREBASE_* keys to .env');
  }

  if (typeof window !== 'undefined' && window.brioDesktop?.signInViaBrowser) {
    const { idToken, accessToken } = await window.brioDesktop.signInViaBrowser();
    const credential = GoogleAuthProvider.credential(idToken, accessToken || undefined);
    const result = await signInWithCredential(services.auth, credential);
    storeYouTubeToken(accessToken);
    return result.user;
  }

  if (typeof window !== 'undefined' && window.Capacitor?.isNativePlatform?.()) {
    const BrioMedia = registerPlugin('BrioMedia');
    const accentColor =
      getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#fda4af';
    const { idToken, accessToken } = await BrioMedia.signInViaBrowser({
      apiKey: firebaseConfig.apiKey,
      authDomain: firebaseConfig.authDomain,
      projectId: firebaseConfig.projectId,
      appId: firebaseConfig.appId,
      accentColor,
    });
    const credential = GoogleAuthProvider.credential(idToken, accessToken || undefined);
    let result;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      if (document.visibilityState !== 'visible') {
        await new Promise((r) => setTimeout(r, 450));
      }
      try {
        result = await signInWithCredential(services.auth, credential);
        break;
      } catch (err) {
        if (err?.code !== 'auth/network-request-failed' || attempt === 2) throw err;
        await new Promise((r) => setTimeout(r, 600));
      }
    }
    storeYouTubeToken(accessToken);
    return result.user;
  }

  const provider = new GoogleAuthProvider();
  if (includeYouTubeScope) {
    provider.addScope('https://www.googleapis.com/auth/youtube.readonly');
  }
  const result = await signInWithPopup(services.auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  storeYouTubeToken(credential?.accessToken);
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
    localStorage.removeItem(YT_TOKEN_KEY);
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
  const snapshotRef = doc(services.db, 'users', userId, 'library', 'snapshot');
  const snapshotDoc = await getDoc(snapshotRef);
  if (snapshotDoc.exists()) {
    const payload = snapshotDoc.data();
    if (Array.isArray(payload?.tracks)) return payload.tracks;
  }
  // One-time migration from legacy per-track subcollection to 1-doc snapshot
  const snap = await getDocs(collection(services.db, 'users', userId, 'tracks'));
  const legacyTracks = snap.docs.map((d) => ({ videoId: d.id, ...d.data() }));
  if (legacyTracks.length > 0) {
    await saveUserLibrarySnapshot(userId, legacyTracks);
  }
  return legacyTracks;
}

// ponytail: 1-doc snapshot holds ~3,500 tracks under Firestore's 1MB limit; shard if library exceeds 3,000 tracks
export async function saveUserLibrarySnapshot(userId, tracks = []) {
  const services = getFirebaseServices();
  if (!services || !userId) return;
  const snapshotRef = doc(services.db, 'users', userId, 'library', 'snapshot');
  await setDoc(snapshotRef, { tracks, count: tracks.length, updatedAt: Date.now() });
}

export async function saveTrackUpdate(userId, track, allTracks = null) {
  const services = getFirebaseServices();
  if (!services || !userId || !track?.videoId) return;
  if (Array.isArray(allTracks)) {
    await saveUserLibrarySnapshot(userId, allTracks);
    return;
  }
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

export async function publishDeviceHandoff(userId, payload) {
  const services = getFirebaseServices();
  if (!services || !userId || !payload?.deviceId) return;
  const ref = doc(services.db, 'users', userId, 'playback', 'deviceHandoff');
  await setDoc(ref, { ...payload, updatedAt: Date.now() }, { merge: true });
}

export async function fetchUserPreferences(userId) {
  const services = getFirebaseServices();
  if (!services || !userId) return null;
  const snap = await getDoc(doc(services.db, 'users', userId, 'playback', 'preferences'));
  return snap.exists() ? snap.data() : null;
}

export async function saveUserPreferences(userId, prefs) {
  const services = getFirebaseServices();
  if (!services || !userId || !prefs) return;
  const ref = doc(services.db, 'users', userId, 'playback', 'preferences');
  await setDoc(ref, { ...prefs, updatedAt: Date.now() }, { merge: true });
}

export function subscribeUserPreferences(userId, onChange) {
  const services = getFirebaseServices();
  if (!services || !userId) return () => {};
  const ref = doc(services.db, 'users', userId, 'playback', 'preferences');
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) onChange?.(snap.data());
    },
    () => {
      // Ignore transient snapshot listener errors
    },
  );
}

export function subscribeDeviceHandoff(userId, onChange) {
  const services = getFirebaseServices();
  if (!services || !userId) return () => {};
  const ref = doc(services.db, 'users', userId, 'playback', 'deviceHandoff');
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) onChange?.(snap.data());
    },
    () => {
      // Ignore transient snapshot listener errors
    },
  );
}
