/**
 * Unified playback & playlist sync bridge across Web, Electron, and Capacitor (Android Media3).
 */
export function getRuntimePlatform() {
  if (typeof window !== 'undefined' && window.brioDesktop) return 'electron';
  if (typeof window !== 'undefined' && window.Capacitor?.isNativePlatform?.()) return 'capacitor';
  return 'web';
}

function getApiBaseUrl() {
  if (getRuntimePlatform() === 'capacitor') {
    return (import.meta.env.VITE_API_BASE_URL || 'https://brio.kridleapps.dev').replace(/\/$/, '');
  }
  return '';
}

export async function syncRemotePlaylist(playlistId, onProgress = null) {
  if (typeof window !== 'undefined' && window.brioDesktop?.syncPlaylist) {
    return window.brioDesktop.syncPlaylist(playlistId);
  }

  const response = await fetch(
    `${getApiBaseUrl()}/api/yt-playlist?list=${encodeURIComponent(playlistId)}&stream=1`
  );
  const contentType = response.headers.get('content-type') || '';

  if (contentType.includes('text/event-stream') && response.body) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let finalTracks = [];

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n\n');
      buffer = lines.pop() || '';

      for (const block of lines) {
        const line = block.trim();
        if (!line.startsWith('data:')) continue;
        const event = JSON.parse(line.slice(5).trim());
        if (event.type === 'progress') onProgress?.(event);
        if (event.type === 'error') throw new Error(event.error || 'Failed to fetch playlist.');
        if (event.type === 'done') finalTracks = event.tracks || [];
      }
    }
    return finalTracks;
  }

  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload?.error || 'Failed to fetch YouTube Music playlist.');
  }
  return payload.tracks || [];
}

export async function searchRemoteTracks(query, limit = 25) {
  const trimmed = String(query || '').trim();
  if (!trimmed) return [];
  if (typeof window !== 'undefined' && window.brioDesktop?.searchTracks) {
    return window.brioDesktop.searchTracks(trimmed, limit);
  }
  const response = await fetch(
    `${getApiBaseUrl()}/api/yt-search?q=${encodeURIComponent(trimmed)}&limit=${encodeURIComponent(limit)}`,
  );
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload?.error || 'YouTube Music search failed.');
  }
  return payload.tracks || [];
}

export async function searchRemotePlaylists(query, limit = 16) {
  const trimmed = String(query || '').trim();
  if (!trimmed) return [];
  if (typeof window !== 'undefined' && window.brioDesktop?.searchPlaylists) {
    return window.brioDesktop.searchPlaylists(trimmed, limit);
  }
  const response = await fetch(
    `${getApiBaseUrl()}/api/yt-playlists?q=${encodeURIComponent(trimmed)}&limit=${encodeURIComponent(limit)}`,
  );
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload?.error || 'YouTube Music playlist search failed.');
  }
  return payload.playlists || [];
}

export async function searchRemoteArtists(query, limit = 6) {
  const trimmed = String(query || '').trim();
  if (!trimmed) return [];
  try {
    const response = await fetch(
      `${getApiBaseUrl()}/api/yt-browse?kind=search_artist&q=${encodeURIComponent(trimmed)}`,
    );
    if (!response.ok) return [];
    const payload = await response.json();
    return Array.isArray(payload?.artists) ? payload.artists.slice(0, limit) : [];
  } catch {
    return [];
  }
}

export async function searchRemoteVideoForTrack(track) {
  const payload = {
    videoId: track?.videoId || '',
    artist: track?.artist || '',
    title: track?.title || '',
    durationSec: track?.durationSec || 0,
  };
  if (!payload.videoId || !payload.artist || !payload.title) return null;

  if (typeof window !== 'undefined' && window.brioDesktop?.searchVideoForTrack) {
    return window.brioDesktop.searchVideoForTrack(payload);
  }

  const response = await fetch(`${getApiBaseUrl()}/api/yt-video-search`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result?.error || 'Video search failed.');
  return result.video || null;
}

export async function resolveTrackStream(videoId) {
  if (typeof window !== 'undefined' && window.brioDesktop?.resolveStreamUrl) {
    return window.brioDesktop.resolveStreamUrl(videoId);
  }
  return null;
}

export function updateDesktopTrayTitle(title) {
  if (typeof window !== 'undefined' && window.brioDesktop?.updateTrayTitle) {
    window.brioDesktop.updateTrayTitle(title);
  }
}

export function updateDesktopTray(payload) {
  if (typeof window !== 'undefined' && window.brioDesktop?.updateTray) {
    window.brioDesktop.updateTray(payload);
  }
}

export async function getYouTubeSessionStatus() {
  if (typeof window !== 'undefined' && window.brioDesktop?.getYtmStatus) {
    return window.brioDesktop.getYtmStatus();
  }
  return { connected: false };
}

export async function connectYouTubeMusic() {
  if (typeof window !== 'undefined' && window.brioDesktop?.connectYtm) {
    return window.brioDesktop.connectYtm();
  }
  throw new Error('YouTube Music sign-in is only supported on Electron and Android.');
}

export async function disconnectYouTubeMusic() {
  if (typeof window !== 'undefined' && window.brioDesktop?.disconnectYtm) {
    return window.brioDesktop.disconnectYtm();
  }
  return { connected: false };
}

