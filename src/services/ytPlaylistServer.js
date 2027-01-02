import { Innertube } from 'youtubei.js';
import { buildWebRemixContext, FALLBACK_WEB_REMIX_VERSION, YTM_ORIGIN } from './ytmParser.js';

let cachedInnertube = null;

async function getClient() {
  if (cachedInnertube) return cachedInnertube;
  cachedInnertube = await Innertube.create();
  return cachedInnertube;
}

function parseViewCount(rawViews) {
  if (typeof rawViews === 'number') return rawViews;
  const text = String(rawViews?.text || rawViews || '').toUpperCase().replace(/,/g, '');
  const match = text.match(/([\d.]+)\s*([KMB])?/);
  if (!match) return 0;
  const num = parseFloat(match[1]);
  const mult = match[2] === 'B' ? 1e9 : match[2] === 'M' ? 1e6 : match[2] === 'K' ? 1e3 : 1;
  return Math.round(num * mult);
}

function mapPlaylistItem(item) {
  const videoId = item.id || item.video_id;
  if (!videoId) return null;
  const artist =
    item.artists?.map((a) => a.name).filter(Boolean).join(', ') ||
    item.authors?.map((a) => a.name).filter(Boolean).join(', ') ||
    item.author?.name ||
    item.flex_columns?.[1]?.title?.text?.split('•')[0]?.trim() ||
    'Unknown Artist';
  const durationSec = item.duration?.seconds || Number(item.length_seconds) || 0;
  const album =
    item.album?.name ||
    item.album?.text ||
    item.flex_columns?.[2]?.title?.text ||
    'Singles & Others';
  const artworkUrl =
    item.thumbnails?.[item.thumbnails.length - 1]?.url ||
    item.thumbnail?.[0]?.url ||
    `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

  return {
    videoId,
    title: item.title?.text || item.title || 'Unknown Title',
    artist,
    album,
    durationSec,
    artworkUrl,
    viewCount: parseViewCount(item.views || item.view_count),
    isGym: false,
    playCount: 0,
    lastPlayedAt: null,
    spotlightUntil: null,
    snoozedUntil: null,
    isDeadLink: false,
    addedAt: Date.now(),
  };
}

export async function fetchYouTubePlaylistTracks(playlistId, maxPages = 20, onProgress = null) {
  if (!playlistId || typeof playlistId !== 'string') {
    throw new Error('A valid YouTube Music playlist ID is required.');
  }

  const yt = await getClient();
  let page;
  try {
    page = await yt.music.getPlaylist(playlistId);
  } catch {
    page = await yt.getPlaylist(playlistId);
  }

  const tracks = [];
  const seenIds = new Set();

  const collect = (items = []) => {
    for (const raw of items) {
      const mapped = mapPlaylistItem(raw);
      if (mapped && !seenIds.has(mapped.videoId)) {
        seenIds.add(mapped.videoId);
        tracks.push(mapped);
      }
    }
  };

  collect(page.items || page.videos);
  onProgress?.({ page: 1, fetched: tracks.length, hasMore: Boolean(page.has_continuation) });

  let pageCount = 1;
  while (page.has_continuation && pageCount < maxPages) {
    page = await page.getContinuation();
    collect(page.items || page.videos);
    pageCount += 1;
    onProgress?.({ page: pageCount, fetched: tracks.length, hasMore: Boolean(page.has_continuation) });
  }

  return tracks;
}

function parseDurationTextToSec(text) {
  const parts = String(text || '').trim().split(':').map((n) => Number(n));
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

export async function searchYouTubeTracks(query, limit = 30) {
  const trimmed = String(query || '').trim();
  if (!trimmed) return [];
  const safeLimit = Math.max(1, Math.min(Number(limit) || 30, 60));

  const tracks = [];
  const seenIds = new Set();

  try {
    const r = await fetch(`${YTM_ORIGIN}/youtubei/v1/search?prettyPrint=false`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Origin: YTM_ORIGIN,
        Referer: `${YTM_ORIGIN}/`,
        Cookie: 'SOCS=CAISAiAD',
        'X-YouTube-Client-Name': '67',
        'X-YouTube-Client-Version': FALLBACK_WEB_REMIX_VERSION,
      },
      body: JSON.stringify({
        query: trimmed,
        params: 'EgWKAQIIAWoKEAkQChADEAUQBA%3D%3D',
        context: buildWebRemixContext({ hl: 'en', gl: 'IN' }),
      }),
    });
    if (r.ok) {
      const json = await r.json();
      const shelves = json?.contents?.tabbedSearchResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents || [];
      const items = shelves.flatMap((s) => s?.musicShelfRenderer?.contents || []);
      for (const item of items) {
        const renderer = item?.musicResponsiveListItemRenderer;
        const videoId = renderer?.playlistItemData?.videoId || '';
        if (!videoId || seenIds.has(videoId)) continue;
        const cols = renderer?.flexColumns || [];
        const title = cols[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.map((x) => x.text).join('') || 'Unknown Title';
        const metaRuns = cols[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [];
        const metaParts = metaRuns.map((x) => x.text).join('').split('•').map((s) => s.trim()).filter(Boolean);
        const artist = metaParts[0] || 'Unknown Artist';
        const durationPart = metaParts.find((p) => /^\d+:\d{2}(:\d{2})?$/.test(p));
        const durationSec = parseDurationTextToSec(durationPart);
        const album = metaParts.length >= 3 && !/^\d+:\d{2}/.test(metaParts[1]) ? metaParts[1] : 'Singles & Others';
        const thumbs = renderer?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
        const rawThumb = thumbs[thumbs.length - 1]?.url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
        const artworkUrl = rawThumb.includes('googleusercontent.com')
          ? rawThumb.replace(/=w\d+-h\d+[^&\s]*/g, '=w544-h544-l90-rj').replace(/=s\d+[^&\s]*/g, '=s544')
          : rawThumb;
        seenIds.add(videoId);
        tracks.push({
          videoId,
          title,
          artist,
          album,
          durationSec,
          artworkUrl,
          viewCount: 0,
          isGym: false,
          playCount: 0,
          lastPlayedAt: null,
          spotlightUntil: null,
          snoozeUntil: null,
          addedAt: Date.now(),
        });
        if (tracks.length >= safeLimit) break;
      }
    }
  } catch {
    // Fallback to Innertube below
  }

  if (tracks.length > 0) return tracks;

  const yt = await getClient();

  const appendItems = (rawItems) => {
    for (const raw of rawItems || []) {
      const mapped = mapPlaylistItem(raw);
      if (mapped && !seenIds.has(mapped.videoId)) {
        seenIds.add(mapped.videoId);
        tracks.push(mapped);
        if (tracks.length >= safeLimit) return true;
      }
    }
    return false;
  };

  const extractMusicItems = (res) => {
    if (!res) return [];
    const direct = Array.isArray(res.songs?.contents) ? res.songs.contents : [];
    const shelfItems = Array.isArray(res.contents)
      ? res.contents.flatMap((shelf) => (Array.isArray(shelf?.contents) ? shelf.contents : [shelf]))
      : [];
    return [...direct, ...shelfItems];
  };

  try {
    let musicRes = await yt.music.search(trimmed, { type: 'song' });
    let reached = appendItems(extractMusicItems(musicRes));
    let continuations = 0;
    while (!reached && typeof musicRes?.getContinuation === 'function' && continuations < 2) {
      continuations += 1;
      try {
        musicRes = await musicRes.getContinuation();
        const nextItems = extractMusicItems(musicRes);
        if (nextItems.length === 0) break;
        reached = appendItems(nextItems);
      } catch {
        break;
      }
    }
  } catch {
    // Fallback to general YouTube search below
  }

  if (tracks.length < safeLimit) {
    try {
      const webRes = await yt.search(trimmed, { type: 'video' });
      appendItems(webRes.videos || []);
    } catch {
      // Return whatever music results were already collected
    }
  }

  return tracks;
}

export async function searchYouTubePlaylists(query, limit = 16) {
  const trimmed = String(query || '').trim();
  if (!trimmed) return [];
  const safeLimit = Math.max(1, Math.min(Number(limit) || 16, 30));

  const playlists = [];
  const seenIds = new Set();

  const upgradeThumb = (url) => {
    if (!url) return '';
    return url.includes('googleusercontent.com')
      ? url.replace(/=w\d+-h\d+[^&\s]*/g, '=w544-h544-l90-rj').replace(/=s\d+[^&\s]*/g, '=s544')
      : url;
  };

  try {
    const r = await fetch(`${YTM_ORIGIN}/youtubei/v1/search?prettyPrint=false`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Origin: YTM_ORIGIN,
        Referer: `${YTM_ORIGIN}/`,
        Cookie: 'SOCS=CAISAiAD',
        'X-YouTube-Client-Name': '67',
        'X-YouTube-Client-Version': FALLBACK_WEB_REMIX_VERSION,
      },
      body: JSON.stringify({
        query: trimmed,
        params: 'EgeKAQQoAEABagoQAxAEEAoQCRAF',
        context: buildWebRemixContext({ hl: 'en', gl: 'IN' }),
      }),
    });
    if (r.ok) {
      const json = await r.json();
      const shelves = json?.contents?.tabbedSearchResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents || [];
      const items = shelves.flatMap((s) => s?.musicShelfRenderer?.contents || []);
      for (const item of items) {
        const renderer = item?.musicResponsiveListItemRenderer;
        const rawId = renderer?.navigationEndpoint?.browseEndpoint?.browseId || '';
        const playlistId = String(rawId).replace(/^VL/, '');
        if (!playlistId || seenIds.has(playlistId)) continue;
        const cols = renderer?.flexColumns || [];
        const title = cols[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.map((x) => x.text).join('') || 'Untitled Playlist';
        const author = cols[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.map((x) => x.text).join('') || 'YouTube Music';
        const thumbs = renderer?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
        const rawThumb = thumbs[thumbs.length - 1]?.url || `https://i.ytimg.com/vi/default/hqdefault.jpg`;
        seenIds.add(playlistId);
        playlists.push({
          playlistId,
          title,
          author,
          artworkUrl: upgradeThumb(rawThumb),
          itemCount: 0,
        });
        if (playlists.length >= safeLimit) break;
      }
    }
  } catch {
    // Fallback to Innertube below
  }

  if (playlists.length > 0) return playlists;

  const yt = await getClient();

  const mapPlaylist = (raw) => {
    const rawId = raw?.id || raw?.browse_id || raw?.endpoint?.payload?.browseId || '';
    const playlistId = String(rawId).replace(/^VL/, '');
    if (!playlistId) return null;
    const title = raw?.title?.text || raw?.title || 'Untitled Playlist';
    const author =
      raw?.author?.name ||
      raw?.authors?.[0]?.name ||
      raw?.subtitle?.text ||
      raw?.flex_columns?.[1]?.title?.text ||
      'YouTube Music';
    const thumbs =
      raw?.thumbnails ||
      raw?.thumbnail?.contents ||
      raw?.thumbnail?.thumbnails ||
      (Array.isArray(raw?.thumbnail) ? raw.thumbnail : []);
    const rawThumbUrl =
      (Array.isArray(thumbs) && thumbs.length > 0 ? thumbs[thumbs.length - 1]?.url : raw?.thumbnail?.url) ||
      `https://i.ytimg.com/vi/default/hqdefault.jpg`;
    const artworkUrl = upgradeThumb(rawThumbUrl);
    const itemCount = Number(raw?.item_count || raw?.video_count?.text?.replace(/\D+/g, '') || 0) || 0;
    return {
      playlistId,
      title,
      author,
      artworkUrl,
      itemCount,
    };
  };

  try {
    const res = await yt.music.search(trimmed, { type: 'playlist' });
    const rawList = [
      ...(Array.isArray(res?.playlists?.contents) ? res.playlists.contents : []),
      ...(Array.isArray(res?.contents)
        ? res.contents.flatMap((s) => (Array.isArray(s?.contents) ? s.contents : [s]))
        : []),
    ];
    for (const raw of rawList) {
      const mapped = mapPlaylist(raw);
      if (mapped && !seenIds.has(mapped.playlistId)) {
        seenIds.add(mapped.playlistId);
        playlists.push(mapped);
        if (playlists.length >= safeLimit) break;
      }
    }
  } catch {
    // Fallback below
  }

  if (playlists.length < 6) {
    try {
      const webRes = await yt.search(trimmed, { type: 'playlist' });
      for (const raw of webRes?.playlists || []) {
        const mapped = mapPlaylist(raw);
        if (mapped && !seenIds.has(mapped.playlistId)) {
          seenIds.add(mapped.playlistId);
          playlists.push(mapped);
          if (playlists.length >= safeLimit) break;
        }
      }
    } catch {
      // Ignore fallback errors
    }
  }

  return playlists;
}

