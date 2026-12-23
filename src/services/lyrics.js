const LRCLIB_API_URL = 'https://lrclib.net/api/get';
const LRCLIB_SEARCH_URL = 'https://lrclib.net/api/search';
const LYRICS_REQUEST_TIMEOUT_MS = 8000;

function cleanTitleForLyrics(title) {
  return String(title || '')
    .replace(/\s*\((?:From|Feat\.?|feat\.?|Official|Lyric|Audio|Video)[^)]*\)/gi, '')
    .replace(/\s*\[[^\]]*\]/g, '')
    .trim();
}

function primaryArtistForLyrics(artist) {
  return String(artist || '').split(',')[0].trim();
}

export function parseLrc(lrcText) {
  const parsed = [];
  const timestampPattern = /\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?\]/g;

  for (const rawLine of String(lrcText || '').split(/\r?\n/)) {
    const timestamps = [...rawLine.matchAll(timestampPattern)];
    if (timestamps.length === 0) continue;

    const text = rawLine.replace(timestampPattern, '').trim();
    if (!text) continue;

    timestamps.forEach((match, index) => {
      const minutes = Number(match[1]);
      const seconds = Number(match[2]);
      const fraction = match[3] ? Number(`0.${match[3]}`) * 1000 : 0;
      parsed.push({
        timeMs: Math.round((minutes * 60 + seconds) * 1000 + fraction),
        text,
        order: parsed.length + index,
      });
    });
  }

  return parsed
    .sort((a, b) => a.timeMs - b.timeMs || a.order - b.order)
    .map(({ timeMs, text }) => ({ timeMs, text }));
}

export function findActiveLyricIndex(lines, timeMs) {
  let low = 0;
  let high = lines.length - 1;
  let activeIndex = -1;

  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    if (lines[mid].timeMs <= timeMs) {
      activeIndex = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  return activeIndex;
}

export async function fetchTrackLyrics(track, { signal, timeoutMs = LYRICS_REQUEST_TIMEOUT_MS } = {}) {
  const artist = String(track?.artist || '').trim();
  const title = String(track?.title || '').trim();
  if (!artist || !title) throw new Error('Artist and title are required to look up lyrics.');

  const params = new URLSearchParams({ artist_name: artist, track_name: title });
  if (Number.isFinite(track.durationSec) && track.durationSec > 0) {
    params.set('duration', String(Math.round(track.durationSec)));
  }

  const controller = new AbortController();
  const relayAbort = () => controller.abort(signal.reason);
  signal?.addEventListener('abort', relayAbort, { once: true });
  const timeoutId = setTimeout(() => controller.abort(new Error('Lyrics request timed out.')), timeoutMs);

  try {
    const response = await fetch(`${LRCLIB_API_URL}?${params}`, { signal: controller.signal });
    let plainFallback = null;
    if (response.ok) {
      const payload = await response.json();
      const syncedLines = parseLrc(payload?.syncedLyrics);
      if (syncedLines.length > 0) return { kind: 'synced', lines: syncedLines };

      const plainLines = String(payload?.plainLyrics || '')
        .split(/\r?\n/)
        .map((text) => text.trim())
        .filter(Boolean)
        .map((text) => ({ timeMs: null, text }));
      if (plainLines.length > 0) plainFallback = { kind: 'plain', lines: plainLines };
    } else if (response.status !== 404) {
      throw new Error(`Lyrics lookup failed (HTTP ${response.status}).`);
    }

    // Fallback to LRCLIB search with cleaned title & primary artist to find synced .lrc lines
    const cleanTitle = cleanTitleForLyrics(title);
    const mainArtist = primaryArtistForLyrics(artist);
    if (cleanTitle && mainArtist) {
      const searchParams = new URLSearchParams({ track_name: cleanTitle, artist_name: mainArtist });
      const searchRes = await fetch(`${LRCLIB_SEARCH_URL}?${searchParams}`, { signal: controller.signal });
      if (searchRes.ok) {
        const candidates = await searchRes.json();
        if (Array.isArray(candidates)) {
          const syncedMatch = candidates.find((item) => parseLrc(item?.syncedLyrics).length > 0);
          if (syncedMatch) {
            return { kind: 'synced', lines: parseLrc(syncedMatch.syncedLyrics) };
          }
          if (!plainFallback) {
            const plainMatch = candidates.find((item) => String(item?.plainLyrics || '').trim());
            if (plainMatch) {
              const lines = String(plainMatch.plainLyrics)
                .split(/\r?\n/)
                .map((text) => text.trim())
                .filter(Boolean)
                .map((text) => ({ timeMs: null, text }));
              if (lines.length > 0) plainFallback = { kind: 'plain', lines };
            }
          }
        }
      }
    }

    return plainFallback || { kind: 'empty', lines: [] };
  } finally {
    clearTimeout(timeoutId);
    signal?.removeEventListener('abort', relayAbort);
  }
}
