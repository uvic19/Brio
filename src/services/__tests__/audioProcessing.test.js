import { describe, expect, it } from 'vitest';
import { calculateRms, getSilenceSkipAction, normalizeEqualizerBands } from '../audioProcessing';

describe('normalizeEqualizerBands', () => {
  it('clamps, rounds, and fills invalid equalizer values', () => {
    expect(normalizeEqualizerBands([20, -20, 1.7, 'bad'])).toEqual([
      12, -12, 2, 0, 0, 0, 0, 0, 0, 0,
    ]);
  });
});

describe('calculateRms', () => {
  it('calculates root mean square amplitude for PCM samples', () => {
    expect(calculateRms(new Float32Array([0.5, -0.5]))).toBe(0.5);
    expect(calculateRms([])).toBe(0);
  });
});

describe('getSilenceSkipAction', () => {
  it('skips sustained intro silence by a bounded interval', () => {
    expect(getSilenceSkipAction({
      enabled: true,
      rms: 0,
      currentTimeSec: 4,
      durationSec: 180,
      silenceMs: 1200,
    })).toEqual({ type: 'seek', targetSec: 4.75 });
  });

  it('advances after sustained silence near the outro, but ignores loud or disabled playback', () => {
    expect(getSilenceSkipAction({
      enabled: true,
      rms: 0,
      currentTimeSec: 176,
      durationSec: 180,
      silenceMs: 1200,
    })).toEqual({ type: 'ended' });
    expect(getSilenceSkipAction({
      enabled: true,
      rms: 0.02,
      currentTimeSec: 4,
      durationSec: 180,
      silenceMs: 1200,
    })).toBeNull();
    expect(getSilenceSkipAction({
      enabled: false,
      rms: 0,
      currentTimeSec: 4,
      durationSec: 180,
      silenceMs: 1200,
    })).toBeNull();
    expect(getSilenceSkipAction({
      enabled: true,
      rms: 0,
      currentTimeSec: 4,
      durationSec: 180,
      silenceMs: Number.NaN,
    })).toBeNull();
  });
});
