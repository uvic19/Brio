const DAY_MS = 86_400_000;
const WEIGHT_DECAY = 1.0;
const WEIGHT_COUNT = 8.0;
const SPOTLIGHT_BONUS = 35;
const COOLDOWN_PENALTY = 100;

export function computeTrackScore(track, now = Date.now(), jitter = 0) {
  const daysSincePlayed =
    track.lastPlayedAt === null || track.lastPlayedAt === undefined
      ? 90
      : Math.min(90, Math.max(0, (now - track.lastPlayedAt) / DAY_MS));

  const spotlightBonus = track.spotlightUntil && track.spotlightUntil > now ? SPOTLIGHT_BONUS : 0;
  const playPenalty = WEIGHT_COUNT * Math.log2(1 + Math.max(0, track.playCount || 0));
  const isWithinCooldown =
    track.lastPlayedAt !== null && track.lastPlayedAt !== undefined && now - track.lastPlayedAt < DAY_MS;
  const cooldownPenalty = isWithinCooldown ? COOLDOWN_PENALTY : 0;

  return WEIGHT_DECAY * daysSincePlayed + spotlightBonus - playPenalty - cooldownPenalty + jitter;
}

export function isTrackEligible(track, pill = 'fresh', now = Date.now()) {
  if (!track || track.isDeadLink) return false;
  if (track.snoozedUntil && track.snoozedUntil > now) return false;
  if (pill === 'gym') return Boolean(track.isGym);
  if (pill === 'unheard') {
    return track.lastPlayedAt === null || now - track.lastPlayedAt >= 60 * DAY_MS;
  }
  return true;
}

export class SmartRotationHeap {
  constructor(tracks = [], options = {}) {
    this.pill = options.pill || 'fresh';
    this.now = options.now ?? Date.now();
    this.jitterFn = options.jitterFn || (() => Math.random() * 3);
    this.heap = [];
    this.indexMap = new Map();
    this.build(tracks, this.pill, this.now);
  }

  build(tracks, pill = this.pill, now = Date.now()) {
    this.pill = pill;
    this.now = now;
    this.heap = [];
    this.indexMap.clear();

    for (const track of tracks) {
      if (!isTrackEligible(track, pill, now)) continue;
      const node = {
        track,
        score: computeTrackScore(track, now, this.jitterFn(track)),
      };
      this.indexMap.set(track.videoId, this.heap.length);
      this.heap.push(node);
    }

    // Floyd's O(N) bottom-up heapify
    for (let idx = Math.floor(this.heap.length / 2) - 1; idx >= 0; idx -= 1) {
      this.siftDown(idx);
    }
  }

  size() {
    return this.heap.length;
  }

  peek() {
    return this.heap[0]?.track || null;
  }

  popNext() {
    if (this.heap.length === 0) return null;
    const top = this.heap[0];
    this.indexMap.delete(top.track.videoId);

    const last = this.heap.pop();
    if (this.heap.length > 0 && last) {
      this.heap[0] = last;
      this.indexMap.set(last.track.videoId, 0);
      this.siftDown(0);
    }
    return top.track;
  }

  updateTrack(updatedTrack, now = Date.now()) {
    const idx = this.indexMap.get(updatedTrack.videoId);
    if (!isTrackEligible(updatedTrack, this.pill, now)) {
      if (idx !== undefined) this.removeByIndex(idx);
      return;
    }

    const nextScore = computeTrackScore(updatedTrack, now, this.jitterFn(updatedTrack));
    if (idx === undefined) {
      const nextIdx = this.heap.length;
      this.heap.push({ track: updatedTrack, score: nextScore });
      this.indexMap.set(updatedTrack.videoId, nextIdx);
      this.siftUp(nextIdx);
      return;
    }

    const prevScore = this.heap[idx].score;
    this.heap[idx] = { track: updatedTrack, score: nextScore };
    if (nextScore > prevScore) this.siftUp(idx);
    else this.siftDown(idx);
  }

  removeByIndex(idx) {
    const removed = this.heap[idx];
    if (!removed) return;
    this.indexMap.delete(removed.track.videoId);

    const last = this.heap.pop();
    if (idx < this.heap.length && last) {
      this.heap[idx] = last;
      this.indexMap.set(last.track.videoId, idx);
      this.siftUp(idx);
      this.siftDown(this.indexMap.get(last.track.videoId));
    }
  }

  siftUp(idx) {
    let current = idx;
    while (current > 0) {
      const parent = Math.floor((current - 1) / 2);
      if (this.heap[current].score <= this.heap[parent].score) break;
      this.swap(current, parent);
      current = parent;
    }
  }

  siftDown(idx) {
    let current = idx;
    const length = this.heap.length;
    while (true) {
      const left = 2 * current + 1;
      const right = 2 * current + 2;
      let largest = current;

      if (left < length && this.heap[left].score > this.heap[largest].score) largest = left;
      if (right < length && this.heap[right].score > this.heap[largest].score) largest = right;
      if (largest === current) break;

      this.swap(current, largest);
      current = largest;
    }
  }

  swap(i, j) {
    const temp = this.heap[i];
    this.heap[i] = this.heap[j];
    this.heap[j] = temp;
    this.indexMap.set(this.heap[i].track.videoId, i);
    this.indexMap.set(this.heap[j].track.videoId, j);
  }
}
