import { LiveUpdate } from '@capawesome/capacitor-live-update';

const LIVE_UPDATE_MANIFEST_URL = `${(
  import.meta.env.VITE_API_BASE_URL || 'https://brio.kridleapps.dev'
).replace(/\/$/, '')}/api/live-update`;
const REQUEST_TIMEOUT_MS = 10000;
let readyPromise;

function getLiveUpdateError(error) {
  if (error?.name === 'AbortError') return new Error('The update check timed out. Check your internet connection and try again.');
  if (error instanceof TypeError) return new Error('The update server could not be reached. Check your internet connection and try again.');
  return error;
}

function normalizeChecksumToHex(checksum) {
  const raw = String(checksum || '').trim();
  if (/^[a-f0-9]{64}$/i.test(raw)) return raw.toLowerCase();
  if (/^[A-Za-z0-9+/]{43}=$/.test(raw) && typeof atob === 'function') {
    const bin = atob(raw);
    let hex = '';
    for (let i = 0; i < bin.length; i += 1) {
      hex += bin.charCodeAt(i).toString(16).padStart(2, '0');
    }
    return hex.toLowerCase();
  }
  return '';
}

export function validateLiveUpdateManifest(manifest, nativeVersionCode) {
  if (!manifest || !/^v\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(manifest.bundleId || '')) {
    throw new Error('The live-update manifest has an invalid bundle version.');
  }
  const expectedPath = `/uvic19/Brio/releases/download/${encodeURIComponent(manifest.bundleId)}/Brio-live-update.zip`;
  let bundleUrl;
  try {
    bundleUrl = new URL(manifest.url);
  } catch {
    throw new Error('The live-update manifest has an invalid bundle URL.');
  }
  if (bundleUrl.origin !== 'https://github.com' || bundleUrl.pathname !== expectedPath) {
    throw new Error('The live-update bundle is not hosted by the Brio GitHub releases.');
  }
  const hexChecksum = normalizeChecksumToHex(manifest.checksum);
  if (!hexChecksum) {
    throw new Error('The live-update manifest has an invalid checksum.');
  }
  if (!Number.isSafeInteger(manifest.nativeVersionCode) || manifest.nativeVersionCode !== Number(nativeVersionCode)) {
    throw new Error('This live update requires a different Android app version. Install the matching APK first.');
  }
  return { ...manifest, checksum: hexChecksum };
}

export async function initializeLiveUpdates() {
  if (!readyPromise) readyPromise = LiveUpdate.ready();
  return readyPromise;
}

export function listenForLiveUpdateProgress(onProgress) {
  return LiveUpdate.addListener('downloadBundleProgress', ({ progress }) => {
    onProgress(Math.round(progress * 100));
  });
}

export async function checkAndroidLiveUpdate() {
  const [versionResult, currentResult, nextResult] = await Promise.all([
    LiveUpdate.getVersionCode(),
    LiveUpdate.getCurrentBundle(),
    LiveUpdate.getNextBundle(),
  ]);
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(new Error('Live-update check timed out.')), REQUEST_TIMEOUT_MS);

  try {
    let response;
    try {
      response = await fetch(LIVE_UPDATE_MANIFEST_URL, { signal: controller.signal });
    } catch (error) {
      throw getLiveUpdateError(error);
    }
    if (response.status === 204) return { status: 'not-available' };
    if (!response.ok) {
      let detail = '';
      try {
        detail = (await response.json())?.error || '';
      } catch {
        // The endpoint may return an empty error response.
      }
      throw new Error(detail || `Live-update check failed (HTTP ${response.status}).`);
    }

    const manifest = validateLiveUpdateManifest(await response.json(), versionResult.versionCode);
    if (manifest.bundleId === currentResult.bundleId) {
      return { status: 'not-available', version: manifest.bundleId };
    }
    if (manifest.bundleId === nextResult.bundleId) {
      return { status: 'downloaded', version: manifest.bundleId };
    }

    await LiveUpdate.downloadBundle({
      bundleId: manifest.bundleId,
      checksum: manifest.checksum,
      url: manifest.url,
    });
    await LiveUpdate.setNextBundle({ bundleId: manifest.bundleId });
    return { status: 'downloaded', version: manifest.bundleId };
  } finally {
    clearTimeout(timeoutId);
  }
}

export function applyAndroidLiveUpdate() {
  return LiveUpdate.reload();
}