async function fetchWebBrowse(kind, opts = {}) {
  const qs = new URLSearchParams({ kind });
  if (opts.hl) qs.set('hl', opts.hl);
  if (opts.gl) qs.set('gl', opts.gl);
  if (opts.params) qs.set('params', opts.params);
  if (opts.browseId) qs.set('browseId', opts.browseId);
  const res = await fetch(`${getApiBaseUrl()}/api/yt-browse?${qs.toString()}`);
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(`Browse ${kind} returned non-JSON response (${res.status}).`);
  }
  const payload = await res.json();
  if (!res.ok) throw new Error(payload?.error || `Browse ${kind} failed.`);
  return payload;
}

export async function fetchYtmHome(opts = {}) {
  if (typeof window !== 'undefined' && window.brioDesktop?.fetchYtmHome) {
    return window.brioDesktop.fetchYtmHome(opts);
  }
  return fetchWebBrowse('home', opts);
}

export async function fetchYtmExplore(opts = {}) {
  if (typeof window !== 'undefined' && window.brioDesktop?.fetchYtmExplore) {
    return window.brioDesktop.fetchYtmExplore(opts);
  }
  return fetchWebBrowse('explore', opts);
}

export async function fetchYtmArtist(opts = {}) {
  if (typeof window !== 'undefined' && window.brioDesktop?.fetchYtmArtist) {
    return window.brioDesktop.fetchYtmArtist(opts);
  }
  return fetchWebBrowse('artist', opts);
}

export async function fetchYtmAlbum(opts = {}) {
  if (typeof window !== 'undefined' && window.brioDesktop?.fetchYtmAlbum) {
    return window.brioDesktop.fetchYtmAlbum(opts);
  }
  return fetchWebBrowse('album', opts);
}

export async function fetchYtmMood(opts = {}) {
  if (typeof window !== 'undefined' && window.brioDesktop?.fetchYtmMood) {
    return window.brioDesktop.fetchYtmMood(opts);
  }
  return fetchWebBrowse('mood', opts);
}

const artistIdCache = new Map();
export async function resolveYtmArtistId(artistName) {
  const primary = String(artistName || '').split(',')[0].split('&')[0].trim();
  if (!primary || /^unknown artist$/i.test(primary)) return null;
  const key = primary.toLowerCase();
  if (artistIdCache.has(key)) return artistIdCache.get(key);

  let browseId = null;
  if (typeof window !== 'undefined' && window.brioDesktop?.searchYtmArtistId) {
    browseId = await window.brioDesktop.searchYtmArtistId(primary);
  } else {
    const res = await fetch(`${getApiBaseUrl()}/api/yt-browse?kind=search_artist&q=${encodeURIComponent(primary)}`);
    if (res.ok) {
      const payload = await res.json();
      browseId = payload?.browseId || null;
    }
  }
  if (browseId) artistIdCache.set(key, browseId);
  return browseId;
}

export async function fetchYtmVideoCounterpart(trackOrId) {
  const payload =
    typeof trackOrId === 'string'
      ? { videoId: trackOrId, title: '', artist: '', durationSec: 0 }
      : {
          videoId: trackOrId?.videoId || '',
          title: trackOrId?.title || '',
          artist: trackOrId?.artist || '',
          durationSec: trackOrId?.durationSec || 0,
        };
  if (!payload.videoId) return [];
  if (typeof window !== 'undefined' && window.brioDesktop?.fetchYtmVideoCounterpart) {
    const res = await window.brioDesktop.fetchYtmVideoCounterpart(payload);
    return Array.isArray(res) ? res : res ? [res] : [];
  }
  return [];
}

export async function loadDesktopDeviceSettings() {
  if (typeof window !== 'undefined' && window.brioDesktop?.getDeviceSettings) {
    return window.brioDesktop.getDeviceSettings();
  }
  return null;
}

export async function saveDesktopDeviceSettings(patch) {
  if (typeof window !== 'undefined' && window.brioDesktop?.saveDeviceSettings) {
    return window.brioDesktop.saveDeviceSettings(patch);
  }
  return null;
}

export async function toggleYtmSubscribe(channelId, subscribe = true) {
  if (typeof window !== 'undefined' && window.brioDesktop?.toggleYtmSubscribe) {
    return window.brioDesktop.toggleYtmSubscribe({ channelId, subscribe });
  }
  throw new Error('Subscribing to artists requires Electron or Android.');
}

export async function fetchYtmUserPlaylists() {
  if (typeof window !== 'undefined' && window.brioDesktop?.fetchYtmPlaylists) {
    return window.brioDesktop.fetchYtmPlaylists();
  }
  return [];
}

export async function fetchYtmPlaylistDetail(browseId) {
  if (typeof window !== 'undefined' && window.brioDesktop?.fetchYtmPlaylistDetail) {
    return window.brioDesktop.fetchYtmPlaylistDetail(browseId);
  }
  return null;
}

export async function createYtmPlaylist(title, privacyStatus = 'PRIVATE') {
  if (typeof window !== 'undefined' && window.brioDesktop?.createYtmPlaylist) {
    return window.brioDesktop.createYtmPlaylist({ title, privacyStatus });
  }
  throw new Error('Creating YouTube Music playlists requires Electron or Android.');
}

export async function addToYtmPlaylist(playlistId, videoId) {
  if (typeof window !== 'undefined' && window.brioDesktop?.addToYtmPlaylist) {
    return window.brioDesktop.addToYtmPlaylist({ playlistId, videoId });
  }
  throw new Error('Editing YouTube Music playlists requires Electron or Android.');
}

export async function removeFromYtmPlaylist(playlistId, videoId, setVideoId = null) {
  if (typeof window !== 'undefined' && window.brioDesktop?.removeFromYtmPlaylist) {
    return window.brioDesktop.removeFromYtmPlaylist({ playlistId, videoId, setVideoId });
  }
  throw new Error('Editing YouTube Music playlists requires Electron or Android.');
}
