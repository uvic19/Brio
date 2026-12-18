import { describe, expect, it } from 'vitest';
import { shouldHoldPendingSeek } from '../playbackTimeline';

describe('shouldHoldPendingSeek', () => {
  const pendingSeek = { targetSec: 120, startedAt: 1000 };

  it('holds the requested position while the media adapter still reports the old time', () => {
    expect(shouldHoldPendingSeek(pendingSeek, 24, 1500)).toBe(true);
  });

  it('accepts the adapter time after it acknowledges the seek', () => {
    expect(shouldHoldPendingSeek(pendingSeek, 120.5, 1500)).toBe(false);
  });

  it('releases a pending seek after its timeout', () => {
    expect(shouldHoldPendingSeek(pendingSeek, 24, 4000)).toBe(false);
  });
});
