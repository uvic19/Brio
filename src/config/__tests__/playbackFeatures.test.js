import { describe, expect, it } from 'vitest';
import { isPlaybackFeatureSupported } from '../playbackFeatures';

describe('isPlaybackFeatureSupported', () => {
  it('limits playback DSP to audio-capable platforms', () => {
    expect(isPlaybackFeatureSupported('equalizerEnabled', 'web')).toBe(false);
    expect(isPlaybackFeatureSupported('equalizerEnabled', 'electron')).toBe(true);
    expect(isPlaybackFeatureSupported('pitchScrub', 'capacitor')).toBe(true);
  });

  it('limits crossfade and Bluetooth auto-switch to their implemented platforms', () => {
    expect(isPlaybackFeatureSupported('crossfadeEnabled', 'capacitor')).toBe(false);
    expect(isPlaybackFeatureSupported('crossfadeEnabled', 'electron')).toBe(true);
    expect(isPlaybackFeatureSupported('bluetoothAutoSwitch', 'electron')).toBe(false);
    expect(isPlaybackFeatureSupported('bluetoothAutoSwitch', 'capacitor')).toBe(true);
  });
});
