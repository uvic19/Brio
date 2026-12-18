import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { MotionConfig } from 'framer-motion';
import { ENABLE_YOUTUBE_SESSION_CONTROLS } from './config/featureFlags';
import {
  DEFAULT_PINNED_MENU_ACTIONS,
  DEFAULT_PLAYBACK_FEATURES,
  isPlaybackFeatureSupported,
} from './config/playbackFeatures';
import { DEFAULT_SKIN_ID, DEFAULT_THEME_ID } from './config/themes';
import { fetchTrackLyrics, findActiveLyricIndex } from './services/lyrics';
import { shouldHoldPendingSeek } from './services/playbackTimeline';
import {
  fetchPlaybackState,
  fetchUserTracks,
  savePlaybackState,
  saveUserLibrarySnapshot,
  signInWithGoogle,
  signOutUser,
  subscribeToAuthChanges,
} from './services/firebase';
import { CapacitorAudioPlayer } from './services/capacitorAudioPlayer';
import { normalizeEqualizerBands } from './services/audioProcessing';
import { getRuntimePlatform, updateDesktopTray } from './services/nativeBridge';
import { NativeAudioPlayer } from './services/nativeAudioPlayer';
import { RingBuffer } from './services/ringBuffer';
import { InvertedSearchIndex } from './services/searchIndex';
import { SmartRotationHeap, isTrackEligible } from './services/smartRotation';
import { YouTubeWebPlayer } from './services/ytWebPlayer';
import { extractPosterTint } from './utils/posterTint';
import { AuthGate } from './components/AuthGate';
import { BrowserOAuthBridge } from './components/BrowserOAuthBridge';
import { ClassicPlayer } from './components/ClassicPlayer';
import { DesktopWindowBar } from './components/DesktopWindowBar';
import { HeaderBar } from './components/HeaderBar';
import { LyricsPage } from './components/LyricsPage';
import { MiniPlayer } from './components/MiniPlayer';
import { PillsBar } from './components/PillsBar';
import { SettingsPage } from './components/SettingsPage';
import { SplashScreen } from './components/SplashScreen';
import { EmptyLibraryState, ErrorBanner, LibrarySkeleton } from './components/StatusViews';
import { SyncPage } from './components/SyncPage';
import { TrackList } from './components/TrackList';
import { TurntablePlayer } from './components/TurntablePlayer';
import { UpNextStrip } from './components/UpNextStrip';

const DAY_MS = 86_400_000;
const PILL_LABELS = { fresh: 'Fresh Rotation', gym: 'Gym', unheard: '60+ Days Unheard' };
const PREFS_KEY = 'brio_prefs_v1';
const SESSION_KEY = 'brio_has_session';
const TRACKS_CACHE_KEY = 'brio_tracks_cache_v1';
const VALID_PAGES = new Set(['library', 'player', 'lyrics', 'settings', 'sync']);
const EQ_PROFILE_KEYS = ['default', 'earbuds', 'car', 'laptop'];
const DEFAULT_EQ_PROFILE_BANDS = {
  default: Array(10).fill(0),
  earbuds: [2, 1, 0, 0, -1, 0, 1, 2, 2, 1],
  car: [1, 1, 0, -1, -1, 0, 1, 1, 0, -1],
  laptop: [2, 1, 0, -1, 0, 1, 1, 0, 0, 0],
};

function createEqProfiles(savedProfiles, activeProfile, legacyBands) {
  const profiles = savedProfiles && typeof savedProfiles === 'object' && !Array.isArray(savedProfiles)
    ? savedProfiles
    : {};
  return Object.fromEntries(EQ_PROFILE_KEYS.map((profile) => [
    profile,
    normalizeEqualizerBands(
      profiles[profile] ?? (profile === activeProfile ? legacyBands : DEFAULT_EQ_PROFILE_BANDS[profile])
    ),
  ]));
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
  return VALID_PAGES.has(raw) ? raw : 'library';
}

