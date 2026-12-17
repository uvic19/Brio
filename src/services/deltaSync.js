export function normalizeTrackKey(title, artist) {
  const clean = (str) =>
    String(str || '')
      .toLowerCase()
      .replace(/\([^)]*\)|\[[^\]]*\]/g, '')
      .replace(/[^\p{L}\p{N}\s]/gu, '')
      .replace(/\s+/g, ' ')
      .trim();

  return `${clean(title)}::${clean(artist)}`;
}

/**
 * Computes O(M + N) Hash Set delta between remote playlist tracks and local/Firestore tracks,
 * plus normalized duplicate groups for user resolution.
 */
export function computeDeltaSync(remoteTracks = [], localTracks = []) {
  const localIds = new Set(localTracks.map((t) => t.videoId));
  const remoteIds = new Set(remoteTracks.map((t) => t.videoId));

  const toAdd = remoteTracks.filter((t) => !localIds.has(t.videoId));
  const toRemove = localTracks.filter((t) => !remoteIds.has(t.videoId));

  const combined = [...localTracks.filter((t) => remoteIds.has(t.videoId)), ...toAdd];
  const groups = new Map();
  for (const track of combined) {
    const key = normalizeTrackKey(track.title, track.artist);
    const list = groups.get(key) || [];
    list.push(track);
    groups.set(key, list);
  }

  const duplicates = Array.from(groups.values()).filter((group) => group.length > 1);
  const deadLinks = combined.filter((t) => Boolean(t.isDeadLink));

  return { toAdd, toRemove, duplicates, deadLinks };
}
