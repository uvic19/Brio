function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

export class InvertedSearchIndex {
  constructor(tracks = []) {
    this.prefixMap = new Map();
    this.trackMap = new Map();
    this.rebuild(tracks);
  }

  rebuild(tracks) {
    this.prefixMap.clear();
    this.trackMap.clear();

    for (const track of tracks) {
      this.trackMap.set(track.videoId, track);
      const tokens = [...tokenize(track.title), ...tokenize(track.artist)];
      for (const token of tokens) {
        for (let len = 1; len <= token.length; len += 1) {
          const prefix = token.slice(0, len);
          let idSet = this.prefixMap.get(prefix);
          if (!idSet) {
            idSet = new Set();
            this.prefixMap.set(prefix, idSet);
          }
          idSet.add(track.videoId);
        }
      }
    }
  }

  search(query, candidateTracks = null) {
    const queryTokens = tokenize(query);
    if (queryTokens.length === 0) {
      return candidateTracks ?? Array.from(this.trackMap.values());
    }

    let matchingIds = null;
    for (const token of queryTokens) {
      const hits = this.prefixMap.get(token);
      if (!hits || hits.size === 0) return [];
      if (matchingIds === null) {
        matchingIds = new Set(hits);
      } else {
        for (const id of matchingIds) {
          if (!hits.has(id)) matchingIds.delete(id);
        }
      }
    }

    if (!matchingIds || matchingIds.size === 0) return [];
    if (candidateTracks) {
      return candidateTracks.filter((track) => matchingIds.has(track.videoId));
    }
    return Array.from(matchingIds, (id) => this.trackMap.get(id)).filter(Boolean);
  }
}
