import { describe, expect, it } from 'vitest';
import { computeDeltaSync } from '../deltaSync';
import { RingBuffer } from '../ringBuffer';
import { InvertedSearchIndex } from '../searchIndex';
import { SmartRotationHeap, computeTrackScore } from '../smartRotation';

const DAY_MS = 86_400_000;
const BASE_NOW = 1_750_000_000_000;

describe('SmartRotationHeap', () => {
  it('prioritizes unheard and spotlighted tracks while excluding dead links and snoozed tracks', () => {
    const tracks = [
      { videoId: 'dead', title: 'Dead', artist: 'A', playCount: 0, lastPlayedAt: null, isDeadLink: true },
      { videoId: 'snoozed', title: 'Snoozed', artist: 'A', playCount: 0, lastPlayedAt: null, snoozedUntil: BASE_NOW + DAY_MS },
      { videoId: 'recent', title: 'Recent', artist: 'A', playCount: 10, lastPlayedAt: BASE_NOW - 3600_000 },
      { videoId: 'unheard', title: 'Unheard', artist: 'A', playCount: 0, lastPlayedAt: null },
      { videoId: 'spotlight', title: 'Spotlit', artist: 'A', playCount: 1, lastPlayedAt: BASE_NOW - 10 * DAY_MS, spotlightUntil: BASE_NOW + 5 * DAY_MS },
    ];

    const heap = new SmartRotationHeap(tracks, { pill: 'fresh', now: BASE_NOW, jitterFn: () => 0 });
    expect(heap.size()).toBe(3);

    const first = heap.popNext();
    expect(first.videoId).toBe('unheard');
    expect(heap.popNext().videoId).toBe('spotlight');
    expect(heap.popNext().videoId).toBe('recent');
    expect(heap.popNext()).toBeNull();
  });

  it('applies 24h cooldown penalty on updateTrack and filters Gym / 60+ Days Unheard pills', () => {
    const tracks = [
      { videoId: 'g1', title: 'Gym1', artist: 'A', isGym: true, playCount: 0, lastPlayedAt: BASE_NOW - 70 * DAY_MS },
      { videoId: 'n1', title: 'Chill', artist: 'B', isGym: false, playCount: 0, lastPlayedAt: BASE_NOW - 5 * DAY_MS },
    ];

    const gymHeap = new SmartRotationHeap(tracks, { pill: 'gym', now: BASE_NOW, jitterFn: () => 0 });
    expect(gymHeap.size()).toBe(1);
    expect(gymHeap.peek().videoId).toBe('g1');

    const beforeScore = computeTrackScore(tracks[0], BASE_NOW, 0);
    const played = { ...tracks[0], playCount: 1, lastPlayedAt: BASE_NOW };
    gymHeap.updateTrack(played, BASE_NOW);
    const afterScore = computeTrackScore(played, BASE_NOW, 0);
    expect(afterScore).toBeLessThan(beforeScore - 90);
  });
});

describe('RingBuffer', () => {
  it('overwrites oldest entries at capacity and pops previous in O(1)', () => {
    const ring = new RingBuffer(3);
    expect(ring.popPrevious()).toBeNull();

    ring.push('t1');
    ring.push('t2');
    ring.push('t3');
    ring.push('t4');

    expect(ring.size()).toBe(3);
    expect(ring.popPrevious()).toBe('t4');
    expect(ring.popPrevious()).toBe('t3');
    expect(ring.popPrevious()).toBe('t2');
    expect(ring.popPrevious()).toBeNull();
  });

  it('throws on invalid capacity', () => {
    expect(() => new RingBuffer(0)).toThrow();
  });
});

describe('InvertedSearchIndex', () => {
  it('matches multi-token prefixes case-insensitively and ignores punctuation', () => {
    const tracks = [
      { videoId: '1', title: 'Midnight Telemetry (Live)', artist: 'Kiasmos & Rival' },
      { videoId: '2', title: 'Obsidian Horizon', artist: 'Nils Frahm' },
    ];
    const index = new InvertedSearchIndex(tracks);

    expect(index.search('mid kias').map((t) => t.videoId)).toEqual(['1']);
    expect(index.search('nils').map((t) => t.videoId)).toEqual(['2']);
    expect(index.search('nonexistent')).toEqual([]);
    expect(index.search('')).toHaveLength(2);
  });
});

describe('computeDeltaSync', () => {
  it('computes Set additions/removals, normalized duplicates, and dead links', () => {
    const local = [
      { videoId: 'a1', title: 'Midnight Telemetry', artist: 'Kiasmos', isDeadLink: false },
      { videoId: 'old', title: 'Removed Track', artist: 'X', isDeadLink: false },
    ];
    const remote = [
      { videoId: 'a1', title: 'Midnight Telemetry', artist: 'Kiasmos', isDeadLink: false },
      { videoId: 'a2', title: 'Midnight Telemetry (Official Audio)', artist: 'Kiasmos', isDeadLink: false },
      { videoId: 'd1', title: 'Broken', artist: 'Y', isDeadLink: true },
    ];

    const result = computeDeltaSync(remote, local);
    expect(result.toAdd.map((t) => t.videoId)).toEqual(['a2', 'd1']);
    expect(result.toRemove.map((t) => t.videoId)).toEqual(['old']);
    expect(result.duplicates).toHaveLength(1);
    expect(result.duplicates[0].map((t) => t.videoId)).toEqual(['a1', 'a2']);
    expect(result.deadLinks.map((t) => t.videoId)).toEqual(['d1']);
  });
});
