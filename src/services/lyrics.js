const LRCLIB_API_URL = 'https://lrclib.net/api/get';
const LRCLIB_SEARCH_URL = 'https://lrclib.net/api/search';
const UNISON_LYRICS_URL = 'https://unison.betterlyrics.org/lyrics';
const LYRICS_REQUEST_TIMEOUT_MS = 8000;

export const DEFAULT_LYRICS_SOURCES = [
  { id: 'unison-rich', label: 'Unison', tier: 'Syllable Sweep', enabled: true },
  { id: 'lrclib-synced', label: 'LRCLib', tier: 'Line Sync', enabled: true },
  { id: 'lrclib-plain', label: 'LRCLib', tier: 'Plain Text', enabled: true },
];

function cleanTitleForLyrics(title) {
  return String(title || '')
    .replace(/\s*\((?:From|Feat\.?|feat\.?|Official|Lyric|Audio|Video|Reprise|Unplugged|Slowed|Reverb)[^)]*\)/gi, '')
    .replace(/\s*\[[^\]]*\]/g, '')
    .replace(/\s*[|–-]\s*(?:From|Official|Lyric|Video|Audio).*$/gi, '')
    .split(/\s*\|\s*/)[0]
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

export function findActiveWordIndex(words = [], timeMs = 0) {
  if (!Array.isArray(words) || words.length === 0) return -1;
  let low = 0;
  let high = words.length - 1;
  let active = -1;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    if (words[mid].timeMs <= timeMs) {
      active = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return active;
}

function parseTtmlTimestampMs(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  if (/^\d+(?:\.\d+)?s$/i.test(s)) {
    return Math.round(Number.parseFloat(s) * 1000);
  }
  const parts = s.split(':').map((p) => Number.parseFloat(p));
  if (parts.some((n) => !Number.isFinite(n))) return null;
  if (parts.length === 3) return Math.round((parts[0] * 3600 + parts[1] * 60 + parts[2]) * 1000);
  if (parts.length === 2) return Math.round((parts[0] * 60 + parts[1]) * 1000);
  return Math.round(parts[0] * 1000);
}

export function parseTtmlLyrics(ttmlText) {
  const raw = String(ttmlText || '');
  if (!raw.includes('<p')) return [];
  const lines = [];
  const pRegex = /<p\b([^>]*)>([\s\S]*?)<\/p>/gi;
  let pMatch;
  while ((pMatch = pRegex.exec(raw)) !== null) {
    const attrs = pMatch[1] || '';
    const inner = pMatch[2] || '';
    const beginMatch = attrs.match(/begin="([^"]+)"/i);
    const endMatch = attrs.match(/end="([^"]+)"/i);
    const timeMs = parseTtmlTimestampMs(beginMatch?.[1]);
    if (timeMs === null) continue;
    const endMs = parseTtmlTimestampMs(endMatch?.[1]);

    const words = [];
    const spanRegex = /<span\b([^>]*)>([\s\S]*?)<\/span>/gi;
    let sMatch;
    while ((sMatch = spanRegex.exec(inner)) !== null) {
      const sAttrs = sMatch[1] || '';
      const wBegin = parseTtmlTimestampMs(sAttrs.match(/begin="([^"]+)"/i)?.[1]);
      const wEnd = parseTtmlTimestampMs(sAttrs.match(/end="([^"]+)"/i)?.[1]);
      const wText = sMatch[2].replace(/<[^>]+>/g, '').trim();
      if (wText && wBegin !== null) {
        words.push({ timeMs: wBegin, endMs: wEnd, text: wText });
      }
    }

    const plainText = inner.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (!plainText) continue;
    lines.push({
      timeMs,
      endMs,
      text: plainText,
      words: words.length > 0 ? words : undefined,
    });
  }
  return lines.sort((a, b) => a.timeMs - b.timeMs);
}