function normalizeVideoSearchText(value) {
  return String(value || '').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function editDistance(left, right) {
  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let row = 1; row <= left.length; row += 1) {
    const current = [row];
    for (let column = 1; column <= right.length; column += 1) {
      current[column] = Math.min(
        current[column - 1] + 1,
        previous[column] + 1,
        previous[column - 1] + (left[row - 1] === right[column - 1] ? 0 : 1),
      );
    }
    previous.splice(0, previous.length, ...current);
  }
  return previous[right.length];
}

function tokensMatch(expected, candidate) {
  if (expected === candidate) return true;
  if (expected.length < 5 || candidate.length < 5) return false;
  return editDistance(expected, candidate) <= Math.max(1, Math.floor(Math.min(expected.length, candidate.length) / 5));
}

function getVideoDurationSeconds(video) {
  const seconds = Number(video.duration?.seconds || video.length_seconds);
  if (Number.isFinite(seconds) && seconds > 0) return seconds;

  const durationText = String(video.duration?.text || '');
  if (!/^\d{1,2}:\d{2}(?::\d{2})?$/.test(durationText)) return 0;
  return durationText.split(':').reduce((total, part) => total * 60 + Number(part), 0);
}

const NON_OFFICIAL_VIDEO_PATTERN = /lyrics?|lyrical|karaoke|cover|reaction|visuali[sz]er|official audio|audio only|full album|remix|slowed|sped up|status video|fan made|fanmade|live performance|concert/i;
const OFFICIAL_CHANNEL_PATTERN = /t[\s-]?series|sony music|sony music india|dharma productions|yrf|yash raj films|zee music|saregama|tips official|tips industries|eros now|universal music|warner music|vevo|speed records|lahari music|anand audio|aditya music|shemaroo|ishtar music|sacred audio/i;

