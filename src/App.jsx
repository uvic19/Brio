import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { MotionConfig } from 'framer-motion';
import { ENABLE_YOUTUBE_SESSION_CONTROLS } from './config/featureFlags';
import {
  DEFAULT_CUSTOM_THEME_COLOR,
  DEFAULT_SKIN_ID,
  DEFAULT_THEME_ID,
  SKIN_PRESETS,
  THEME_PRESETS,
} from './config/themes';
import { DEFAULT_LYRICS_SOURCES, fetchTrackLyrics, findActiveLyricIndex } from './services/lyrics';
import { fetchSkipSegments, findActiveSkipSegment } from './services/sponsorblock';
import { shouldHoldPendingSeek } from './services/playbackTimeline';
import {
  fetchPlaybackState,
  fetchUserPreferences,
  fetchUserTracks,
  savePlaybackState,
  saveUserLibrarySnapshot,
  saveUserPreferences,
  signInWithGoogle,
  signOutUser,
  subscribeToAuthChanges,
  subscribeUserPreferences,
} from './services/firebase';
import { downloadTextFile, serializeLibraryCsv, serializeLibraryJson } from './services/wrappedExport';
import { CapacitorAudioPlayer } from './services/capacitorAudioPlayer';
import {
  addToYtmPlaylist,
  connectYouTubeMusic,
  createYtmPlaylist,
  disconnectYouTubeMusic,
  fetchYtmUserPlaylists,
  getRuntimePlatform,
  getYouTubeSessionStatus,
  loadDesktopDeviceSettings,
  removeFromYtmPlaylist,
  resolveYtmArtistId,
  saveDesktopDeviceSettings,
  updateDesktopTray,
} from './services/nativeBridge';
import { NativeAudioPlayer } from './services/nativeAudioPlayer';
import { RingBuffer } from './services/ringBuffer';
import { InvertedSearchIndex } from './services/searchIndex';
import { SmartRotationHeap, isTrackEligible } from './services/smartRotation';
import { YouTubeWebPlayer } from './services/ytWebPlayer';
import { extractPosterTint } from './utils/posterTint';
import { AlbumPage } from './components/AlbumPage';
import { ArtistPage } from './components/ArtistPage';
import { AuthGate } from './components/AuthGate';
import { BottomNav } from './components/BottomNav';
import { BrowserOAuthBridge } from './components/BrowserOAuthBridge';
import { ClassicPlayer } from './components/ClassicPlayer';
import { CommandPalette } from './components/CommandPalette';
import { DesktopWindowBar } from './components/DesktopWindowBar';
import { DiscoverPage } from './components/DiscoverPage';
import { HeaderBar } from './components/HeaderBar';
import { HomePage } from './components/HomePage';
import { InfoPage } from './components/InfoPage';
import { LyricsPage } from './components/LyricsPage';
import { MiniPlayer } from './components/MiniPlayer';
import { PillsBar } from './components/PillsBar';
import { PlaylistDetailView } from './components/PlaylistDetailView';
import { SearchPage } from './components/SearchPage';
import { SettingsPage } from './components/SettingsPage';
import { SidebarNav } from './components/SidebarNav';
import { SplashScreen } from './components/SplashScreen';
import { EmptyLibraryState, ErrorBanner, LibrarySkeleton } from './components/StatusViews';
import { SyncPage } from './components/SyncPage';
import { ToastUndo } from './components/ToastUndo';
import { TrackContextMenu } from './components/TrackContextMenu';
import { TrackList } from './components/TrackList';
import { TurntablePlayer } from './components/TurntablePlayer';
import { UpNextSidebar } from './components/UpNextSidebar';
import { UpNextStrip } from './components/UpNextStrip';
import { WrappedPage } from './components/WrappedPage';

const DAY_MS = 86_400_000;
const PILL_LABELS = { fresh: 'Fresh Rotation', gym: 'Gym', unheard: '60+ Days Unheard' };
const PREFS_KEY = 'brio_prefs_v1';
const DEFAULT_CUSTOM_LIBRARIES = [{ id: 'gym', label: 'Gym' }];
const SESSION_KEY = 'brio_has_session';
const TRACKS_CACHE_KEY = 'brio_tracks_cache_v1';
const VALID_PAGES = new Set(['home', 'library', 'search', 'player', 'lyrics', 'discover', 'artist', 'album', 'ytm-playlist', 'wrapped', 'settings', 'info', 'sync']);
const VALID_THEME_IDS = new Set([...Object.keys(THEME_PRESETS), 'custom']);

function normalizeHexColor(color) {
  return /^#[\da-f]{6}$/i.test(color) ? color : DEFAULT_CUSTOM_THEME_COLOR;
}

