import { Innertube } from 'youtubei.js';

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
    item.artists?.map((a) => a.name).join(', ') ||
    item.author?.name ||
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

export async function searchYouTubeTracks(query, limit = 8) {
  const trimmed = String(query || '').trim();
  if (!trimmed) return [];

  const yt = await getClient();
  let items = [];
  try {
    const musicRes = await yt.music.search(trimmed, { type: 'song' });
    items = musicRes.songs?.contents || musicRes.contents?.[0]?.contents || [];
  } catch {
    const webRes = await yt.search(trimmed, { type: 'video' });
    items = webRes.videos || [];
  }

  const tracks = [];
  const seenIds = new Set();
  for (const raw of items) {
    const mapped = mapPlaylistItem(raw);
    if (mapped && !seenIds.has(mapped.videoId)) {
      seenIds.add(mapped.videoId);
      tracks.push(mapped);
      if (tracks.length >= limit) break;
    }
  }
  return tracks;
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