export async function fetchTrackLyrics(
  track,
  { signal, timeoutMs = LYRICS_REQUEST_TIMEOUT_MS, sources = DEFAULT_LYRICS_SOURCES } = {},
) {
  const artist = String(track?.artist || '').trim();
  const title = String(track?.title || '').trim();
  if (!artist || !title) throw new Error('Artist and title are required to look up lyrics.');

  const enabledMap = new Map(sources.map((s) => [s.id, s.enabled !== false]));
  const params = new URLSearchParams({ artist_name: artist, track_name: title });
  if (Number.isFinite(track.durationSec) && track.durationSec > 0) {
    params.set('duration', String(Math.round(track.durationSec)));
  }

  const controller = new AbortController();
  const relayAbort = () => controller.abort(signal.reason);
  signal?.addEventListener('abort', relayAbort, { once: true });
  const timeoutId = setTimeout(() => controller.abort(new Error('Lyrics request timed out.')), timeoutMs);

  try {
    const cleanTitle = cleanTitleForLyrics(title);
    const mainArtist = primaryArtistForLyrics(artist);
    let plainFallback = null;

    if (enabledMap.get('unison-rich') !== false) {
      try {
        const uParams = new URLSearchParams({
          song: cleanTitle || title,
          artist: mainArtist || artist,
          duration: String(
            Number.isFinite(track.durationSec) && track.durationSec > 0
              ? Math.round(track.durationSec)
              : 0,
          ),
        });
        if (track.videoId) uParams.set('v', track.videoId);
        if (track.album) uParams.set('album', track.album);
        const uRes = await fetch(`${UNISON_LYRICS_URL}?${uParams}`, { signal: controller.signal });
        if (uRes.ok) {
          const uJson = await uRes.json();
          const ttml = parseTtmlLyrics(uJson?.ttml);
          if (ttml.length > 0) {
            const hasWords = ttml.some((l) => l.words?.length);
            return {
              kind: hasWords ? 'syllable' : 'synced',
              sourceLabel: 'Unison',
              lines: ttml,
            };
          }
          const lrc = parseLrc(uJson?.lrc);
          if (lrc.length > 0) {
            return { kind: 'synced', sourceLabel: 'Unison', lines: lrc };
          }
        }
      } catch {
        // Fall through to LRCLIB
      }
    }

    if (enabledMap.get('lrclib-synced') !== false || enabledMap.get('lrclib-plain') !== false) {
      const response = await fetch(`${LRCLIB_API_URL}?${params}`, { signal: controller.signal });
      if (response.ok) {
        const payload = await response.json();
        const syncedLines = parseLrc(payload?.syncedLyrics);
        if (syncedLines.length > 0 && enabledMap.get('lrclib-synced') !== false) {
          return { kind: 'synced', sourceLabel: 'LRCLib', lines: syncedLines };
        }

        const plainLines = String(payload?.plainLyrics || '')
          .split(/\r?\n/)
          .map((text) => text.trim())
          .filter(Boolean)
          .map((text) => ({ timeMs: null, text }));
        if (plainLines.length > 0 && enabledMap.get('lrclib-plain') !== false) {
          plainFallback = { kind: 'plain', sourceLabel: 'LRCLib', lines: plainLines };
        }
      } else if (response.status !== 404) {
        throw new Error(`Lyrics lookup failed (HTTP ${response.status}).`);
      }

      if (cleanTitle) {
        const searchAttempts = [
          mainArtist ? { track_name: cleanTitle, artist_name: mainArtist } : null,
          { q: `${cleanTitle} ${mainArtist}`.trim() },
          { q: cleanTitle },
        ].filter(Boolean);

        for (const attempt of searchAttempts) {
          const searchParams = new URLSearchParams(attempt);
          const searchRes = await fetch(`${LRCLIB_SEARCH_URL}?${searchParams}`, { signal: controller.signal });
          if (!searchRes.ok) continue;
          const candidates = await searchRes.json();
          if (!Array.isArray(candidates)) continue;
          const syncedMatch = candidates.find((item) => parseLrc(item?.syncedLyrics).length > 0);
          if (syncedMatch && enabledMap.get('lrclib-synced') !== false) {
            return { kind: 'synced', sourceLabel: 'LRCLib', lines: parseLrc(syncedMatch.syncedLyrics) };
          }
          if (!plainFallback && enabledMap.get('lrclib-plain') !== false) {
            const plainMatch = candidates.find((item) => String(item?.plainLyrics || '').trim());
            if (plainMatch) {
              const lines = String(plainMatch.plainLyrics)
                .split(/\r?\n/)
                .map((text) => text.trim())
                .filter(Boolean)
                .map((text) => ({ timeMs: null, text }));
              if (lines.length > 0) plainFallback = { kind: 'plain', sourceLabel: 'LRCLib', lines };
            }
          }
          if (plainFallback) break;
        }
      }
    }

    return plainFallback || { kind: 'empty', lines: [] };
  } finally {
    clearTimeout(timeoutId);
    signal?.removeEventListener('abort', relayAbort);
  }
}