function hexToRgba(hex, alpha) {
  const value = normalizeHexColor(hex).slice(1);
  const red = Number.parseInt(value.slice(0, 2), 16);
  const green = Number.parseInt(value.slice(2, 4), 16);
  const blue = Number.parseInt(value.slice(4, 6), 16);
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

function getLyricsCacheKey(track) {
  if (!track) return '';
  return `${track.artist}\u0000${track.title}\u0000${track.durationSec || 0}`;
}

function loadCachedTracks() {
  try {
    const parsed = JSON.parse(localStorage.getItem(TRACKS_CACHE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function getPageFromHash() {
  const raw = window.location.hash.replace(/^#/, '');
  return VALID_PAGES.has(raw) ? raw : 'home';
}

function isTrackInCollection(track, collectionId) {
  if (!track || !collectionId) return false;
  if (collectionId === 'gym' && track.isGym) return true;
  return Array.isArray(track.collections) && track.collections.includes(collectionId);
}

function loadPrefs() {
  try {
    const parsed = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
    return {
      skinId: parsed.skinId || DEFAULT_SKIN_ID,
      themeId: VALID_THEME_IDS.has(parsed.themeId) ? parsed.themeId : DEFAULT_THEME_ID,
      customThemeColor: normalizeHexColor(parsed.customThemeColor),
      playerView: parsed.playerView || 'turntable',
      customLibraries: Array.isArray(parsed.customLibraries)
        ? parsed.customLibraries
        : DEFAULT_CUSTOM_LIBRARIES,
      isSmartRotationActive: parsed.isSmartRotationActive ?? true,
      volume: typeof parsed.volume === 'number' ? parsed.volume : 80,
      sortBy: parsed.sortBy || 'default',
      activeTrackId: parsed.activeTrackId || null,
      positionSec: typeof parsed.positionSec === 'number' ? parsed.positionSec : 0,
      playbackUpdatedAt: parsed.playbackUpdatedAt || 0,
    };
  } catch {
    return {
      skinId: DEFAULT_SKIN_ID,
      themeId: DEFAULT_THEME_ID,
      customThemeColor: DEFAULT_CUSTOM_THEME_COLOR,
      playerView: 'turntable',
      customLibraries: DEFAULT_CUSTOM_LIBRARIES,
      isSmartRotationActive: true,
      volume: 80,
      sortBy: 'default',
      activeTrackId: null,
      positionSec: 0,
      playbackUpdatedAt: 0,
    };
  }
}

export default function App() {
  const initialPrefs = useMemo(() => loadPrefs(), []);
  const [user, setUser] = useState(null);
  const [hasCachedSession, setHasCachedSession] = useState(() => localStorage.getItem(SESSION_KEY) === '1');
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [authError, setAuthError] = useState('');
  const [tracks, setTracks] = useState(loadCachedTracks);
  const [activePage, setActivePage] = useState(getPageFromHash);
  const [uxState, setUxState] = useState('ready');
  const [skinId, setSkinId] = useState(() =>
    SKIN_PRESETS[initialPrefs.skinId] ? initialPrefs.skinId : DEFAULT_SKIN_ID,
  );
  const [themeId, setThemeId] = useState(initialPrefs.themeId);
  const [customThemeColor, setCustomThemeColor] = useState(initialPrefs.customThemeColor);
  const [playerView, setPlayerView] = useState(initialPrefs.playerView);
  const [customLibraries, setCustomLibraries] = useState(initialPrefs.customLibraries);
  const [contextMenu, setContextMenu] = useState(null);
  const [isVideoMode, setIsVideoMode] = useState(false);
  const [activePill, setActivePill] = useState('fresh');
  const [sortBy, setSortBy] = useState(initialPrefs.sortBy);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTrackId, setActiveTrackId] = useState(initialPrefs.activeTrackId);
  const [externalTrack, setExternalTrack] = useState(null);
  const [positionSec, setPositionSec] = useState(initialPrefs.positionSec);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isSmartRotationActive, setIsSmartRotationActive] = useState(initialPrefs.isSmartRotationActive);
  const [volume, setVolume] = useState(initialPrefs.volume);
  const [playNextQueue, setPlayNextQueue] = useState([]);
  const [posterTint, setPosterTint] = useState(null);
  const [showSplash, setShowSplash] = useState(true);
  const [showExitHint, setShowExitHint] = useState(false);
  const [requiresYouTubeSession, setRequiresYouTubeSession] = useState(false);
  const [youtubeSessionConnected, setYouTubeSessionConnected] = useState(false);
  const [lyricsStatus, setLyricsStatus] = useState('empty');
  const [lyricsKind, setLyricsKind] = useState('empty');
  const [lyricsSource, setLyricsSource] = useState('');
  const [lyricsLines, setLyricsLines] = useState([]);
  const [lyricsTrackKey, setLyricsTrackKey] = useState('');
  const [lyricsRetryCount, setLyricsRetryCount] = useState(0);
  const [crossfadeConfig, setCrossfadeConfig] = useState(() => {
    try {
      const p = JSON.parse(localStorage.getItem('brio_crossfade_v1') || 'null');
      return p && typeof p === 'object' ? p : { enabled: true, durationSec: 4, curve: 'silk' };
    } catch {
      return { enabled: true, durationSec: 4, curve: 'silk' };
    }
  });
  const [sponsorBlockEnabled, setSponsorBlockEnabled] = useState(
    () => localStorage.getItem('brio_sponsorblock_v1') === '1',
  );
  const [lyricsSources, setLyricsSources] = useState(() => {
    try {
      const p = JSON.parse(localStorage.getItem('brio_lyrics_sources_v1') || 'null');
      return Array.isArray(p) && p.length > 0 ? p : DEFAULT_LYRICS_SOURCES;
    } catch {
      return DEFAULT_LYRICS_SOURCES;
    }
  });
  const [translationConfig, setTranslationConfig] = useState(() => {
    try {
      const p = JSON.parse(localStorage.getItem('brio_lyrics_trans_cfg_v1') || 'null');
      return p && typeof p === 'object' ? p : { enabled: false, targetLang: 'en', fallbackLang: 'none' };
    } catch {
      return { enabled: false, targetLang: 'en', fallbackLang: 'none' };
    }
  });
  const [lyricOffsets, setLyricOffsets] = useState(() => {
    try {
      const p = JSON.parse(localStorage.getItem('brio_lyric_offsets_v1') || '{}');
      return p && typeof p === 'object' ? p : {};
    } catch {
      return {};
    }
  });
  const skipSegmentsRef = useRef([]);
  const crossfadeTriggeredForRef = useRef('');
  const crossfadeConfigRef = useRef(crossfadeConfig);
  crossfadeConfigRef.current = crossfadeConfig;
  const sponsorBlockRef = useRef(sponsorBlockEnabled);
  sponsorBlockRef.current = sponsorBlockEnabled;
  const playNextQueueRef = useRef(playNextQueue);
  playNextQueueRef.current = playNextQueue;
  const rotationHeapRef = useRef(null);
  const [updateStatus, setUpdateStatus] = useState({ status: 'idle' });
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(
    () => localStorage.getItem('brio_sidebar_collapsed') === '1',
  );
  const [isUpNextOpen, setIsUpNextOpen] = useState(
    () => localStorage.getItem('brio_upnext_open') === '1',
  );
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState('themes');
  const [selectedArtistId, setSelectedArtistId] = useState(null);
  const [selectedAlbumId, setSelectedAlbumId] = useState(null);
  const [selectedYtmPlaylist, setSelectedYtmPlaylist] = useState(null);
  const [ytmPlaylists, setYtmPlaylists] = useState([]);
  const [hiddenArtists, setHiddenArtists] = useState(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem('brio_hidden_artists') || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [toastUndo, setToastUndo] = useState(null);
  const toastTimerRef = useRef(null);

  const historyRef = useRef(new RingBuffer(50));
  const forwardHistoryRef = useRef([]);
  const persistHistory = () => {
    try {
      const prevItems = [];
      for (let i = 0; i < historyRef.current.count; i += 1) {
        const idx =
          (historyRef.current.head - historyRef.current.count + i + historyRef.current.capacity) %
          historyRef.current.capacity;
        const item = historyRef.current.buffer[idx];
        if (item?.videoId) prevItems.push(item);
      }
      localStorage.setItem(
        'brio_playback_history_v1',
        JSON.stringify({
          prev: prevItems.slice(-30),
          forward: forwardHistoryRef.current.slice(-30),
        }),
      );
    } catch {
      // Ignore storage quota errors
    }
  };
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('brio_playback_history_v1') || 'null');
      if (Array.isArray(saved?.prev)) {
        saved.prev.forEach((t) => t?.videoId && historyRef.current.push(t));
      }
      if (Array.isArray(saved?.forward)) {
        forwardHistoryRef.current = saved.forward.filter((t) => t?.videoId);
      }
    } catch {
      // Ignore corrupt history
    }
  }, []);
  const activePageRef = useRef(activePage);
  const lastBackPressRef = useRef(0);
  const ytPlayerRef = useRef(null);
  const handleNextRef = useRef(null);
  const handlePrevRef = useRef(null);
  const activeTrackRef = useRef(null);
  const tracksRef = useRef(tracks);
  const persistTrackRef = useRef(null);
  const lastNonZeroVolRef = useRef(volume > 0 ? volume : 80);
  const shortcutsRef = useRef({});
  const isScrubbingRef = useRef(false);
  const wasPlayingBeforeScrubRef = useRef(false);
  const consecutiveErrorCountRef = useRef(0);
  const isAutoSkippingErrorRef = useRef(false);
  const lyricsCacheRef = useRef(new Map());
  const pendingSeekRef = useRef(null);
  const isVideoModeRef = useRef(isVideoMode);
  const videoPlayerRef = useRef(null);
  const exitVideoModeRef = useRef(null);
  const hasHydratedRemotePrefsRef = useRef(false);
  const isApplyingRemotePrefsRef = useRef(false);
  isVideoModeRef.current = isVideoMode;

  const openTrackContextMenu = useCallback((event, track) => {
    if (!track) return;
    event.preventDefault?.();
    setContextMenu({
      track,
      x: event.clientX,
      y: event.clientY,
    });
  }, []);

  const navigateTo = useCallback((page) => {
    const nextPage = VALID_PAGES.has(page) ? page : 'home';
    if (nextPage !== 'player') exitVideoModeRef.current?.();
    setActivePage(nextPage);
    if (window.location.hash !== `#${nextPage}`) {
      window.location.hash = `#${nextPage}`;
    }
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      const nextPage = getPageFromHash();
      if (nextPage !== 'player') exitVideoModeRef.current?.();
      setActivePage(nextPage);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    return subscribeToAuthChanges(async (firebaseUser) => {
      setUser(firebaseUser);
      setIsCheckingAuth(false);
      if (firebaseUser) {
        setHasCachedSession(true);
        localStorage.setItem(SESSION_KEY, '1');
        if (window.location.pathname === '/authenticate') {
          window.history.replaceState(null, '', `/app${window.location.hash}`);
        }
        try {
          const [cloudTracks, cloudPlayback] = await Promise.all([
            fetchUserTracks(firebaseUser.uid),
            fetchPlaybackState(firebaseUser.uid),
          ]);
          if (cloudTracks.length > 0) {
            setTracks(cloudTracks);
          }
          const liveNative = await ytPlayerRef.current?.getLiveStatus?.();
          if (liveNative?.videoId && liveNative.state !== 0) {
            setActiveTrackId(liveNative.videoId);
            setPositionSec(liveNative.positionSec || 0);
            setIsPlaying(liveNative.state === 1);
            const liveTrack = cloudTracks.find((t) => t.videoId === liveNative.videoId);
            ytPlayerRef.current?.setTrackMeta?.(liveTrack || null);
          } else if (cloudPlayback?.activeTrackId && (cloudPlayback.updatedAt || 0) >= initialPrefs.playbackUpdatedAt) {
            setActiveTrackId(cloudPlayback.activeTrackId);
            setPositionSec(cloudPlayback.positionSec || 0);
            const matchedTrack = cloudTracks.find((t) => t.videoId === cloudPlayback.activeTrackId);
            ytPlayerRef.current?.setTrackMeta?.(matchedTrack || null);
            ytPlayerRef.current?.cue(cloudPlayback.activeTrackId, cloudPlayback.positionSec || 0);
          } else if (initialPrefs.activeTrackId) {
            const matchedTrack = cloudTracks.find((t) => t.videoId === initialPrefs.activeTrackId);
            ytPlayerRef.current?.setTrackMeta?.(matchedTrack || null);
            ytPlayerRef.current?.cue(initialPrefs.activeTrackId, initialPrefs.positionSec || 0);
          }
        } catch (err) {
          console.error('Failed to load Firestore tracks:', err);
          if (err?.code === 'resource-exhausted' || String(err?.message || '').toLowerCase().includes('quota')) {
            setAuthError('Firebase daily free-tier quota exceeded (resets at midnight PT). Using cached library — or run Sync directly here.');
          }
        } finally {
          setUxState('ready');
        }
      } else {
        setHasCachedSession(false);
        setTracks([]);
        setActiveTrackId(null);
        setIsPlaying(false);
        ytPlayerRef.current?.pause();
        historyRef.current.clear();
        localStorage.removeItem(SESSION_KEY);
        localStorage.removeItem(TRACKS_CACHE_KEY);
        setUxState('ready');
      }
    });
  }, [initialPrefs.activeTrackId, initialPrefs.playbackUpdatedAt, initialPrefs.positionSec]);

  useEffect(() => {
    try {
      localStorage.setItem(TRACKS_CACHE_KEY, JSON.stringify(tracks));
    } catch {
      // Ignore storage quota errors for very large libraries
    }
  }, [tracks]);

  useEffect(() => {
    tracksRef.current = tracks;
  }, [tracks]);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', themeId);
    root.setAttribute('data-skin', skinId);
    if (themeId === 'custom') {
      root.style.setProperty('--accent', customThemeColor);
      root.style.setProperty('--accent-soft', hexToRgba(customThemeColor, 0.10));
      root.style.setProperty('--accent-border', hexToRgba(customThemeColor, 0.22));
      root.style.setProperty('--orb-1', hexToRgba(customThemeColor, 0.24));
      root.style.setProperty('--orb-2', hexToRgba(customThemeColor, 0.18));
    } else {
      ['--accent', '--accent-soft', '--accent-border', '--orb-1', '--orb-2']
        .forEach((property) => root.style.removeProperty(property));
    }
    try {
      localStorage.setItem(
        PREFS_KEY,
        JSON.stringify({
          skinId,
          themeId,
          customThemeColor,
          playerView,
          customLibraries,
          isSmartRotationActive,
          volume,
          sortBy,
          activeTrackId,
          positionSec: Math.round(positionSec),
          playbackUpdatedAt: Date.now(),
        })
      );
    } catch {
      // Ignore storage quota errors in restricted WebViews
    }
  }, [
    themeId,
    customThemeColor,
    skinId,
    playerView,
    customLibraries,
    isSmartRotationActive,
    volume,
    sortBy,
    activeTrackId,
    positionSec,
  ]);

  useEffect(() => {
    if (!user?.uid) {
      hasHydratedRemotePrefsRef.current = false;
      return undefined;
    }
    const applyRemotePrefs = (remote) => {
      if (!remote || typeof remote !== 'object') return;
      isApplyingRemotePrefsRef.current = true;
      if (VALID_THEME_IDS.has(remote.themeId)) setThemeId(remote.themeId);
      if (remote.skinId && SKIN_PRESETS[remote.skinId]) setSkinId(remote.skinId);
      if (remote.customThemeColor) setCustomThemeColor(normalizeHexColor(remote.customThemeColor));
      if (remote.playerView === 'turntable' || remote.playerView === 'classic') {
        setPlayerView(remote.playerView);
      }
      if (Array.isArray(remote.customLibraries)) setCustomLibraries(remote.customLibraries);
      if (typeof remote.sortBy === 'string') setSortBy(remote.sortBy);
      if (typeof remote.isSmartRotationActive === 'boolean') {
        setIsSmartRotationActive(remote.isSmartRotationActive);
      }
      setTimeout(() => {
        isApplyingRemotePrefsRef.current = false;
      }, 0);
    };

    fetchUserPreferences(user.uid)
      .then((remote) => {
        if (remote) applyRemotePrefs(remote);
        hasHydratedRemotePrefsRef.current = true;
      })
      .catch(() => {
        hasHydratedRemotePrefsRef.current = true;
      });

    return subscribeUserPreferences(user.uid, (remote) => {
      applyRemotePrefs(remote);
      hasHydratedRemotePrefsRef.current = true;
    });
  }, [user?.uid]);

  useEffect(() => {
    if (!user?.uid || !hasHydratedRemotePrefsRef.current || isApplyingRemotePrefsRef.current) {
      return undefined;
    }
    const timer = setTimeout(() => {
      saveUserPreferences(user.uid, {
        skinId,
        themeId,
        customThemeColor,
        playerView,
        customLibraries,
        sortBy,
        isSmartRotationActive,
      }).catch(() => {});
    }, 350);
    return () => clearTimeout(timer);
  }, [
    user?.uid,
    skinId,
    themeId,
    customThemeColor,
    playerView,
    customLibraries,
    sortBy,
    isSmartRotationActive,
  ]);

  useEffect(() => {
    if (!user || !activeTrackId) return undefined;
    const timer = setInterval(() => {
      if (isPlaying) {
        savePlaybackState(user.uid, { activeTrackId, positionSec: Math.round(positionSec) }).catch((err) =>
          console.error('Playback sync failed:', err)
        );
      }
    }, 10000);
    return () => clearInterval(timer);
  }, [user, activeTrackId, isPlaying, positionSec]);

  const activeTrack =
    tracks.find((t) => t.videoId === activeTrackId) ||
    (externalTrack?.videoId === activeTrackId ? externalTrack : null) ||
    tracks[0] ||
    null;
  const isSpotlit = Boolean(activeTrack?.spotlightUntil && activeTrack.spotlightUntil > Date.now());
  const activeLyricOffsetMs = activeTrack?.videoId ? lyricOffsets[activeTrack.videoId] || 0 : 0;
  const activeLyricIndex = useMemo(
    () =>
      lyricsKind === 'synced' || lyricsKind === 'syllable' || lyricsKind === 'word'
        ? findActiveLyricIndex(lyricsLines, positionSec * 1000 + activeLyricOffsetMs)
        : -1,
    [activeLyricOffsetMs, lyricsKind, lyricsLines, positionSec]
  );
  useEffect(() => {
    if (!['player', 'lyrics'].includes(activePage) || !activeTrack) {
      setLyricsStatus('empty');
      setLyricsKind('empty');
      setLyricsSource('');
      setLyricsLines([]);
      setLyricsTrackKey('');
      return undefined;
    }

    const cacheKey = getLyricsCacheKey(activeTrack);
    setLyricsTrackKey(cacheKey);
    const cached = lyricsCacheRef.current.get(cacheKey);
    if (cached) {
      setLyricsKind(cached.kind);
      setLyricsSource(cached.sourceLabel || '');
      setLyricsLines(cached.lines);
      setLyricsStatus(cached.kind === 'empty' ? 'empty' : 'ready');
      return undefined;
    }

    const controller = new AbortController();
    setLyricsStatus('loading');
    setLyricsKind('empty');
    setLyricsSource('');
    setLyricsLines([]);
    fetchTrackLyrics(activeTrack, { signal: controller.signal, sources: lyricsSources })
      .then((result) => {
        if (controller.signal.aborted) return;
        lyricsCacheRef.current.set(cacheKey, result);
        setLyricsKind(result.kind);
        setLyricsSource(result.sourceLabel || '');
        setLyricsLines(result.lines);
        setLyricsStatus(result.kind === 'empty' ? 'empty' : 'ready');
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        console.error('Lyrics lookup failed:', error);
        setLyricsStatus('error');
      });

    return () => controller.abort();
  }, [activePage, activeTrack, lyricsRetryCount, lyricsSources]);

  useEffect(() => {
    ytPlayerRef.current?.setCrossfadeConfig?.(crossfadeConfig);
  }, [crossfadeConfig]);

  useEffect(() => {
    if (getRuntimePlatform() !== 'electron') return;
    loadDesktopDeviceSettings().then((saved) => {
      if (!saved || typeof saved !== 'object') return;
      if (saved.crossfadeConfig) {
        setCrossfadeConfig(saved.crossfadeConfig);
        localStorage.setItem('brio_crossfade_v1', JSON.stringify(saved.crossfadeConfig));
      }
      if (typeof saved.sponsorBlockEnabled === 'boolean') {
        setSponsorBlockEnabled(saved.sponsorBlockEnabled);
        localStorage.setItem('brio_sponsorblock_v1', saved.sponsorBlockEnabled ? '1' : '0');
      }
      if (Array.isArray(saved.lyricsSources) && saved.lyricsSources.length > 0) {
        setLyricsSources(saved.lyricsSources);
        localStorage.setItem('brio_lyrics_sources_v1', JSON.stringify(saved.lyricsSources));
      }
      if (saved.translationConfig) {
        setTranslationConfig(saved.translationConfig);
        localStorage.setItem('brio_lyrics_trans_cfg_v1', JSON.stringify(saved.translationConfig));
      }
    });
  }, []);

  useEffect(() => {
    skipSegmentsRef.current = [];
    crossfadeTriggeredForRef.current = '';
    if (!sponsorBlockEnabled || !activeTrack?.videoId) return undefined;
    let cancelled = false;
    fetchSkipSegments(activeTrack.videoId, activeTrack.durationSec || 0).then((segs) => {
      if (!cancelled) skipSegmentsRef.current = segs;
    });
    return () => {
      cancelled = true;
    };
  }, [activeTrack?.durationSec, activeTrack?.videoId, sponsorBlockEnabled]);

  useEffect(() => {
    let isCancelled = false;
    extractPosterTint(activeTrack?.artworkUrl).then((tint) => {
      if (!isCancelled) setPosterTint(tint);
    });
    return () => {
      isCancelled = true;
    };
  }, [activeTrack?.artworkUrl]);

  useEffect(() => {
    const platform = getRuntimePlatform();
    const playerOptions = {
      elementId: 'brio-yt-player',
      onEnded: () => {
        if (getRuntimePlatform() !== 'capacitor' && !isVideoModeRef.current) handleNextRef.current?.();
      },
      onNext: () => handleNextRef.current?.(),
      onPrev: () => handlePrevRef.current?.(),
      onAutoAdvance: (videoId) => {
        const previousTrack = activeTrackRef.current;
        if (previousTrack?.videoId && previousTrack.videoId !== videoId) {
          historyRef.current.push(previousTrack);
        }
        setActiveTrackId(videoId);
        setPositionSec(0);
        setIsPlaying(true);
        const now = Date.now();
        const nextTracks = tracksRef.current.map((track) =>
          track.videoId === videoId
            ? { ...track, playCount: (track.playCount || 0) + 1, lastPlayedAt: now }
            : track
        );
        tracksRef.current = nextTracks;
        setTracks(nextTracks);
        persistTrackRef.current?.(nextTracks);
        const nextTrack = nextTracks.find((t) => t.videoId === videoId);
        if (nextTrack) ytPlayerRef.current?.setTrackMeta?.(nextTrack);
      },
      onStateChange: (state) => {
        if (isVideoModeRef.current) return;
        if (state === 1) {
          consecutiveErrorCountRef.current = 0;
          setIsPlaying(true);
        } else if (state === 2) {
          setIsPlaying(false);
        }
      },
      onAuthRequired: () => {
        setRequiresYouTubeSession(ENABLE_YOUTUBE_SESSION_CONTROLS);
        setAuthError(
          ENABLE_YOUTUBE_SESSION_CONTROLS
            ? 'Connect your YouTube session to play this track on Android.'
            : 'YouTube requires account verification for this track. Try another public track.'
        );
        setIsPlaying(false);
      },
      onError: (code) => {
        console.error('Player error code:', code);
        consecutiveErrorCountRef.current += 1;
        const current = activeTrackRef.current;
        if (consecutiveErrorCountRef.current >= 2) {
          setIsPlaying(false);
          setAuthError(
            `Playback stopped after ${consecutiveErrorCountRef.current} consecutive failed tracks (${code}). Check your connection or Retry.`
          );
          return;
        }
        const isEmbedBlocked = code === 101 || code === 150;
        if (isEmbedBlocked) {
          setAuthError(
            `"${current?.title || 'Track'}" could not play (${code}). Skipping to next track.`
          );
        } else {
          setAuthError(`"${current?.title || 'Track'}" failed to play (${code}). Skipping to next track.`);
        }
        isAutoSkippingErrorRef.current = true;
        handleNextRef.current?.();
      },
    };
    const player =
      platform === 'electron'
        ? new NativeAudioPlayer(playerOptions)
        : platform === 'capacitor'
          ? new CapacitorAudioPlayer(playerOptions)
          : new YouTubeWebPlayer(playerOptions);
    ytPlayerRef.current = player;
    player.setVolume(volume);
    player.setCrossfadeConfig?.(crossfadeConfigRef.current);
    if (initialPrefs.activeTrackId && !initialPrefs.activeTrackId.startsWith('ytm-')) {
      const cachedTrack = tracksRef.current.find((t) => t.videoId === initialPrefs.activeTrackId);
      player.setTrackMeta?.(cachedTrack || null);
      player.cue?.(initialPrefs.activeTrackId, initialPrefs.positionSec || 0);
    }
    if (ENABLE_YOUTUBE_SESSION_CONTROLS) {
      if (getRuntimePlatform() === 'electron') {
        getYouTubeSessionStatus().then((status) => setYouTubeSessionConnected(Boolean(status?.connected)));
      } else {
        player.getYouTubeSessionStatus?.().then((status) => setYouTubeSessionConnected(Boolean(status?.connected)));
      }
    }
    return () => player.destroy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (getRuntimePlatform() !== 'electron' || !youtubeSessionConnected) {
      setYtmPlaylists([]);
      return;
    }
    fetchYtmUserPlaylists()
      .then((list) => setYtmPlaylists(Array.isArray(list) ? list : []))
      .catch(() => setYtmPlaylists([]));
  }, [youtubeSessionConnected]);

  useEffect(() => {
    if (!ENABLE_YOUTUBE_SESSION_CONTROLS || !user || getRuntimePlatform() !== 'capacitor') return undefined;
    let isCancelled = false;
    ytPlayerRef.current?.getYouTubeSessionStatus?.().then((status) => {
      if (isCancelled) return;
      const isConnected = Boolean(status?.connected);
      setYouTubeSessionConnected(isConnected);
    });
    return () => {
      isCancelled = true;
    };
  }, [user]);

  useEffect(() => {
    if (activeTrack && getRuntimePlatform() === 'electron') {
      updateDesktopTray({ title: `${activeTrack.title} — ${activeTrack.artist}`, artworkUrl: activeTrack.artworkUrl });
    }
  }, [activeTrack]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.brioDesktop?.onTrayAction) return undefined;
    return window.brioDesktop.onTrayAction((action) => {
      if (action === 'togglePlay') shortcutsRef.current.togglePlay?.();
      else if (action === 'next') shortcutsRef.current.next?.();
      else if (action === 'prev') shortcutsRef.current.prev?.();
    });
  }, []);

  useEffect(() => {
    if (getRuntimePlatform() === 'capacitor') {
      let isCancelled = false;
      let progressListener = null;
      const startLiveUpdates = async () => {
        try {
          const liveUpdates = await import('./services/liveUpdates');
          if (isCancelled) return;
          const listener = await liveUpdates.listenForLiveUpdateProgress((percent) => {
            setUpdateStatus({ status: 'downloading', percent });
          });
          if (isCancelled) {
            listener.remove();
            return;
          }
          progressListener = listener;
          const readyResult = await liveUpdates.initializeLiveUpdates();
          if (isCancelled) return;
          if (readyResult.rollback) {
            setUpdateStatus({
              status: 'error',
              message: 'A previous live update failed to start and was safely rolled back.',
            });
          }
        } catch (error) {
          console.error('Unable to initialize Android live updates:', error);
          setUpdateStatus({ status: 'error', message: 'Android live updates could not initialize.' });
        }
      };
      startLiveUpdates();
      return () => {
        isCancelled = true;
        progressListener?.remove?.();
      };
    }

    if (!window.brioDesktop?.onUpdateStatus) return undefined;
    return window.brioDesktop.onUpdateStatus(setUpdateStatus);
  }, []);

  useEffect(() => {
    if (!isPlaying) return undefined;
    const duration = activeTrack?.durationSec || 200;
    const isRealYtTrack = Boolean(activeTrack?.videoId && !activeTrack.videoId.startsWith('ytm-'));
    let lastTime = performance.now();
    let frameId = 0;

    const tick = (now) => {
      const elapsedSec = (now - lastTime) / 1000;
      lastTime = now;
      if (!isScrubbingRef.current) {
        if (isRealYtTrack) {
          const ytState = ytPlayerRef.current?.getPlayerState?.();
          const ytTime = ytPlayerRef.current?.getCurrentTime();
          if (ytState === 1 && typeof ytTime === 'number' && ytTime >= 0) {
            const reportedDur = ytPlayerRef.current?.getDuration?.();
            if (Number.isFinite(reportedDur) && reportedDur > 0) {
              const rounded = Math.round(reportedDur);
              const currentDur = activeTrackRef.current?.durationSec || 0;
              if (!(currentDur > 0) || Math.abs(rounded - currentDur) > 2) {
                const id = activeTrackRef.current?.videoId;
                setExternalTrack((prev) => (prev && prev.videoId === id ? { ...prev, durationSec: rounded } : prev));
                setTracks((prev) =>
                  prev.some((t) => t.videoId === id && Math.abs((t.durationSec || 0) - rounded) > 2)
                    ? prev.map((t) => (t.videoId === id ? { ...t, durationSec: rounded } : t))
                    : prev,
                );
              }
            }
            const pendingSeek = pendingSeekRef.current;
            if (shouldHoldPendingSeek(pendingSeek, ytTime, now)) {
              setPositionSec(pendingSeek.targetSec);
            } else {
              pendingSeekRef.current = null;
              setPositionSec(ytTime);

              if (sponsorBlockRef.current && skipSegmentsRef.current.length > 0) {
                const seg = findActiveSkipSegment(skipSegmentsRef.current, ytTime);
                if (seg) {
                  ytPlayerRef.current?.seekTo?.(seg.end);
                  setPositionSec(seg.end);
                }
              }

              const playerDur = ytPlayerRef.current?.getDuration?.() || 0;
              const liveDur = playerDur > 0 ? playerDur : (activeTrackRef.current?.durationSec || 0);
              const cf = crossfadeConfigRef.current;
              const platformNow = getRuntimePlatform();
              const activeId = activeTrackRef.current?.videoId || '';
              const isPlayerSyncedToActive =
                platformNow !== 'electron' ||
                ytPlayerRef.current?.getPlayingVideoId?.() === activeId;

              const canDualDeckCrossfade =
                platformNow === 'electron' && !ytPlayerRef.current?.usingFallback;

              if (
                canDualDeckCrossfade &&
                isPlayerSyncedToActive &&
                cf?.enabled &&
                liveDur > cf.durationSec + 10 &&
                ytTime >= liveDur - (cf.durationSec + 8)
              ) {
                const upcoming = playNextQueueRef.current?.[0] || rotationHeapRef.current?.peek?.();
                if (upcoming?.videoId && upcoming.videoId !== activeId) {
                  ytPlayerRef.current?.prefetch?.(upcoming.videoId);
                }
              }

              if (
                cf?.enabled &&
                isPlayerSyncedToActive &&
                liveDur > cf.durationSec + 6 &&
                ytTime >= liveDur - cf.durationSec &&
                ytTime < liveDur - 0.5 &&
                crossfadeTriggeredForRef.current !== activeId
              ) {
                crossfadeTriggeredForRef.current = activeId;
                if (canDualDeckCrossfade) {
                  handleNextRef.current?.();
                } else if (platformNow === 'web' && ytPlayerRef.current?.fadeToVolume) {
                  // Web YouTube IFrame: fade out smoothly and let onEnded advance once.
                  const target = ytPlayerRef.current;
                  const restoreVol = volume;
                  target.fadeToVolume(0, cf.durationSec * 1000, () => {
                    setTimeout(() => {
                      target.fadeToVolume?.(restoreVol, 1200);
                    }, 350);
                  });
                }
              }
            }
          }
        } else {
          setPositionSec((prev) => {
            const next = prev + elapsedSec;
            return next < duration ? next : 0;
          });
        }
      }
      frameId = requestAnimationFrame(tick);
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [isPlaying, activeTrack?.durationSec, activeTrack?.videoId]);

  const searchIndex = useMemo(() => new InvertedSearchIndex(tracks), [tracks]);
  const rotationHeap = useMemo(
    () => new SmartRotationHeap(tracks, { pill: activePill }),
    [tracks, activePill]
  );
  rotationHeapRef.current = rotationHeap;

  const filteredTracks = useMemo(() => {
    const now = Date.now();
    const isBuiltIn = activePill === 'fresh' || activePill === 'unheard';
    const eligible = isBuiltIn
      ? tracks.filter((track) => isTrackEligible(track, activePill, now))
      : tracks.filter((track) => isTrackInCollection(track, activePill) && isTrackEligible(track, 'fresh', now));
    if (sortBy === 'default') return eligible;
    return [...eligible].sort((a, b) => {
      if (sortBy === 'recent') return (b.addedAt || 0) - (a.addedAt || 0);
      if (sortBy === 'title') return (a.title || '').localeCompare(b.title || '');
      if (sortBy === 'artist') return (a.artist || '').localeCompare(b.artist || '');
      if (sortBy === 'plays') return (b.playCount || 0) - (a.playCount || 0);
      if (sortBy === 'duration') return (b.durationSec || 0) - (a.durationSec || 0);
      return 0;
    });
  }, [tracks, activePill, sortBy]);

  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return [];
    return searchIndex.search(searchQuery, tracks).slice(0, 12);
  }, [tracks, searchQuery, searchIndex]);

  const pillCounts = useMemo(() => {
    const now = Date.now();
    const counts = {
      fresh: tracks.filter((t) => isTrackEligible(t, 'fresh', now)).length,
      unheard: tracks.filter((t) => isTrackEligible(t, 'unheard', now)).length,
    };
    for (const lib of customLibraries) {
      counts[lib.id] = tracks.filter((t) => isTrackInCollection(t, lib.id)).length;
    }
    return counts;
  }, [tracks, customLibraries]);

  const queuedIds = useMemo(() => new Set(playNextQueue.map((t) => t.videoId)), [playNextQueue]);
  const libraryIds = useMemo(() => new Set(tracks.map((t) => t.videoId)), [tracks]);
  const hasGymCollection = useMemo(() => customLibraries.some((l) => l.id === 'gym'), [customLibraries]);
  const isActiveInLibrary = Boolean(activeTrack?.videoId && libraryIds.has(activeTrack.videoId));

  useEffect(() => {
    if (getRuntimePlatform() !== 'capacitor' || !ytPlayerRef.current?.setUpcomingQueue) return;
    const upcoming = [];
    const seen = new Set(activeTrackId ? [activeTrackId] : []);
    for (const qTrack of playNextQueue) {
      if (qTrack?.videoId && !seen.has(qTrack.videoId)) {
        seen.add(qTrack.videoId);
        upcoming.push(qTrack);
      }
      if (upcoming.length >= 5) break;
    }
    if (upcoming.length < 5) {
      const pool = filteredTracks.filter((t) => !seen.has(t.videoId));
      if (isSmartRotationActive) {
        const queueHeap = new SmartRotationHeap(pool, { pill: activePill });
        while (upcoming.length < 5 && queueHeap.size() > 0) upcoming.push(queueHeap.popNext());
      } else {
        for (let i = pool.length - 1; i > 0; i -= 1) {
          const j = Math.floor(Math.random() * (i + 1));
          [pool[i], pool[j]] = [pool[j], pool[i]];
        }
        upcoming.push(...pool.slice(0, 5 - upcoming.length));
      }
    }
    ytPlayerRef.current.setUpcomingQueue(upcoming);
  }, [activePill, activeTrackId, playNextQueue, filteredTracks, isSmartRotationActive]);

  const handleVolumeChange = (nextVolume) => {
    setVolume(nextVolume);
    ytPlayerRef.current?.setVolume(nextVolume);
  };

  const handleVideoPositionChange = (currentTime) => {
    const pendingSeek = pendingSeekRef.current;
    if (shouldHoldPendingSeek(pendingSeek, currentTime, performance.now())) {
      setPositionSec(pendingSeek.targetSec);
      return;
    }
    pendingSeekRef.current = null;
    setPositionSec(currentTime);
  };

  const handleCheckForUpdates = async () => {
    if (getRuntimePlatform() === 'capacitor') {
      setUpdateStatus({ status: 'checking' });
      try {
        const { checkAndroidLiveUpdate } = await import('./services/liveUpdates');
        setUpdateStatus(await checkAndroidLiveUpdate());
      } catch (error) {
        console.error('Unable to check for Android live updates:', error);
        setUpdateStatus({ status: 'error', message: error.message || 'Live-update check failed.' });
      }
      return;
    }
    if (!window.brioDesktop?.checkForUpdates) {
      setUpdateStatus({ status: 'unsupported' });
      return;
    }
    setUpdateStatus({ status: 'checking' });
    try {
      const result = await window.brioDesktop.checkForUpdates();
      if (result?.status === 'unsupported') setUpdateStatus({ status: 'unsupported' });
    } catch (error) {
      console.error('Unable to check for app updates:', error);
      setUpdateStatus({ status: 'error', message: error.message || 'Update check failed.' });
    }
  };

  const handleInstallUpdate = async () => {
    if (getRuntimePlatform() === 'capacitor') {
      try {
        setUpdateStatus({ status: 'installing' });
        const { applyAndroidLiveUpdate } = await import('./services/liveUpdates');
        await applyAndroidLiveUpdate();
      } catch (error) {
        console.error('Unable to apply Android live update:', error);
        setUpdateStatus({ status: 'error', message: error.message || 'Live update could not be applied.' });
      }
      return;
    }
    try {
      await window.brioDesktop?.installUpdate?.();
    } catch (error) {
      console.error('Unable to install app update:', error);
      setUpdateStatus({ status: 'error', message: error.message || 'Update installation failed.' });
    }
  };

  const handleToggleVideoMode = () => {
    if (getRuntimePlatform() === 'capacitor' || !activeTrack) return;

    if (!isVideoModeRef.current) {
      const currentTime = ytPlayerRef.current?.getCurrentTime?.();
      if (Number.isFinite(currentTime)) setPositionSec(currentTime);
      pendingSeekRef.current = null;
      isVideoModeRef.current = true;
      ytPlayerRef.current?.pause();
      setIsVideoMode(true);
      return;
    }

    const currentTime = videoPlayerRef.current?.getCurrentTime?.();
    const resumeAt = Number.isFinite(currentTime) ? currentTime : positionSec;
    const videoState = videoPlayerRef.current?.getPlayerState?.();
    const shouldResume = videoState === 1 || (videoState !== 2 && isPlaying);
    isVideoModeRef.current = false;
    pendingSeekRef.current = { targetSec: resumeAt, startedAt: performance.now() };
    setPositionSec(resumeAt);
    setIsVideoMode(false);
    ytPlayerRef.current?.setTrackMeta?.(activeTrack);
    if (shouldResume && activeTrack.videoId && !activeTrack.videoId.startsWith('ytm-')) {
      setIsPlaying(true);
      ytPlayerRef.current?.loadAndPlay(activeTrack.videoId, resumeAt);
    } else {
      setIsPlaying(false);
      ytPlayerRef.current?.cue(activeTrack.videoId, resumeAt);
    }
  };

  exitVideoModeRef.current = () => {
    if (isVideoModeRef.current) handleToggleVideoMode();
  };

  const handleAddTrack = (track) => {
    if (!track?.videoId || libraryIds.has(track.videoId)) return;
    setTracks((prev) => {
      const next = [track, ...prev];
      persistLibrarySnapshot(next);
      return next;
    });
  };

  const playTrack = (track, recordHistory = true, updateRotationStats = isSmartRotationActive, resetErrors = true) => {
    if (!track) return;
    pendingSeekRef.current = null;
    const shouldResetErrors = resetErrors && !isAutoSkippingErrorRef.current;
    isAutoSkippingErrorRef.current = false;
    if (shouldResetErrors) {
      consecutiveErrorCountRef.current = 0;
      setAuthError(null);
    }
    if (recordHistory && activeTrack && activeTrack.videoId !== track.videoId) {
      historyRef.current.push(activeTrack);
      forwardHistoryRef.current = [];
      persistHistory();
    }
    const now = Date.now();
    if (!libraryIds.has(track.videoId)) {
      setExternalTrack(track);
    } else if (updateRotationStats) {
      setTracks((prev) => {
        const next = prev.map((t) =>
          t.videoId !== track.videoId
            ? t
            : { ...t, playCount: (t.playCount || 0) + 1, lastPlayedAt: now }
        );
        persistLibrarySnapshot(next);
        return next;
      });
    }
    setActiveTrackId(track.videoId);
    setPositionSec(0);
    // On Android native Media3, wait for STATE_READY + isPlaying before spinning the turntable
    setIsPlaying(getRuntimePlatform() !== 'capacitor');
    if (user) {
      savePlaybackState(user.uid, { activeTrackId: track.videoId, positionSec: 0 }).catch((err) =>
        console.error('Playback sync failed:', err)
      );
    }
    if (!track.videoId.startsWith('ytm-')) {
      ytPlayerRef.current?.setTrackMeta?.(track);
      if (isVideoModeRef.current) {
        ytPlayerRef.current?.pause();
      } else {
        ytPlayerRef.current?.loadAndPlay(track.videoId, 0);
      }
    } else {
      ytPlayerRef.current?.pause();
    }
  };

  const handleTogglePlay = () => {
    if (isVideoModeRef.current) {
      const next = !isPlaying;
      if (next) videoPlayerRef.current?.play();
      else videoPlayerRef.current?.pause();
      setIsPlaying(next);
      return;
    }
    if (getRuntimePlatform() === 'capacitor' && !isPlaying && activeTrack && !activeTrack.videoId.startsWith('ytm-')) {
      if (authError || consecutiveErrorCountRef.current > 0) {
        playTrack(activeTrack, false, false);
        return;
      }
      ytPlayerRef.current?.play();
      return;
    }
    setIsPlaying((prev) => {
      const next = !prev;
      if (activeTrack && !activeTrack.videoId.startsWith('ytm-')) {
        if (next) ytPlayerRef.current?.play();
        else ytPlayerRef.current?.pause();
      }
      if (!next && user && activeTrack) {
        savePlaybackState(user.uid, { activeTrackId: activeTrack.videoId, positionSec: Math.round(positionSec) }).catch(
          (err) => console.error('Playback sync failed:', err)
        );
      }
      return next;
    });
  };

  const handleSeek = (nextSec, shouldCommit = true) => {
    if (!Number.isFinite(nextSec)) return;
    const durationSec = activeTrack?.durationSec || nextSec;
    const targetSec = Math.max(0, Math.min(durationSec, nextSec));
    setPositionSec(targetSec);
    if (shouldCommit && activeTrack && !activeTrack.videoId.startsWith('ytm-')) {
      pendingSeekRef.current = { targetSec, startedAt: performance.now() };
      if (isVideoModeRef.current) videoPlayerRef.current?.seekTo(targetSec);
      else ytPlayerRef.current?.seekTo(targetSec);
    }
  };

  const handleScrubStart = () => {
    isScrubbingRef.current = true;
    wasPlayingBeforeScrubRef.current = isPlaying;
    if (isPlaying && activeTrack && !activeTrack.videoId.startsWith('ytm-')) {
      ytPlayerRef.current?.pause();
    }
  };

  const handleScrubMove = () => {};

  const handleScrubEnd = (finalSec) => {
    isScrubbingRef.current = false;
    const durationSec = activeTrack?.durationSec || finalSec;
    const targetSec = Math.max(0, Math.min(durationSec, finalSec));
    pendingSeekRef.current = { targetSec, startedAt: performance.now() };
    setPositionSec(targetSec);
    if (activeTrack && !activeTrack.videoId.startsWith('ytm-')) {
      ytPlayerRef.current?.seekTo(targetSec);
      if (wasPlayingBeforeScrubRef.current) {
        ytPlayerRef.current?.play();
      }
    }
    wasPlayingBeforeScrubRef.current = false;
  };

  const handleNextFallback = () => {
    if (playNextQueue.length > 0) {
      const [nextQueued, ...rest] = playNextQueue;
      setPlayNextQueue(rest);
      playTrack(nextQueued);
      return;
    }

    if (isSmartRotationActive) {
      const now = Date.now();
      let candidate = rotationHeap.popNext();
      if (candidate && candidate.videoId === activeTrackId && rotationHeap.size() > 0) {
        candidate = rotationHeap.popNext();
      }
      if (candidate) {
        const updated = { ...candidate, playCount: (candidate.playCount || 0) + 1, lastPlayedAt: now };
        rotationHeap.updateTrack(updated, now);
        playTrack(candidate, true, true);
        return;
      }
    }

    if (filteredTracks.length > 0) {
      const pool = filteredTracks.length > 1
        ? filteredTracks.filter((t) => t.videoId !== activeTrackId)
        : filteredTracks;
      const randomTrack = pool[Math.floor(Math.random() * pool.length)];
      playTrack(randomTrack, true, false);
    }
  };

  const handleNext = () => {
    if (forwardHistoryRef.current.length > 0) {
      const forwardTrack = forwardHistoryRef.current.pop();
      if (forwardTrack) {
        if (activeTrack && activeTrack.videoId !== forwardTrack.videoId) {
          historyRef.current.push(activeTrack);
        }
        persistHistory();
        playTrack(forwardTrack, false);
        return;
      }
    }

    if (getRuntimePlatform() !== 'capacitor' || !ytPlayerRef.current?.advanceNativeQueue) {
      handleNextFallback();
      return;
    }

    ytPlayerRef.current.advanceNativeQueue()
      .then((result) => {
        if (result?.advanced) {
          if (activeTrackRef.current && activeTrackRef.current.videoId !== result.videoId) {
            historyRef.current.push(activeTrackRef.current);
            persistHistory();
          }
          if (playNextQueue.length > 0) setPlayNextQueue((prev) => prev.slice(1));
          if (result.videoId) {
            const matchedTrack =
              tracksRef.current.find((t) => t.videoId === result.videoId) ||
              playNextQueue.find((t) => t.videoId === result.videoId) ||
              null;
            ytPlayerRef.current?.setTrackMeta?.(matchedTrack);
            setActiveTrackId(result.videoId);
            setPositionSec(0);
          }
          return;
        }
        handleNextFallback();
      })
      .catch((err) => {
        console.error('Native next queue failed:', err);
        handleNextFallback();
      });
  };

  const handlePrev = () => {
    const previousTrack = historyRef.current.popPrevious();
    if (previousTrack) {
      if (activeTrack && activeTrack.videoId !== previousTrack.videoId) {
        forwardHistoryRef.current.push(activeTrack);
      }
      persistHistory();
      playTrack(previousTrack, false);
      return;
    }
    if (filteredTracks.length === 0) return;
    const idx = filteredTracks.findIndex((t) => t.videoId === activeTrackId);
    const fallbackPrev = filteredTracks[(idx - 1 + filteredTracks.length) % filteredTracks.length];
    if (activeTrack && fallbackPrev && activeTrack.videoId !== fallbackPrev.videoId) {
      forwardHistoryRef.current.push(activeTrack);
      persistHistory();
    }
    playTrack(fallbackPrev, false);
  };

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return undefined;
    if (getRuntimePlatform() === 'capacitor') return undefined;
    try {
      if (activeTrack) {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: activeTrack.title || 'Brio',
          artist: activeTrack.artist || '',
          album: activeTrack.album || '',
          artwork: activeTrack.artworkUrl
            ? [{ src: activeTrack.artworkUrl, sizes: '512x512', type: 'image/jpeg' }]
            : [],
        });
      }
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
      navigator.mediaSession.setActionHandler('play', () => shortcutsRef.current.togglePlay?.());
      navigator.mediaSession.setActionHandler('pause', () => shortcutsRef.current.togglePlay?.());
      navigator.mediaSession.setActionHandler('previoustrack', () => handlePrevRef.current?.());
      navigator.mediaSession.setActionHandler('nexttrack', () => handleNextRef.current?.());
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (typeof details?.seekTime === 'number') handleSeek(details.seekTime);
      });
    } catch {
      // Ignore MediaSession errors in unsupported browsers
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTrack?.videoId, activeTrack?.title, isPlaying]);

  useEffect(() => {
    handleNextRef.current = handleNext;
    handlePrevRef.current = handlePrev;
    activeTrackRef.current = activeTrack;
    persistTrackRef.current = persistLibrarySnapshot;
    shortcutsRef.current = {
      togglePlay: handleTogglePlay,
      seekBy: (delta) => {
        const duration = activeTrack?.durationSec || 0;
        const nextSec = Math.max(0, Math.min(duration, positionSec + delta));
        handleSeek(nextSec);
      },
      prev: handlePrev,
      next: handleNext,
      toggleSpotlight: handleToggleSpotlight,
      toggleMute: () => {
        if (volume > 0) {
          lastNonZeroVolRef.current = volume;
          handleVolumeChange(0);
        } else {
          handleVolumeChange(lastNonZeroVolRef.current || 80);
        }
      },
    };
  });

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsPaletteOpen((prev) => !prev);
        return;
      }

      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const key = e.key.toLowerCase();
      if (e.code === 'Space') {
        e.preventDefault();
        shortcutsRef.current.togglePlay?.();
      } else if (key === 'j') {
        shortcutsRef.current.seekBy?.(-10);
      } else if (key === 'l') {
        shortcutsRef.current.seekBy?.(10);
      } else if (e.key === 'ArrowLeft') {
        shortcutsRef.current.prev?.();
      } else if (e.key === 'ArrowRight') {
        shortcutsRef.current.next?.();
      } else if (key === 's') {
        shortcutsRef.current.toggleSpotlight?.();
      } else if (key === 'm') {
        shortcutsRef.current.toggleMute?.();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSignIn = async () => {
    setAuthError('');
    try {
      await signInWithGoogle();
    } catch (err) {
      console.error('Google sign-in failed:', err);
      const message =
        err?.code === 'auth/configuration-not-found'
          ? 'Enable Authentication → Google Sign-In in your Firebase Console.'
          : err?.message || 'Sign-in failed. Check Firebase Auth settings.';
      setAuthError(message);
      setUxState('error');
    }
  };

  const handleSignOut = async () => {
    try {
      await signOutUser();
      setHasCachedSession(false);
      setTracks([]);
      setActiveTrackId(null);
      setIsPlaying(false);
      ytPlayerRef.current?.pause();
      historyRef.current.clear();
    } catch (err) {
      console.error('Sign-out failed:', err);
    }
  };

  const persistLibrarySnapshot = (nextTracks) => {
    if (!user || !Array.isArray(nextTracks)) return;
    saveUserLibrarySnapshot(user.uid, nextTracks).catch((err) => console.error('Firestore save failed:', err));
  };

  const handleToggleSpotlight = () => {
    const now = Date.now();
    setTracks((prev) => {
      const next = prev.map((t) =>
        t.videoId !== activeTrack.videoId
          ? t
          : { ...t, spotlightUntil: t.spotlightUntil && t.spotlightUntil > now ? null : now + 14 * DAY_MS }
      );
      persistLibrarySnapshot(next);
      return next;
    });
  };

  const handleToggleCollection = (videoId, collectionId = 'gym') => {
    setTracks((prev) => {
      const next = prev.map((t) => {
        if (t.videoId !== videoId) return t;
        const currentCols = new Set(Array.isArray(t.collections) ? t.collections : []);
        if (t.isGym) currentCols.add('gym');
        if (currentCols.has(collectionId)) currentCols.delete(collectionId);
        else currentCols.add(collectionId);
        return {
          ...t,
          collections: [...currentCols],
          isGym: currentCols.has('gym'),
        };
      });
      persistLibrarySnapshot(next);
      return next;
    });
  };

  const handleToggleGym = (videoId) => handleToggleCollection(videoId, 'gym');

  const handleAddCustomLibrary = (label) => {
    const trimmed = String(label || '').trim();
    if (!trimmed) return;
    const baseId = trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'custom';
    const uniqueId = customLibraries.some((l) => l.id === baseId) ? `${baseId}-${Date.now().toString(36).slice(-4)}` : baseId;
    setCustomLibraries((prev) => [...prev, { id: uniqueId, label: trimmed }]);
  };

  const handleRenameCustomLibrary = (id, label) => {
    setCustomLibraries((prev) => prev.map((l) => (l.id === id ? { ...l, label } : l)));
  };

  const handleDeleteCustomLibrary = (id) => {
    setCustomLibraries((prev) => prev.filter((l) => l.id !== id));
    if (activePill === id) setActivePill('fresh');
  };

  const handleImportTracks = (incomingTracks = []) => {
    if (!Array.isArray(incomingTracks) || incomingTracks.length === 0) return;
    setTracks((prev) => {
      const existing = new Set(prev.map((t) => t.videoId));
      const additions = incomingTracks
        .filter((t) => t?.videoId && !existing.has(t.videoId))
        .map((t) => ({ ...t, addedAt: t.addedAt || Date.now(), playCount: t.playCount || 0 }));
      if (additions.length === 0) return prev;
      const next = [...additions, ...prev];
      persistLibrarySnapshot(next);
      return next;
    });
  };

  const handleUnimportTracks = (videoIds = []) => {
    const idSet = new Set((videoIds || []).filter(Boolean));
    if (idSet.size === 0) return;
    setTracks((prev) => {
      const next = prev.filter((t) => !idSet.has(t.videoId));
      persistLibrarySnapshot(next);
      return next;
    });
  };

  const handleImportAsPill = ({ pillId, label, tracks: incomingTracks = [], remove = false }) => {
    if (!pillId) return;
    if (remove) {
      setCustomLibraries((prev) => prev.filter((l) => l.id !== pillId));
      setTracks((prev) => {
        const next = prev.map((t) => {
          if (!Array.isArray(t.collections)) return t;
          const filtered = t.collections.filter((c) => c !== pillId);
          return filtered.length === t.collections.length ? t : { ...t, collections: filtered };
        });
        persistLibrarySnapshot(next);
        return next;
      });
      if (activePill === pillId) setActivePill('fresh');
      return;
    }
    setCustomLibraries((prev) =>
      prev.some((l) => l.id === pillId) ? prev : [...prev, { id: pillId, label }],
    );
    const incomingIds = new Set(incomingTracks.map((t) => t?.videoId).filter(Boolean));
    setTracks((prev) => {
      const existing = new Set(prev.map((t) => t.videoId));
      const updatedExisting = prev.map((t) =>
        incomingIds.has(t.videoId)
          ? {
              ...t,
              collections: Array.from(new Set([...(t.collections || []), pillId])),
            }
          : t,
      );
      const additions = incomingTracks
        .filter((t) => t?.videoId && !existing.has(t.videoId))
        .map((t) => ({
          ...t,
          addedAt: t.addedAt || Date.now(),
          playCount: t.playCount || 0,
          collections: [pillId],
        }));
      const next = [...additions, ...updatedExisting];
      persistLibrarySnapshot(next);
      return next;
    });
  };

  const dismissToastUndo = useCallback(() => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToastUndo((prev) => {
      prev?.onCommit?.();
      return null;
    });
  }, []);

  const showToastUndo = useCallback(
    (message, onUndo, onCommit) => {
      dismissToastUndo();
      setToastUndo({ message, onUndo, onCommit });
      toastTimerRef.current = setTimeout(() => {
        toastTimerRef.current = null;
        setToastUndo((prev) => {
          prev?.onCommit?.();
          return null;
        });
      }, 5000);
    },
    [dismissToastUndo],
  );

  const handleUndoAction = useCallback(() => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToastUndo((prev) => {
      prev?.onUndo?.();
      return null;
    });
  }, []);

  useEffect(() => {
    const onUndoKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && toastUndo) {
        const tag = e.target?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable) return;
        e.preventDefault();
        handleUndoAction();
      }
    };
    window.addEventListener('keydown', onUndoKey);
    return () => window.removeEventListener('keydown', onUndoKey);
  }, [handleUndoAction, toastUndo]);

  const handleRemoveTrack = (track) => {
    if (!track?.videoId) return;
    const prevTracks = tracks;
    const nextTracks = prevTracks.filter((t) => t.videoId !== track.videoId);
    setTracks(nextTracks);
    setPlayNextQueue((prev) => prev.filter((t) => t.videoId !== track.videoId));
    if (activeTrackId === track.videoId) {
      handleNext();
    }
    showToastUndo(
      `Removed "${track.title}"`,
      () => setTracks(prevTracks),
      () => persistLibrarySnapshot(nextTracks),
    );
  };

  const handleClearUpNext = () => {
    if (playNextQueue.length === 0) return;
    const snapshot = playNextQueue;
    setPlayNextQueue([]);
    showToastUndo(
      `Cleared ${snapshot.length} queued track${snapshot.length === 1 ? '' : 's'}`,
      () => setPlayNextQueue(snapshot),
    );
  };

  const handlePlayQueue = (list = [], startIdx = 0) => {
    if (!Array.isArray(list) || list.length === 0) return;
    const safeIdx = Math.max(0, Math.min(list.length - 1, startIdx));
    const target = list[safeIdx];
    const upcoming = list.slice(safeIdx + 1);
    setPlayNextQueue(upcoming);
    playTrack(target);
  };

  const handleOpenArtist = async (target) => {
    if (!target) return;
    if (typeof target === 'string' && target.startsWith('UC')) {
      setSelectedArtistId(target);
      navigateTo('artist');
      return;
    }
    const linkedId = typeof target === 'object' ? target.artistLinks?.find((a) => a.id)?.id : null;
    if (linkedId) {
      setSelectedArtistId(linkedId);
      navigateTo('artist');
      return;
    }
    const artistName = typeof target === 'string' ? target : target.artist;
    if (!artistName) return;
    try {
      const resolvedId = await resolveYtmArtistId(artistName);
      if (resolvedId) {
        setSelectedArtistId(resolvedId);
        navigateTo('artist');
      }
    } catch {
      // Ignore transient artist lookup failures
    }
  };

  const handleOpenAlbum = (browseId) => {
    if (!browseId) return;
    setSelectedAlbumId(browseId);
    navigateTo('album');
  };

  const handleOpenBrowseItem = (item) => {
    if (!item) return;
    if (item.kind === 'artist' && item.browseId) {
      handleOpenArtist(item.browseId);
      return;
    }
    if (item.kind === 'album' && item.browseId) {
      handleOpenAlbum(item.browseId);
      return;
    }
    if (item.kind === 'playlist' && (item.playlistId || item.browseId)) {
      setSelectedYtmPlaylist({
        ...item,
        playlistId: item.playlistId || String(item.browseId).replace(/^VL/, ''),
      });
      navigateTo('ytm-playlist');
      return;
    }
    if (item.videoId) {
      playTrack(item);
    }
  };

  const handleToggleHideArtist = (artistId) => {
    if (!artistId) return;
    setHiddenArtists((prev) => {
      const exists = prev.includes(artistId);
      const next = exists ? prev.filter((id) => id !== artistId) : [...prev, artistId];
      localStorage.setItem('brio_hidden_artists', JSON.stringify(next));
      return next;
    });
  };

  const handleResetRotation = () => {
    const resetTracks = tracks.map((t) => ({
      ...t,
      playCount: 0,
      play_count: 0,
      lastPlayedAt: null,
      last_played_at: null,
      spotlightUntil: null,
      snoozedUntil: null,
    }));
    historyRef.current.clear();
    forwardHistoryRef.current = [];
    setPlayNextQueue([]);
    localStorage.removeItem('brio_playback_history_v1');
    setTracks(resetTracks);
    persistLibrarySnapshot(resetTracks);
  };

  const handleConnectYouTubeSession = async () => {
    try {
      if (getRuntimePlatform() === 'electron') {
        const result = await connectYouTubeMusic();
        setYouTubeSessionConnected(Boolean(result?.connected));
      } else {
        await ytPlayerRef.current?.connectYouTubeSession?.();
        setYouTubeSessionConnected(true);
      }
      setRequiresYouTubeSession(false);
      setAuthError('');
    } catch (err) {
      setAuthError(err?.message || 'Could not connect your YouTube session.');
    }
  };

  const handleClearYouTubeSession = async () => {
    if (getRuntimePlatform() === 'electron') {
      await disconnectYouTubeMusic();
    } else {
      await ytPlayerRef.current?.clearYouTubeSession?.();
    }
    setYouTubeSessionConnected(false);
  };

  const PlayerComponent = playerView === 'turntable' ? TurntablePlayer : ClassicPlayer;
  const hasLyricsForActiveTrack = lyricsTrackKey === getLyricsCacheKey(activeTrack)
    && lyricsStatus === 'ready'
    && lyricsLines.length > 0;
  const lyricsDisabledHint = lyricsTrackKey !== getLyricsCacheKey(activeTrack) || lyricsStatus === 'loading'
    ? 'Checking for lyrics…'
    : lyricsStatus === 'error'
      ? 'Could not check lyrics. Click to retry.'
      : 'Lyrics not available for this song.';
  const handleOpenLyrics = () => {
    if (hasLyricsForActiveTrack) navigateTo('lyrics');
  };
  const handleRetryLyrics = lyricsStatus === 'error'
    ? () => setLyricsRetryCount((count) => count + 1)
    : undefined;
  const activeOrbStyle = ['player', 'lyrics'].includes(activePage) && posterTint ? { background: posterTint } : undefined;
  const isWeb = getRuntimePlatform() === 'web';

  useEffect(() => {
    if (isWeb && !isCheckingAuth && !user && window.location.pathname !== '/authenticate') {
      window.history.replaceState(null, '', '/authenticate');
    }
  }, [isWeb, isCheckingAuth, user]);

  useEffect(() => {
    activePageRef.current = activePage;
  }, [activePage]);

  useEffect(() => {
    if (getRuntimePlatform() !== 'capacitor') return undefined;
    let listenerHandle = null;
    let hintTimer = 0;

    CapacitorApp.addListener('backButton', () => {
      if (activePageRef.current === 'lyrics') {
        navigateTo('player');
        return;
      }
      if (activePageRef.current !== 'home') {
        navigateTo('home');
        return;
      }
      const now = Date.now();
      if (now - lastBackPressRef.current < 2000) {
        CapacitorApp.exitApp();
      } else {
        lastBackPressRef.current = now;
        setShowExitHint(true);
        if (hintTimer) clearTimeout(hintTimer);
        hintTimer = setTimeout(() => setShowExitHint(false), 2000);
      }
    }).then((handle) => {
      listenerHandle = handle;
    });

    return () => {
      if (hintTimer) clearTimeout(hintTimer);
      listenerHandle?.remove?.();
    };
  }, [navigateTo]);

  useEffect(() => {
    if (!user) return undefined;
    let lastSyncAt = Date.now();
    const onFocus = async () => {
      if (Date.now() - lastSyncAt < 30000) return;
      lastSyncAt = Date.now();
      try {
        const cloudTracks = await fetchUserTracks(user.uid);
        if (cloudTracks.length > 0) setTracks(cloudTracks);
      } catch (err) {
        console.error('Focus track refresh failed:', err);
      }
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [user]);

  const oauthPort = typeof window !== 'undefined'
    ? new URLSearchParams(window.location.search).get('brioOAuthPort')
    : null;

  if (oauthPort) {
    return <BrowserOAuthBridge port={oauthPort} />;
  }

  if (!hasCachedSession && !user) {
    return (
      <>
        <DesktopWindowBar />
        <AuthGate
          isCheckingAuth={isCheckingAuth}
          authError={authError}
          onSignIn={handleSignIn}
          onClearError={() => setAuthError('')}
        />
      </>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      {showSplash && <SplashScreen onComplete={() => setShowSplash(false)} />}
      <DesktopWindowBar />
      {showExitHint && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[110] px-4 py-2 rounded-full text-xs font-medium whitespace-nowrap bg-[rgba(18,18,22,0.92)] border border-[var(--glass-border)] text-[var(--text)] shadow-lg pointer-events-none">
          Press back again to exit Brio
        </div>
      )}
      <div className="relative h-[100dvh] overflow-hidden bg-[var(--bg)] text-[var(--text)] flex flex-col">
        <div className="ambient-field" aria-hidden="true">
          <div className="orb orb-1" style={activeOrbStyle} />
          <div className="orb orb-2" />
          <div className="orb orb-3" style={activeOrbStyle} />
        </div>

        <div className="relative z-10 w-full flex-1 min-h-0 flex flex-col">
          <div className="shrink-0 relative z-50">
            {activePage !== 'player' && activePage !== 'lyrics' && (
              <HeaderBar
                user={user}
                isCheckingAuth={isCheckingAuth}
                hasCachedSession={hasCachedSession}
                searchQuery={searchQuery}
                searchResults={searchResults}
                libraryIds={libraryIds}
                onSearchChange={setSearchQuery}
                onSelectTrack={playTrack}
                onOpenPlayer={() => navigateTo('player')}
                onQueueNext={(track) => setPlayNextQueue((prev) => [...prev, track])}
                onAddTrack={handleAddTrack}
                onSignIn={handleSignIn}
                onSignOut={handleSignOut}
                onOpenHome={() => navigateTo('home')}
                onOpenSearch={() => navigateTo('search')}
                onOpenArtist={handleOpenArtist}
                onOpenPlaylist={(pl) => {
                  setSelectedYtmPlaylist(pl);
                  navigateTo('ytm-playlist');
                }}
                onOpenCommandPalette={() => setIsPaletteOpen(true)}
                isUpNextOpen={isUpNextOpen}
                upNextCount={playNextQueue.length}
                onToggleUpNext={() => {
                  setIsUpNextOpen((prev) => {
                    const next = !prev;
                    localStorage.setItem('brio_upnext_open', next ? '1' : '0');
                    return next;
                  });
                }}
              />
            )}
          </div>

          {activePage === 'lyrics' ? (
            <LyricsPage
              track={activeTrack}
              status={lyricsStatus}
              lyricsKind={lyricsKind}
              lyricsSource={lyricsSource}
              lyrics={lyricsLines}
              activeLineIndex={activeLyricIndex}
              positionSec={positionSec}
              translationEnabled={translationConfig.enabled}
              translationLang={translationConfig.targetLang}
              translationFallbackLang={translationConfig.fallbackLang}
              lyricOffsetMs={activeLyricOffsetMs}
              onChangeLyricOffset={(nextOffset) => {
                if (!activeTrack?.videoId) return;
                setLyricOffsets((prev) => {
                  const next = { ...prev, [activeTrack.videoId]: nextOffset };
                  localStorage.setItem('brio_lyric_offsets_v1', JSON.stringify(next));
                  return next;
                });
              }}
              onBack={() => navigateTo('player')}
              onRetry={() => setLyricsRetryCount((count) => count + 1)}
              onSeek={handleSeek}
            />
          ) : activePage === 'player' && activeTrack ? (
            <div className="flex-1 min-h-0">
              <PlayerComponent
                key={activeTrack.videoId}
                track={activeTrack}
                activePillLabel={PILL_LABELS[activePill] || 'Fresh Rotation'}
                isSmartRotationActive={isSmartRotationActive}
                positionSec={positionSec}
                isPlaying={isPlaying}
                isInLibrary={isActiveInLibrary}
                isSpotlit={isSpotlit}
                isVideoMode={isVideoMode}
                volume={volume}
                onChangeVolume={handleVolumeChange}
                onAddTrack={handleAddTrack}
                onSeek={handleSeek}
                onScrubStart={handleScrubStart}
                onScrubMove={handleScrubMove}
                onScrubEnd={handleScrubEnd}
                onBack={() => navigateTo('library')}
                onTogglePlay={handleTogglePlay}
                onPrev={handlePrev}
                onNext={handleNext}
                onToggleSpotlight={handleToggleSpotlight}
                onToggleGym={hasGymCollection ? handleToggleGym : undefined}
                onOpenLyrics={handleOpenLyrics}
                onOpenArtist={handleOpenArtist}
                lyricsDisabled={!hasLyricsForActiveTrack}
                lyricsDisabledHint={lyricsDisabledHint}
                onRetryLyrics={handleRetryLyrics}
                onToggleVideoMode={handleToggleVideoMode}
                videoPlayerRef={videoPlayerRef}
                onPositionChange={handleVideoPositionChange}
                onPlayingChange={setIsPlaying}
                onVideoEnded={() => {
                  setIsPlaying(false);
                  isAutoSkippingErrorRef.current = true;
        handleNextRef.current?.();
                }}
              />
            </div>
          ) : (
            <div className="flex-1 min-h-0 flex">
              <SidebarNav
                activePage={activePage}
                isCollapsed={isSidebarCollapsed}
                onToggleCollapse={() => {
                  setIsSidebarCollapsed((prev) => {
                    const next = !prev;
                    localStorage.setItem('brio_sidebar_collapsed', next ? '1' : '0');
                    return next;
                  });
                }}
                onNavigate={navigateTo}
                customLibraries={customLibraries}
                ytmPlaylists={ytmPlaylists}
                youtubeSessionConnected={youtubeSessionConnected}
                onSelectCollection={(collectionId) => {
                  setActivePill(collectionId);
                  navigateTo('library');
                }}
                onDropTrackToCollection={(collectionId, track) => {
                  if (!track?.videoId) return;
                  handleToggleCollection(track, collectionId);
                }}
                onSelectYtmPlaylist={(pl) => {
                  setSelectedYtmPlaylist({ ...pl, isYtmAccountPlaylist: true });
                  navigateTo('ytm-playlist');
                }}
                onDropTrackToYtmPlaylist={async (pl, track) => {
                  if (!pl?.playlistId || !track?.videoId) return;
                  try {
                    await addToYtmPlaylist(pl.playlistId, track.videoId);
                  } catch {
                    // Ignore transient write failures
                  }
                }}
                onCreateYtmPlaylist={async (title) => {
                  if (!title?.trim()) return;
                  try {
                    await createYtmPlaylist(title.trim());
                    const refreshed = await fetchYtmUserPlaylists();
                    setYtmPlaylists(Array.isArray(refreshed) ? refreshed : []);
                  } catch {
                    // Ignore transient create failures
                  }
                }}
              />
              <main className="flex-1 min-w-0 min-h-0 overflow-y-auto px-4 py-4 sm:px-6 sm:py-6 lg:px-8">
                <div key={activePage} className="page-enter w-full">
                {activePage === 'settings' && (
                  <SettingsPage
                    appVersion={import.meta.env.VITE_APP_VERSION}
                    initialTab={settingsInitialTab}
                    youtubeSessionConnected={youtubeSessionConnected}
                    onConnectYouTubeSession={handleConnectYouTubeSession}
                    onClearYouTubeSession={handleClearYouTubeSession}
                    themeId={themeId}
                    skinId={skinId}
                    customThemeColor={customThemeColor}
                    playerView={playerView}
                    updateStatus={updateStatus}
                    onBack={() => navigateTo('home')}
                    onChangeSkin={(nextSkinId) => {
                      const preset = SKIN_PRESETS[nextSkinId];
                      if (!preset) return;
                      setSkinId(preset.id);
                      if (preset.defaultThemeId === 'custom' && preset.defaultCustomColor) {
                        setCustomThemeColor(preset.defaultCustomColor);
                        setThemeId('custom');
                      } else if (preset.defaultThemeId) {
                        setThemeId(preset.defaultThemeId);
                      }
                    }}
                    onChangeTheme={setThemeId}
                    onChangeCustomThemeColor={(color) => {
                      setCustomThemeColor(color);
                      setThemeId('custom');
                    }}
                    onChangePlayerView={setPlayerView}
                    customLibraries={customLibraries}
                    onAddCustomLibrary={handleAddCustomLibrary}
                    onRenameCustomLibrary={handleRenameCustomLibrary}
                    onDeleteCustomLibrary={handleDeleteCustomLibrary}
                    onResetRotation={handleResetRotation}
                    onOpenSync={() => navigateTo('sync')}
                    onOpenWrapped={() => navigateTo('wrapped')}
                    onOpenInfo={() => navigateTo('info')}
                    crossfadeConfig={crossfadeConfig}
                    onChangeCrossfadeConfig={(next) => {
                      setCrossfadeConfig(next);
                      localStorage.setItem('brio_crossfade_v1', JSON.stringify(next));
                      saveDesktopDeviceSettings({ crossfadeConfig: next });
                    }}
                    audioEngineStatus={
                      getRuntimePlatform() === 'electron'
                        ? ytPlayerRef.current?.usingFallback
                          ? 'YouTube IFrame Fallback (stream restricted)'
                          : ytPlayerRef.current?.getPlayingVideoId?.()
                          ? `Dual-Deck Web Audio (${crossfadeConfig.curve})`
                          : 'Dual-Deck Web Audio (ready)'
                        : getRuntimePlatform() === 'capacitor'
                        ? ytPlayerRef.current?.usingFallback
                          ? 'YouTube IFrame Fallback'
                          : 'Android Media3 (ExoPlayer)'
                        : 'Web YouTube IFrame'
                    }
                    sponsorBlockEnabled={sponsorBlockEnabled}
                    onToggleSponsorBlock={(next) => {
                      setSponsorBlockEnabled(next);
                      localStorage.setItem('brio_sponsorblock_v1', next ? '1' : '0');
                      saveDesktopDeviceSettings({ sponsorBlockEnabled: next });
                    }}
                    hiddenArtists={hiddenArtists}
                    onUnhideArtist={(id) => handleToggleHideArtist(id)}
                    chartsCountry={localStorage.getItem('brio_charts_country') || 'IN'}
                    onChangeChartsCountry={(code) => localStorage.setItem('brio_charts_country', code)}
                    lyricsSources={lyricsSources}
                    onChangeLyricsSources={(next) => {
                      setLyricsSources(next);
                      lyricsCacheRef.current.clear();
                      localStorage.setItem('brio_lyrics_sources_v1', JSON.stringify(next));
                      saveDesktopDeviceSettings({ lyricsSources: next });
                    }}
                    translationConfig={translationConfig}
                    onChangeTranslationConfig={(next) => {
                      setTranslationConfig(next);
                      localStorage.setItem('brio_lyrics_trans_cfg_v1', JSON.stringify(next));
                      saveDesktopDeviceSettings({ translationConfig: next });
                    }}
                    onCheckForUpdates={handleCheckForUpdates}
                    onInstallUpdate={handleInstallUpdate}
                  />
                )}

                {activePage === 'sync' && (
                  <SyncPage
                    user={user}
                    tracks={tracks}
                    activeTrackId={activeTrackId}
                    isPlaying={isPlaying}
                    onPlayTrack={playTrack}
                    onTogglePlay={handleTogglePlay}
                    onTracksUpdated={setTracks}
                    onBack={() => navigateTo('home')}
                  />
                )}

                {activePage === 'search' && (
                  <SearchPage
                    searchQuery={searchQuery}
                    searchResults={searchResults}
                    libraryIds={libraryIds}
                    activeTrackId={activeTrackId}
                    isPlaying={isPlaying}
                    onSearchChange={setSearchQuery}
                    onSelectTrack={playTrack}
                    onQueueNext={(track) => setPlayNextQueue((prev) => [...prev, track])}
                    onAddTrack={handleAddTrack}
                    onImportTracks={handleImportTracks}
                    onUnimportTracks={handleUnimportTracks}
                    customLibraries={customLibraries}
                    onImportAsPill={handleImportAsPill}
                    onOpenArtist={handleOpenArtist}
                    onTrackContextMenu={openTrackContextMenu}
                    onBack={() => navigateTo('home')}
                  />
                )}

                {activePage === 'discover' && (
                  <DiscoverPage
                    tracks={tracks}
                    activeTrackId={activeTrackId}
                    isPlaying={isPlaying}
                    onBack={() => navigateTo('home')}
                    onPlayTrack={playTrack}
                    onPlayQueue={handlePlayQueue}
                    onQueueNext={(track) => setPlayNextQueue((prev) => [...prev, track])}
                    onAddTrack={handleAddTrack}
                    onImportTracks={handleImportTracks}
                    onOpenItem={handleOpenBrowseItem}
                    onOpenArtist={handleOpenArtist}
                    onTrackContextMenu={openTrackContextMenu}
                  />
                )}

                {activePage === 'artist' && (
                  <ArtistPage
                    browseId={selectedArtistId}
                    activeTrackId={activeTrackId}
                    isPlaying={isPlaying}
                    isHidden={hiddenArtists.includes(selectedArtistId)}
                    youtubeSessionConnected={youtubeSessionConnected}
                    onBack={() => navigateTo('discover')}
                    onPlayTrack={playTrack}
                    onPlayQueue={handlePlayQueue}
                    onOpenItem={handleOpenBrowseItem}
                    onOpenArtist={handleOpenArtist}
                    onToggleHideArtist={handleToggleHideArtist}
                    onContextMenu={openTrackContextMenu}
                  />
                )}

                {activePage === 'album' && (
                  <AlbumPage
                    browseId={selectedAlbumId}
                    activeTrackId={activeTrackId}
                    isPlaying={isPlaying}
                    libraryIds={libraryIds}
                    onBack={() => navigateTo('discover')}
                    onPlayQueue={handlePlayQueue}
                    onImportTracks={handleImportTracks}
                    onAddTrack={handleAddTrack}
                    onOpenArtist={handleOpenArtist}
                  />
                )}

                {activePage === 'ytm-playlist' && selectedYtmPlaylist && (
                  <PlaylistDetailView
                    playlist={selectedYtmPlaylist}
                    libraryIds={libraryIds}
                    activeTrackId={activeTrackId}
                    isPlaying={isPlaying}
                    onBack={() => navigateTo('home')}
                    onPlayTrack={playTrack}
                    onQueueNext={(track) => setPlayNextQueue((prev) => [...prev, track])}
                    onAddTrack={handleAddTrack}
                    onImportTracks={handleImportTracks}
                    onUnimportTracks={handleUnimportTracks}
                    customLibraries={customLibraries}
                    onImportAsPill={handleImportAsPill}
                    onOpenArtist={handleOpenArtist}
                    onRemoveFromYtmPlaylist={async (playlistId, track) => {
                      await removeFromYtmPlaylist(playlistId, track.videoId, track.setVideoId);
                    }}
                  />
                )}

                {activePage === 'home' && (
                  <HomePage
                    user={user}
                    tracks={tracks}
                    activeTrackId={activeTrackId}
                    isPlaying={isPlaying}
                    customLibraries={customLibraries}
                    pillCounts={pillCounts}
                    uxState={uxState}
                    authError={authError}
                    updateStatus={getRuntimePlatform() !== 'web' ? updateStatus : null}
                    onInstallDesktopUpdate={handleInstallUpdate}
                    onRetryError={() => {
                      setAuthError('');
                      setUxState('ready');
                    }}
                    onPlayTrack={playTrack}
                    onPlayQueue={handlePlayQueue}
                    onAddTrack={handleAddTrack}
                    onOpenItem={handleOpenBrowseItem}
                    onOpenArtist={handleOpenArtist}
                    onStartFreshRotation={() => {
                      setIsSmartRotationActive(true);
                      const topTrack = rotationHeap.peek() || filteredTracks[0];
                      if (topTrack) playTrack(topTrack, true, true);
                    }}
                    onOpenDiscover={() => navigateTo('discover')}
                    onOpenLibrary={() => navigateTo('library')}
                    onOpenSync={() => navigateTo('sync')}
                    onSelectPillAndOpenLibrary={(pill) => {
                      setActivePill(pill);
                      navigateTo('library');
                    }}
                    onTrackContextMenu={openTrackContextMenu}
                  />
                )}

                {activePage === 'wrapped' && (
                  <WrappedPage
                    tracks={tracks}
                    activeTrackId={activeTrackId}
                    isPlaying={isPlaying}
                    onBack={() => navigateTo('settings')}
                    onPlayTrack={playTrack}
                    onTrackContextMenu={openTrackContextMenu}
                    onExportJson={() =>
                      downloadTextFile(
                        `brio-library-${new Date().toISOString().slice(0, 10)}.json`,
                        serializeLibraryJson(tracks),
                        'application/json',
                      )
                    }
                    onExportCsv={() =>
                      downloadTextFile(
                        `brio-library-${new Date().toISOString().slice(0, 10)}.csv`,
                        serializeLibraryCsv(tracks),
                        'text/csv;charset=utf-8',
                      )
                    }
                  />
                )}

                {activePage === 'info' && (
                  <InfoPage
                    appVersion={import.meta.env.VITE_APP_VERSION}
                    onBack={() => navigateTo('settings')}
                  />
                )}

                {activePage === 'library' && (
                  <div className="space-y-6">
                    <div className="flex items-baseline justify-between gap-3 flex-wrap">
                      <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">Your Library</h1>
                      <span className="font-mono-num text-xs text-[var(--text-dim)]">
                        {filteredTracks.length} tracks
                      </span>
                    </div>

                    <PillsBar
                      activePill={activePill}
                      pillCounts={pillCounts}
                      customLibraries={customLibraries}
                      isSmartRotationActive={isSmartRotationActive}
                      onSelectPill={setActivePill}
                      onToggleSmartRotation={() => {
                        setIsSmartRotationActive((prev) => {
                          const next = !prev;
                          if (next && !isPlaying) {
                            const topTrack = rotationHeap.peek() || filteredTracks[0];
                            if (topTrack) playTrack(topTrack, true, true);
                          }
                          return next;
                        });
                      }}
                    />

                    <div className="md:hidden">
                      <UpNextStrip
                        queue={playNextQueue}
                        onRemove={(removeIdx) =>
                          setPlayNextQueue((prev) => prev.filter((_, idx) => idx !== removeIdx))
                        }
                        onClear={handleClearUpNext}
                        onPlayTrack={(track, idx) => {
                          setPlayNextQueue((prev) => prev.filter((_, i) => i !== idx));
                          playTrack(track);
                        }}
                      />
                    </div>

                    {uxState === 'ready' && authError && (
                      <ErrorBanner
                        message={authError}
                        onRetry={() => {
                          setAuthError('');
                          setRequiresYouTubeSession(false);
                        }}
                        actionLabel={
                          ENABLE_YOUTUBE_SESSION_CONTROLS && requiresYouTubeSession && getRuntimePlatform() === 'capacitor'
                            ? 'Connect YouTube Session'
                            : undefined
                        }
                        onAction={
                          ENABLE_YOUTUBE_SESSION_CONTROLS && requiresYouTubeSession && getRuntimePlatform() === 'capacitor'
                            ? handleConnectYouTubeSession
                            : undefined
                        }
                      />
                    )}
                    {uxState === 'loading' && <LibrarySkeleton />}
                    {uxState === 'error' && (
                      <ErrorBanner
                        message={authError || 'Could not reach Firestore or YouTube Music. Check your connection and retry.'}
                        onRetry={() => {
                          setAuthError('');
                          setUxState('ready');
                        }}
                      />
                    )}
                    {uxState === 'empty' && <EmptyLibraryState onSyncClick={() => navigateTo('sync')} />}
                    {uxState === 'ready' && (
                      filteredTracks.length === 0 ? (
                        <EmptyLibraryState onSyncClick={() => navigateTo('sync')} />
                      ) : (
                        <TrackList
                          tracks={filteredTracks}
                            activeTrackId={activeTrackId}
                            isPlaying={isPlaying}
                            queuedIds={queuedIds}
                            sortBy={sortBy}
                            onChangeSort={setSortBy}
                            onSelectTrack={playTrack}
                            onQueueNext={(track) => setPlayNextQueue((prev) => [...prev, track])}
                            onRemoveTrack={handleRemoveTrack}
                            onToggleGym={hasGymCollection ? handleToggleGym : undefined}
                            onOpenArtist={handleOpenArtist}
                            onTrackContextMenu={openTrackContextMenu}
                          />
                      )
                    )}
                  </div>
                )}
                </div>
              </main>
              <UpNextSidebar
                isOpen={isUpNextOpen}
                activeTrack={activeTrack}
                queue={playNextQueue}
                onClose={() => {
                  setIsUpNextOpen(false);
                  localStorage.setItem('brio_upnext_open', '0');
                }}
                onRemove={(removeIdx) =>
                  setPlayNextQueue((prev) => prev.filter((_, idx) => idx !== removeIdx))
                }
                onClear={handleClearUpNext}
                onReorder={(fromIdx, toIdx) => {
                  setPlayNextQueue((prev) => {
                    const next = [...prev];
                    const [moved] = next.splice(fromIdx, 1);
                    if (moved) next.splice(toIdx, 0, moved);
                    return next;
                  });
                }}
                onPlayTrack={(track, idx) => {
                  setPlayNextQueue((prev) => prev.filter((_, i) => i !== idx));
                  playTrack(track);
                }}
                onOpenExplore={() => navigateTo('discover')}
              />
            </div>
          )}
        </div>

        {activePage !== 'player' && activePage !== 'lyrics' && (
          <>
            <MiniPlayer
              track={activeTrack}
              positionSec={positionSec}
              isPlaying={isPlaying}
              isInLibrary={isActiveInLibrary}
              volume={volume}
              onChangeVolume={handleVolumeChange}
              onAddTrack={handleAddTrack}
              onSeek={handleSeek}
              onTogglePlay={handleTogglePlay}
              onPrev={handlePrev}
              onNext={handleNext}
              onExpand={() => navigateTo('player')}
              onOpenArtist={handleOpenArtist}
            />
            <BottomNav activePage={activePage} onNavigate={navigateTo} />
          </>
        )}
        <ToastUndo
          toast={toastUndo}
          onUndo={handleUndoAction}
          onDismiss={dismissToastUndo}
        />
        <CommandPalette
          isOpen={isPaletteOpen}
          onClose={() => setIsPaletteOpen(false)}
          tracks={tracks}
          customLibraries={customLibraries}
          hasActiveTrack={Boolean(activeTrack)}
          isPlaying={isPlaying}
          playerView={playerView}
          onNavigate={navigateTo}
          onOpenSettingsTab={(tabId) => {
            setSettingsInitialTab(tabId);
            navigateTo('settings');
          }}
          onSelectCollection={(collectionId) => {
            setActivePill(collectionId);
            navigateTo('library');
          }}
          onPlayTrack={playTrack}
          onTogglePlay={handleTogglePlay}
          onNext={handleNext}
          onToggleUpNext={() => {
            setIsUpNextOpen((prev) => {
              const next = !prev;
              localStorage.setItem('brio_upnext_open', next ? '1' : '0');
              return next;
            });
          }}
          onTogglePlayerView={() =>
            setPlayerView((prev) => (prev === 'turntable' ? 'classic' : 'turntable'))
          }
        />
        <TrackContextMenu
          menu={contextMenu}
          isInLibrary={Boolean(
            contextMenu?.track &&
              libraryIds.has(contextMenu.track.videoId || contextMenu.track.youtube_id || contextMenu.track.id),
          )}
          customLibraries={customLibraries}
          onClose={() => setContextMenu(null)}
          onPlayTrack={playTrack}
          onQueueNext={(track) => setPlayNextQueue((prev) => [...prev, track])}
          onAddTrack={handleAddTrack}
          onRemoveTrack={handleRemoveTrack}
          onToggleCollection={handleToggleCollection}
        />
      </div>
    </MotionConfig>
  );
}
