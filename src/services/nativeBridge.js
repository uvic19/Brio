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
