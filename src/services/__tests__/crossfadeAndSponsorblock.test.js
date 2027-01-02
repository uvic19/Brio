import { describe, expect, it } from 'vitest';
import { computeCrossfadeGains } from '../nativeAudioPlayer';
import { findActiveSkipSegment } from '../sponsorblock';

describe('computeCrossfadeGains', () => {
  it('computes even, silk, and beat-swap curves accurately', () => {
    expect(computeCrossfadeGains(0.5, 'even')).toEqual({ full: 0.5, bass: 0.5 });
    expect(computeCrossfadeGains(0, 'silk')).toEqual({ full: 0, bass: 0 });
    expect(computeCrossfadeGains(1, 'silk')).toEqual({ full: 1, bass: 1 });

    // Beat Swap keeps bass at 0 before 30%, swaps through middle 40%, reaches 1 by 70%
    expect(computeCrossfadeGains(0.2, 'beatswap').bass).toBe(0);
    expect(computeCrossfadeGains(0.5, 'beatswap').bass).toBeCloseTo(0.5, 4);
    expect(computeCrossfadeGains(0.8, 'beatswap').bass).toBe(1);
  });
});

describe('sponsorblock', () => {
  it('detects active skip segment and ignores near-end', () => {
    const segments = [
      { start: 0, end: 28, category: 'music_offtopic' },
      { start: 180, end: 210, category: 'sponsor' },
    ];
    expect(findActiveSkipSegment(segments, 10)).toEqual(segments[0]);
    expect(findActiveSkipSegment(segments, 27.9)).toBeNull();
    expect(findActiveSkipSegment(segments, 90)).toBeNull();
    expect(findActiveSkipSegment(segments, 195)).toEqual(segments[1]);
  });
});
