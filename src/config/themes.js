export const THEME_PRESETS = {
  coral: {
    id: 'coral',
    label: 'Coral',
    accent: '#FDA4AF',
    accentSoft: 'rgba(253, 164, 175, 0.10)',
    accentBorder: 'rgba(253, 164, 175, 0.22)',
  },
  mint: {
    id: 'mint',
    label: 'Mint',
    accent: '#6EE7B7',
    accentSoft: 'rgba(110, 231, 183, 0.10)',
    accentBorder: 'rgba(110, 231, 183, 0.22)',
  },
  lilac: {
    id: 'lilac',
    label: 'Lilac',
    accent: '#D8B4FE',
    accentSoft: 'rgba(216, 180, 254, 0.10)',
    accentBorder: 'rgba(216, 180, 254, 0.22)',
  },
};

export const SKIN_PRESETS = {
  brio: {
    id: 'brio',
    label: 'Brio Default',
    tagline: 'Obsidian Precision — pure black canvas, frosted glass & neon-pastel',
    previewBg: '#000000',
    previewSurface: '#181818',
    previewAccent: '#6EE7B7',
    defaultThemeId: 'mint',
  },
  spotify: {
    id: 'spotify',
    label: 'Spotify',
    tagline: 'Charcoal #121212 stage, pitch-black rail, crisp cards & signature green',
    previewBg: '#121212',
    previewSurface: '#242424',
    previewAccent: '#1DB954',
    defaultThemeId: 'custom',
    defaultCustomColor: '#1DB954',
  },
  apple: {
    id: 'apple',
    label: 'Apple Music',
    tagline: 'Translucent smoked glass, soft 14px corners & vibrant coral-red',
    previewBg: '#1C1C1E',
    previewSurface: '#2C2C2E',
    previewAccent: '#FA243C',
    defaultThemeId: 'custom',
    defaultCustomColor: '#FA243C',
  },
  ytmusic: {
    id: 'ytmusic',
    label: 'YouTube Music',
    tagline: 'Pitch #030303 stage, crisp hairline borders & YouTube red',
    previewBg: '#030303',
    previewSurface: '#161616',
    previewAccent: '#FF0033',
    defaultThemeId: 'custom',
    defaultCustomColor: '#FF0033',
  },
};

export const DEFAULT_THEME_ID = 'custom';
export const DEFAULT_CUSTOM_THEME_COLOR = '#FA243C';
export const DEFAULT_SKIN_ID = 'apple';
