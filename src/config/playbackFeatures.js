export const PLAYBACK_FEATURES = [
  { id: 'crossfadeEnabled', label: 'Crossfade (3s)', menuLabel: 'Crossfade', description: 'Blend smoothly into the next track.' },
  { id: 'volumeLeveling', label: 'Auto-Volume Leveling', menuLabel: 'Auto-Volume', description: 'Keep perceived loudness consistent between tracks.' },
  { id: 'silenceSkip', label: 'Intro / Outro Silence Skip', menuLabel: 'Silence Skip', description: 'Skip quiet sections at the start and end of tracks.' },
  { id: 'gaplessEnabled', label: 'Gapless Playback', menuLabel: 'Gapless', description: 'Reduce the pause between consecutive tracks.' },
  { id: 'equalizerEnabled', label: '10-Band Equalizer', menuLabel: 'Equalizer', description: 'Shape playback with ten frequency bands.' },
  { id: 'bluetoothAutoSwitch', label: 'Bluetooth Auto-Switch', menuLabel: 'Bluetooth Profile', description: 'Switch between Earbuds and Car sound profiles.' },
];

export const DEFAULT_PLAYBACK_FEATURES = {
  volumeLeveling: true,
  silenceSkip: true,
  gaplessEnabled: true,
  equalizerEnabled: false,
  bluetoothAutoSwitch: false,
};

export const DEFAULT_PINNED_MENU_ACTIONS = [
  'crossfadeEnabled',
  'volumeLeveling',
  'silenceSkip',
  'gaplessEnabled',
];