export function selectMatchingYouTubeVideo(videos, track) {
  const title = String(track?.title || '').trim();
  const artist = String(track?.artist || '').trim();
  if (!title || !artist || !track.videoId || track.videoId.startsWith('ytm-')) return null;

  const mainTitle = title.replace(/(?:\s*\(|\s*\[).*$/, '').trim() || title;
  const titleTokens = normalizeVideoSearchText(mainTitle).split(/\s+/).filter((token) => token.length > 1);
  const artistTokens = normalizeVideoSearchText(artist).split(/\s+/).filter((token) => token.length > 1);
  if (titleTokens.length === 0 || artistTokens.length === 0) return null;

  const candidates = (Array.isArray(videos) ? videos : []).flatMap((video) => {
    const videoId = video.id || video.video_id;
    const videoTitle = video.title?.text || video.title || '';
    const author = video.author?.name || video.author?.text || video.channel?.name || '';
    const durationSec = getVideoDurationSeconds(video);
    if (
      !videoId ||
      videoId === track.videoId ||
      !durationSec ||
      video.is_live ||
      video.is_short ||
      NON_OFFICIAL_VIDEO_PATTERN.test(`${videoTitle} ${author}`)
    ) return [];

    const normalizedTitle = normalizeVideoSearchText(videoTitle);
    const normalizedCandidate = normalizeVideoSearchText(`${videoTitle} ${author}`);
    const candidateTitleTokens = normalizedTitle.split(/\s+/).filter(Boolean);
    const candidateTokens = normalizedCandidate.split(/\s+/).filter(Boolean);
    const titleMatch = titleTokens.filter((token) => candidateTitleTokens.some((candidate) => tokensMatch(token, candidate))).length / titleTokens.length;
    const artistMatch = artistTokens.filter((token) => candidateTokens.some((candidate) => tokensMatch(token, candidate))).length / artistTokens.length;
    const durationDifference = Math.abs(durationSec - (Number(track.durationSec) || durationSec));
    const maxDurationDifference = Math.max(90, (Number(track.durationSec) || durationSec) * 0.4);
    const hasExactTitle = titleMatch >= 0.99;
    const hasOfficialChannelSignal = OFFICIAL_CHANNEL_PATTERN.test(author);
    if (
      (!hasExactTitle && titleMatch < 0.8) ||
      !hasOfficialChannelSignal ||
      (!hasExactTitle && artistMatch < 0.5) ||
      durationDifference > maxDurationDifference
    ) return [];

    const score = titleMatch * 3 + artistMatch * 2
      + 1.25
      + (/official|music video|full video/i.test(videoTitle) ? 0.5 : 0)
      - durationDifference / Math.max(durationSec, Number(track.durationSec) || durationSec);
    return [{ videoId, durationSec, score }];
  });

  candidates.sort((a, b) => b.score - a.score);
  return candidates[0] || null;
}

export async function searchYouTubeVideoForTrack(track) {
  const title = String(track?.title || '').trim();
  const artist = String(track?.artist || '').trim();
  if (!title || !artist || !track.videoId || track.videoId.startsWith('ytm-')) return null;

  const mainTitle = title.replace(/(?:\s*\(|\s*\[).*$/, '').trim() || title;
  const yt = await getClient();
  const primaryArtists = artist
    .split(/[,;&]/)
    .map((name) => name.trim())
    .filter(Boolean)
    .slice(0, 2)
    .join(' ');
  const queries = [
    `${mainTitle} ${primaryArtists} official music video`,
    `${mainTitle} ${primaryArtists} official full video`,
  ];
  const videos = [];
  const seenIds = new Set();
  for (const query of queries) {
    try {
      const results = await yt.search(query, { type: 'video' });
      for (const video of results.videos || []) {
        const videoId = video.id || video.video_id;
        if (videoId && !seenIds.has(videoId)) {
          seenIds.add(videoId);
          videos.push(video);
        }
      }
      const match = selectMatchingYouTubeVideo(videos, track);
      if (match) return match;
    } catch (error) {
      if (query === queries[queries.length - 1]) throw error;
    }
  }
  return null;
}

const artistPhotoCache = new Map();

export async function fetchArtistImage(artistName) {
  const trimmed = String(artistName || '').trim();
  if (!trimmed) return null;
  const cacheKey = trimmed.toLowerCase();
  if (artistPhotoCache.has(cacheKey)) return artistPhotoCache.get(cacheKey);

  try {
    const yt = await getClient();
    const res = await yt.music.search(trimmed, { type: 'artist' });
    const first = res.artists?.contents?.[0] || res.contents?.[0]?.contents?.[0];
    const url = first?.thumbnails?.[0]?.url || null;
    artistPhotoCache.set(cacheKey, url);
    return url;
  } catch {
    return null;
  }
}