function loadPrefs() {
  try {
    const parsed = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
    const eqProfile = EQ_PROFILE_KEYS.includes(parsed.eqProfile) ? parsed.eqProfile : 'default';
    const eqProfiles = createEqProfiles(parsed.eqProfiles, eqProfile, parsed.eqBands);
    const savedBluetoothProfiles = parsed.bluetoothProfiles || {};
    return {
      skinId: parsed.skinId || DEFAULT_SKIN_ID,
      themeId: parsed.themeId || DEFAULT_THEME_ID,
      playerView: parsed.playerView || 'turntable',
      crossfadeEnabled: parsed.crossfadeEnabled ?? true,
      playbackFeatures: { ...DEFAULT_PLAYBACK_FEATURES, ...parsed.playbackFeatures },
      pinnedMenuActions: Array.isArray(parsed.pinnedMenuActions)
        ? parsed.pinnedMenuActions
        : DEFAULT_PINNED_MENU_ACTIONS,
      eqProfile,
      eqProfiles,
      eqBands: eqProfiles[eqProfile],
      bluetoothProfiles: {
        earbuds: EQ_PROFILE_KEYS.includes(savedBluetoothProfiles.earbuds) ? savedBluetoothProfiles.earbuds : 'earbuds',
        car: EQ_PROFILE_KEYS.includes(savedBluetoothProfiles.car) ? savedBluetoothProfiles.car : 'car',
      },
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
      playerView: 'turntable',
      crossfadeEnabled: true,
      playbackFeatures: DEFAULT_PLAYBACK_FEATURES,
      pinnedMenuActions: DEFAULT_PINNED_MENU_ACTIONS,
      eqProfile: 'default',
      eqBands: Array(10).fill(0),
      eqProfiles: createEqProfiles(null, 'default', []),
      bluetoothProfiles: { earbuds: 'earbuds', car: 'car' },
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
  const skinId = DEFAULT_SKIN_ID;
  const [themeId, setThemeId] = useState(initialPrefs.themeId);
  const [playerView, setPlayerView] = useState(initialPrefs.playerView);
  const [playbackFeatures, setPlaybackFeatures] = useState(initialPrefs.playbackFeatures);
  const [pinnedMenuActions, setPinnedMenuActions] = useState(initialPrefs.pinnedMenuActions);
  const [eqProfile, setEqProfile] = useState(initialPrefs.eqProfile);
  const [eqProfiles, setEqProfiles] = useState(initialPrefs.eqProfiles);
  const [eqBands, setEqBands] = useState(initialPrefs.eqBands);
  const [bluetoothProfiles, setBluetoothProfiles] = useState(initialPrefs.bluetoothProfiles);
  const [isEditFeaturesOpen, setIsEditFeaturesOpen] = useState(false);
  const [isVideoMode, setIsVideoMode] = useState(false);
  const [activePill, setActivePill] = useState('fresh');
  const [sortBy, setSortBy] = useState(initialPrefs.sortBy);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTrackId, setActiveTrackId] = useState(initialPrefs.activeTrackId);
  const [externalTrack, setExternalTrack] = useState(null);
  const [positionSec, setPositionSec] = useState(initialPrefs.positionSec);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isSmartRotationActive, setIsSmartRotationActive] = useState(initialPrefs.isSmartRotationActive);
  const [crossfadeEnabled, setCrossfadeEnabled] = useState(initialPrefs.crossfadeEnabled);
  const [volume, setVolume] = useState(initialPrefs.volume);
  const [playNextQueue, setPlayNextQueue] = useState([]);
  const [posterTint, setPosterTint] = useState(null);
  const [showSplash, setShowSplash] = useState(true);
  const [showExitHint, setShowExitHint] = useState(false);
  const [requiresYouTubeSession, setRequiresYouTubeSession] = useState(false);
  const [youtubeSessionConnected, setYouTubeSessionConnected] = useState(false);
  const [showYouTubeSessionPrompt, setShowYouTubeSessionPrompt] = useState(false);
  const [lyricsStatus, setLyricsStatus] = useState('empty');
  const [lyricsKind, setLyricsKind] = useState('empty');
  const [lyricsLines, setLyricsLines] = useState([]);
  const [lyricsRetryCount, setLyricsRetryCount] = useState(0);
  const [updateStatus, setUpdateStatus] = useState({ status: 'idle' });

  const historyRef = useRef(new RingBuffer(50));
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
  const pitchScrubWasActiveRef = useRef(false);
  const consecutiveErrorCountRef = useRef(0);
  const lyricsCacheRef = useRef(new Map());
  const pendingSeekRef = useRef(null);
  const isVideoModeRef = useRef(isVideoMode);
  const videoPlayerRef = useRef(null);
  const playbackFeaturesRef = useRef(playbackFeatures);
  const bluetoothProfilesRef = useRef(bluetoothProfiles);
  const eqProfilesRef = useRef(eqProfiles);
  isVideoModeRef.current = isVideoMode;
  playbackFeaturesRef.current = playbackFeatures;
  bluetoothProfilesRef.current = bluetoothProfiles;
  eqProfilesRef.current = eqProfiles;

  const navigateTo = useCallback((page) => {
    const nextPage = VALID_PAGES.has(page) ? page : 'library';
    setActivePage(nextPage);
    if (window.location.hash !== `#${nextPage}`) {
      window.location.hash = `#${nextPage}`;
    }
  }, []);

  useEffect(() => {
    const onHashChange = () => setActivePage(getPageFromHash());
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
    document.documentElement.setAttribute('data-theme', themeId);
    document.documentElement.setAttribute('data-skin', skinId);
    try {
      localStorage.setItem(
        PREFS_KEY,
        JSON.stringify({
          skinId,
          themeId,
          playerView,
          crossfadeEnabled,
          playbackFeatures,
          pinnedMenuActions,
          eqProfile,
          eqProfiles,
          eqBands,
          bluetoothProfiles,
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
    skinId,
    playerView,
    crossfadeEnabled,
    playbackFeatures,
    pinnedMenuActions,
    eqProfile,
    eqProfiles,
    eqBands,
    bluetoothProfiles,
    isSmartRotationActive,
    volume,
    sortBy,
    activeTrackId,
    positionSec,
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
  const activeLyricIndex = useMemo(
    () => lyricsKind === 'synced' ? findActiveLyricIndex(lyricsLines, positionSec * 1000) : -1,
    [lyricsKind, lyricsLines, positionSec]
  );
  const applyOutputDeviceProfile = useCallback((event) => {
    if (!playbackFeaturesRef.current.bluetoothAutoSwitch) return;
    const device = event?.profile;
    if (!['default', 'earbuds', 'car'].includes(device)) return;
    const profile = bluetoothProfilesRef.current[device] || device;
    const bands = eqProfilesRef.current[profile] || Array(10).fill(0);
    setEqProfile(profile);
    setEqBands(bands);
    setPlaybackFeatures((features) => ({ ...features, equalizerEnabled: true }));
  }, []);

  const handleChangeEqProfile = (profile) => {
    if (!EQ_PROFILE_KEYS.includes(profile)) return;
    setEqProfile(profile);
    setEqBands(eqProfiles[profile] || Array(10).fill(0));
  };

  const handleChangeEqBand = (index, value) => {
    if (!Number.isInteger(index) || index < 0 || index >= 10) return;
    const nextBands = normalizeEqualizerBands(eqBands.map((band, bandIndex) => (
      bandIndex === index ? value : band
    )));
    setEqBands(nextBands);
    setEqProfiles((current) => ({ ...current, [eqProfile]: nextBands }));
  };

  useEffect(() => {
    if (activePage !== 'lyrics' || !activeTrack) {
      setLyricsStatus('empty');
      setLyricsKind('empty');
      setLyricsLines([]);
      return undefined;
    }

    const cacheKey = `${activeTrack.artist}\u0000${activeTrack.title}\u0000${activeTrack.durationSec || 0}`;
    const cached = lyricsCacheRef.current.get(cacheKey);
    if (cached) {
      setLyricsKind(cached.kind);
      setLyricsLines(cached.lines);
      setLyricsStatus(cached.kind === 'empty' ? 'empty' : 'ready');
      return undefined;
    }

    const controller = new AbortController();
    setLyricsStatus('loading');
    fetchTrackLyrics(activeTrack, { signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted) return;
        lyricsCacheRef.current.set(cacheKey, result);
        setLyricsKind(result.kind);
        setLyricsLines(result.lines);
        setLyricsStatus(result.kind === 'empty' ? 'empty' : 'ready');
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        console.error('Lyrics lookup failed:', error);
        setLyricsStatus('error');
      });

    return () => controller.abort();
  }, [activePage, activeTrack, lyricsRetryCount]);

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
      crossfadeEnabled,
      playbackFeatures,
      eqBands,
      onOutputDeviceChanged: applyOutputDeviceProfile,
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
    if (ENABLE_YOUTUBE_SESSION_CONTROLS) {
      player.getYouTubeSessionStatus?.().then((status) => setYouTubeSessionConnected(Boolean(status?.connected)));
    }
    return () => player.destroy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    ytPlayerRef.current?.setCrossfade?.(crossfadeEnabled);
  }, [crossfadeEnabled]);

  useEffect(() => {
    ytPlayerRef.current?.setPlaybackSettings?.(playbackFeatures, eqBands);
  }, [playbackFeatures, eqBands]);

  useEffect(() => {
    if (getRuntimePlatform() !== 'capacitor' || !playbackFeatures.bluetoothAutoSwitch) return undefined;
    let isCancelled = false;
    ytPlayerRef.current?.getOutputDeviceProfile?.()
      .then((event) => {
        if (!isCancelled) applyOutputDeviceProfile(event);
      })
      .catch((error) => console.error('Unable to read the current audio output profile:', error));
    return () => {
      isCancelled = true;
    };
  }, [playbackFeatures.bluetoothAutoSwitch, applyOutputDeviceProfile]);

  useEffect(() => {
    if (!ENABLE_YOUTUBE_SESSION_CONTROLS || !user || getRuntimePlatform() !== 'capacitor') return undefined;
    let isCancelled = false;
    ytPlayerRef.current?.getYouTubeSessionStatus?.().then((status) => {
      if (isCancelled) return;
      const isConnected = Boolean(status?.connected);
      setYouTubeSessionConnected(isConnected);
      setShowYouTubeSessionPrompt(!isConnected);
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
            const pendingSeek = pendingSeekRef.current;
            if (shouldHoldPendingSeek(pendingSeek, ytTime, now)) {
              setPositionSec(pendingSeek.targetSec);
            } else {
              pendingSeekRef.current = null;
              setPositionSec(ytTime);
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

  const filteredTracks = useMemo(() => {
    const now = Date.now();
    const eligible = tracks.filter((track) => isTrackEligible(track, activePill, now));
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
    return {
      fresh: tracks.filter((t) => isTrackEligible(t, 'fresh', now)).length,
      gym: tracks.filter((t) => isTrackEligible(t, 'gym', now)).length,
      unheard: tracks.filter((t) => isTrackEligible(t, 'unheard', now)).length,
    };
  }, [tracks]);

  const queuedIds = useMemo(() => new Set(playNextQueue.map((t) => t.videoId)), [playNextQueue]);
  const libraryIds = useMemo(() => new Set(tracks.map((t) => t.videoId)), [tracks]);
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
        const sorted = [...pool].sort((a, b) => (a.lastPlayedAt || 0) - (b.lastPlayedAt || 0));
        upcoming.push(...sorted.slice(0, 5 - upcoming.length));
      } else {
        for (let i = pool.length - 1; i > 0; i -= 1) {
          const j = Math.floor(Math.random() * (i + 1));
          [pool[i], pool[j]] = [pool[j], pool[i]];
        }
        upcoming.push(...pool.slice(0, 5 - upcoming.length));
      }
    }
    ytPlayerRef.current.setUpcomingQueue(upcoming);
  }, [activeTrackId, playNextQueue, filteredTracks, isSmartRotationActive]);

  useEffect(() => {
    if (
      getRuntimePlatform() !== 'electron' ||
      !playbackFeatures.gaplessEnabled ||
      isVideoMode ||
      !activeTrackId
    ) {
      return;
    }

    const queuedTrack = playNextQueue.find((track) => track?.videoId);
    let nextTrack = queuedTrack;
    if (!nextTrack && isSmartRotationActive) {
      nextTrack = rotationHeap.peek();
      if (nextTrack?.videoId === activeTrackId) {
        nextTrack = filteredTracks.find((track) => track.videoId !== activeTrackId);
      }
    } else if (!nextTrack) {
      const candidates = filteredTracks.filter((track) => track.videoId !== activeTrackId);
      nextTrack = candidates[Math.floor(Math.random() * candidates.length)];
    }
    if (nextTrack?.videoId) {
      ytPlayerRef.current?.preloadTrack?.(nextTrack.videoId);
    }
  }, [
    activeTrackId,
    filteredTracks,
    isSmartRotationActive,
    isVideoMode,
    playNextQueue,
    playbackFeatures.gaplessEnabled,
    rotationHeap,
  ]);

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

  const handleToggleFeature = (featureId) => {
    if (!isPlaybackFeatureSupported(featureId, getRuntimePlatform())) return;
    setPlaybackFeatures((prev) => ({ ...prev, [featureId]: !prev[featureId] }));
  };

  const handleTogglePinnedFeature = (featureId) => {
    setPinnedMenuActions((prev) =>
      prev.includes(featureId) ? prev.filter((id) => id !== featureId) : [...prev, featureId]
    );
  };

  const handleOpenEditFeatures = () => {
    setIsEditFeaturesOpen(true);
    navigateTo('settings');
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

  const handleAddTrack = (track) => {
    if (!track?.videoId || libraryIds.has(track.videoId)) return;
    setTracks((prev) => {
      const next = [track, ...prev];
      persistLibrarySnapshot(next);
      return next;
    });
  };

  const playTrack = (track, recordHistory = true, updateRotationStats = isSmartRotationActive) => {
    if (!track) return;
    pendingSeekRef.current = null;
    if (recordHistory && activeTrack && activeTrack.videoId !== track.videoId) {
      historyRef.current.push(activeTrack);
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
    setIsPlaying(true);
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
    pitchScrubWasActiveRef.current = Boolean(
      isPlaying &&
      playbackFeaturesRef.current.pitchScrub &&
      ytPlayerRef.current?.setScrubRate?.(1)
    );
    if (isPlaying && !pitchScrubWasActiveRef.current && activeTrack && !activeTrack.videoId.startsWith('ytm-')) {
      ytPlayerRef.current?.pause();
    }
  };

  const handleScrubMove = (deltaSec, elapsedMs) => {
    if (!pitchScrubWasActiveRef.current || !Number.isFinite(deltaSec) || !Number.isFinite(elapsedMs)) return;
    const speed = Math.max(0.5, Math.min(2, 1 + (deltaSec / (elapsedMs / 1000)) * 0.15));
    ytPlayerRef.current?.setScrubRate?.(speed);
  };

  const handleScrubEnd = (finalSec) => {
    isScrubbingRef.current = false;
    const durationSec = activeTrack?.durationSec || finalSec;
    const targetSec = Math.max(0, Math.min(durationSec, finalSec));
    pendingSeekRef.current = { targetSec, startedAt: performance.now() };
    setPositionSec(targetSec);
    if (activeTrack && !activeTrack.videoId.startsWith('ytm-')) {
      if (pitchScrubWasActiveRef.current) ytPlayerRef.current?.setScrubRate?.(1);
      ytPlayerRef.current?.seekTo(targetSec);
      if (wasPlayingBeforeScrubRef.current && !pitchScrubWasActiveRef.current) {
        ytPlayerRef.current?.play();
      }
    }
    pitchScrubWasActiveRef.current = false;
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
    if (getRuntimePlatform() !== 'capacitor' || !ytPlayerRef.current?.advanceNativeQueue) {
      handleNextFallback();
      return;
    }

    ytPlayerRef.current.advanceNativeQueue()
      .then((result) => {
        if (result?.advanced) {
          if (playNextQueue.length > 0) setPlayNextQueue((prev) => prev.slice(1));
          return;
        }
        handleNextFallback();
      })
      .catch((err) => console.error('Native next queue failed:', err));
  };

  const handlePrev = () => {
    const previousTrack = historyRef.current.popPrevious();
    if (previousTrack) {
      playTrack(previousTrack, false);
      return;
    }
    if (filteredTracks.length === 0) return;
    const idx = filteredTracks.findIndex((t) => t.videoId === activeTrackId);
    playTrack(filteredTracks[(idx - 1 + filteredTracks.length) % filteredTracks.length], false);
  };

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

  const handleToggleGym = (videoId) => {
    setTracks((prev) => {
      const next = prev.map((t) =>
        t.videoId !== videoId ? t : { ...t, isGym: !t.isGym }
      );
      persistLibrarySnapshot(next);
      return next;
    });
  };

  const handleRemoveTrack = (track) => {
    if (!track?.videoId) return;
    setTracks((prev) => {
      const next = prev.filter((t) => t.videoId !== track.videoId);
      persistLibrarySnapshot(next);
      return next;
    });
    setPlayNextQueue((prev) => prev.filter((t) => t.videoId !== track.videoId));
    if (activeTrackId === track.videoId) {
      handleNext();
    }
  };

  const handleResetRotation = () => {
    const resetTracks = tracks.map((t) => ({
      ...t,
      playCount: 0,
      lastPlayedAt: null,
      spotlightUntil: null,
      snoozedUntil: null,
    }));
    historyRef.current.clear();
    setTracks(resetTracks);
    persistLibrarySnapshot(resetTracks);
  };

  const handleConnectYouTubeSession = async () => {
    try {
      await ytPlayerRef.current?.connectYouTubeSession?.();
      setYouTubeSessionConnected(true);
      setRequiresYouTubeSession(false);
      setShowYouTubeSessionPrompt(false);
      setAuthError('');
    } catch (err) {
      setAuthError(err?.message || 'Could not connect your YouTube session.');
    }
  };

  const handleClearYouTubeSession = async () => {
    await ytPlayerRef.current?.clearYouTubeSession?.();
    setYouTubeSessionConnected(false);
    setShowYouTubeSessionPrompt(true);
  };

  const PlayerComponent = playerView === 'turntable' ? TurntablePlayer : ClassicPlayer;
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
      if (activePageRef.current !== 'library') {
        navigateTo('library');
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
          <div className="shrink-0">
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
                onOpenSettings={() => navigateTo('settings')}
                onOpenSync={() => navigateTo('sync')}
              />
            )}
          </div>

          {activePage === 'lyrics' ? (
            <LyricsPage
              track={activeTrack}
              status={lyricsStatus}
              lyrics={lyricsLines}
              activeLineIndex={activeLyricIndex}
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
                crossfadeEnabled={crossfadeEnabled}
                featureSettings={playbackFeatures}
                pinnedMenuActions={pinnedMenuActions}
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
                onToggleGym={handleToggleGym}
                onToggleCrossfade={() => setCrossfadeEnabled((c) => !c)}
                onToggleFeature={handleToggleFeature}
                onOpenLyrics={() => navigateTo('lyrics')}
                onOpenEditFeatures={handleOpenEditFeatures}
                onToggleVideoMode={handleToggleVideoMode}
                videoPlayerRef={videoPlayerRef}
                onPositionChange={handleVideoPositionChange}
                onPlayingChange={setIsPlaying}
                onVideoEnded={() => {
                  setIsPlaying(false);
                  handleNextRef.current?.();
                }}
              />
            </div>
          ) : (
            <main className="flex-1 min-h-0 overflow-y-auto w-full px-4 sm:px-6 lg:px-8 py-6">
                {activePage === 'settings' && (
                  <SettingsPage
                    appVersion={import.meta.env.VITE_APP_VERSION}
                    youtubeSessionConnected={youtubeSessionConnected}
                    onConnectYouTubeSession={handleConnectYouTubeSession}
                    onClearYouTubeSession={handleClearYouTubeSession}
                    themeId={themeId}
                    playerView={playerView}
                    crossfadeEnabled={crossfadeEnabled}
                    playbackFeatures={playbackFeatures}
                    pinnedMenuActions={pinnedMenuActions}
                    eqProfile={eqProfile}
                    eqBands={eqBands}
                    bluetoothProfiles={bluetoothProfiles}
                    isEditFeaturesOpen={isEditFeaturesOpen}
                    updateStatus={updateStatus}
                    onBack={() => navigateTo('library')}
                    onChangeTheme={setThemeId}
                    onChangePlayerView={setPlayerView}
                    onToggleCrossfade={() => setCrossfadeEnabled((c) => !c)}
                    onToggleFeature={handleToggleFeature}
                    onTogglePinnedFeature={handleTogglePinnedFeature}
                    onChangeEqProfile={handleChangeEqProfile}
                    onChangeEqBand={handleChangeEqBand}
                    onChangeBluetoothProfile={(device, profile) => {
                      if (!['earbuds', 'car'].includes(device) || !EQ_PROFILE_KEYS.includes(profile)) return;
                      setBluetoothProfiles((current) => ({ ...current, [device]: profile }));
                    }}
                    onOpenEditFeatures={() => setIsEditFeaturesOpen(true)}
                    onCloseEditFeatures={() => setIsEditFeaturesOpen(false)}
                    onResetRotation={handleResetRotation}
                    onOpenSync={() => navigateTo('sync')}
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
                    onBack={() => navigateTo('library')}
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

                    <UpNextStrip
                      queue={playNextQueue}
                      onRemove={(removeIdx) =>
                        setPlayNextQueue((prev) => prev.filter((_, idx) => idx !== removeIdx))
                      }
                      onClear={() => setPlayNextQueue([])}
                      onPlayTrack={(track, idx) => {
                        setPlayNextQueue((prev) => prev.filter((_, i) => i !== idx));
                        playTrack(track);
                      }}
                    />

                    {uxState === 'ready' && authError && (
                      <>
                        <ErrorBanner message={authError} onRetry={() => { setAuthError(''); setRequiresYouTubeSession(false); }} />
                        {ENABLE_YOUTUBE_SESSION_CONTROLS && requiresYouTubeSession && getRuntimePlatform() === 'capacitor' && (
                          <button
                            type="button"
                            onClick={handleConnectYouTubeSession}
                            className="skin-pill px-4 py-2 text-xs font-semibold bg-[var(--accent)] text-[#070709] cursor-pointer"
                          >
                            Connect YouTube Session
                          </button>
                        )}
                      </>
                    )}
                    {ENABLE_YOUTUBE_SESSION_CONTROLS && showYouTubeSessionPrompt && getRuntimePlatform() === 'capacitor' && !youtubeSessionConnected && (
                      <div className="skin-tile p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-medium">Connect YouTube for Android playback</p>
                          <p className="text-xs text-[var(--text-dim)]">
                            Brio will reuse your Google/YouTube Music session on this phone. Your cookies stay on-device.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={handleConnectYouTubeSession}
                          className="skin-pill shrink-0 px-4 py-2 text-xs font-semibold bg-[var(--accent)] text-[#070709] cursor-pointer"
                        >
                          Connect YouTube Session
                        </button>
                      </div>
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
                            queuedIds={queuedIds}
                            sortBy={sortBy}
                            onChangeSort={setSortBy}
                            onSelectTrack={playTrack}
                            onQueueNext={(track) => setPlayNextQueue((prev) => [...prev, track])}
                            onRemoveTrack={handleRemoveTrack}
                            onToggleGym={handleToggleGym}
                          />
                      )
                    )}
                  </div>
                )}
              </main>
          )}
        </div>

        {activePage !== 'player' && activePage !== 'lyrics' && (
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
          />
        )}
      </div>
    </MotionConfig>
  );
}
