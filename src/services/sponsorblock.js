const SPONSORBLOCK_API = 'https://sponsor.ajay.app/api/skipSegments';
const CATEGORIES = JSON.stringify(['music_offtopic', 'sponsor', 'selfpromo', 'interaction']);
const segmentCache = new Map();

export async function fetchSkipSegments(videoId, durationSec = 0) {
  if (!videoId || videoId.startsWith('ytm-')) return [];
  if (segmentCache.has(videoId)) {
    return segmentCache.get(videoId);
  }

  try {
    const url = `${SPONSORBLOCK_API}?videoID=${encodeURIComponent(videoId)}&categories=${encodeURIComponent(CATEGORIES)}`;
    const res = await fetch(url);
    if (!res.ok) {
      segmentCache.set(videoId, []);
      return [];
    }
    const payload = await res.json();
    const list = (Array.isArray(payload) ? payload : [])
      .map((item) => ({
        start: Number(item?.segment?.[0]),
        end: Number(item?.segment?.[1]),
        videoDuration: Number(item?.videoDuration || 0),
        category: item?.category || 'music_offtopic',
      }))
      .filter(
        (seg) =>
          Number.isFinite(seg.start) &&
          Number.isFinite(seg.end) &&
          seg.end > seg.start &&
          (seg.videoDuration <= 0 || durationSec <= 0 || Math.abs(seg.videoDuration - durationSec) < 4),
      )
      .sort((a, b) => a.start - b.start);

    segmentCache.set(videoId, list);
    return list;
  } catch {
    return [];
  }
}

export function findActiveSkipSegment(segments = [], positionSec = 0) {
  for (const seg of segments) {
    if (positionSec >= seg.start && positionSec < seg.end - 0.35) {
      return seg;
    }
  }
  return null;
}
