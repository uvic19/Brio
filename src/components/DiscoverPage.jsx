import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Check,
  Compass,
  Filter,
  ListMusic,
  ListPlus,
  Play,
  Plus,
  Search,
  Shuffle,
  Sparkles,
  UserRound,
} from 'lucide-react';
import { searchRemotePlaylists, searchRemoteTracks } from '../services/nativeBridge';
import { createLongPressHandlers } from '../utils/longPress';
import { PlayingBars } from './PlayingBars';
import { PlaylistDetailView } from './PlaylistDetailView';
import { ErrorBanner } from './StatusViews';
import { TrackArtwork } from './TrackArtwork';

const MOOD_CHIPS = [
  { id: 'for_you', label: 'For You', query: '' },
  { id: 'all', label: 'All', query: 'trending hindi english pop hits 2026' },
  { id: 'upbeat', label: 'Upbeat', query: 'upbeat bollywood english party hits' },
  { id: 'chill', label: 'Chill', query: 'chill hindi lofi acoustic songs' },
  { id: 'workout', label: 'Workout', query: 'workout gym punjabi hindi bass hits' },
];

const YEAR_BUCKETS = [
  { id: '2026', label: '2026', query: 'top trending songs 2026' },
  { id: '2025', label: '2025', query: 'top trending songs 2025' },
  { id: '2024', label: '2024', query: 'best hit songs 2024' },
  { id: '2020s', label: '2020s', query: '2020s popular music hits' },
  { id: '2010s', label: '2010s', query: '2010s throwback hit songs' },
  { id: '2000s', label: '2000s', query: '2000s classic bollywood pop hits' },
  { id: '90s', label: '90s', query: '90s evergreen hit songs' },
];

const FALLBACK_ARTISTS = ['Arijit Singh', 'A.R. Rahman', 'The Weeknd', 'Pritam', 'Shreya Ghoshal', 'Diljit Dosanjh', 'Anirudh Ravichander', 'Dua Lipa'];
const DISCOVER_CACHE_KEY = 'brio_discover_cache_v4';

function normalizeArtistKey(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[&.\-_,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function loadDiscoverCache() {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(DISCOVER_CACHE_KEY) || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveDiscoverCache(queryKey, items) {
  try {
    const nextCache = { ...loadDiscoverCache(), [queryKey]: items };
    sessionStorage.setItem(DISCOVER_CACHE_KEY, JSON.stringify(nextCache));
  } catch {
    // Ignore sessionStorage quota issues
  }
}

export function DiscoverPage({
  tracks = [],
  activeTrackId = null,
  isPlaying = false,
  onBack,
  onPlayTrack,
  onQueueNext,
  onAddTrack,
  onImportTracks,
  onTrackContextMenu,
  isLoading = false,
  error = null,
  onRetry,
}) {
  const [isForYou, setIsForYou] = useState(true);
  const [notInLibraryOnly, setNotInLibraryOnly] = useState(false);
  const [activeMood, setActiveMood] = useState('for_you');
  const [activeYear, setActiveYear] = useState('2026');
  const [query, setQuery] = useState('');
  const [remoteTracks, setRemoteTracks] = useState([]);
  const [playlists, setPlaylists] = useState([]);
  const [selectedPlaylist, setSelectedPlaylist] = useState(null);
  const [yearTracks, setYearTracks] = useState([]);
  const [artistTracks, setArtistTracks] = useState([]);
  const [isFetchingRemote, setIsFetchingRemote] = useState(false);
  const [isFetchingPlaylists, setIsFetchingPlaylists] = useState(false);
  const [isFetchingYear, setIsFetchingYear] = useState(false);
  const [isFetchingArtist, setIsFetchingArtist] = useState(false);
  const [remoteError, setRemoteError] = useState('');
  const [addedIds, setAddedIds] = useState(() => new Set());

  const libraryIds = useMemo(
    () => new Set(tracks.map((track) => track.videoId || track.youtube_id || track.id)),
    [tracks],
  );

  const artistChips = useMemo(() => {
    const counts = new Map();
    const displayNames = new Map();
    for (const track of tracks) {
      const primary = (track.artist || '').split(',')[0].trim();
      const key = normalizeArtistKey(primary);
      if (!key || key === 'unknown artist' || key === 'various artists') continue;
      if (!displayNames.has(key)) displayNames.set(key, primary);
      counts.set(key, (counts.get(key) || 0) + (track.play_count || 1));
    }
    const topKeys = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([key]) => key)
      .slice(0, 5);
    const topArtists = topKeys.map((key) => displayNames.get(key));
    const topKeySet = new Set(topKeys);
    const freshArtists = FALLBACK_ARTISTS.filter((name) => !topKeySet.has(normalizeArtistKey(name))).slice(0, 3);
    return [...topArtists, ...freshArtists];
  }, [tracks]);

  const [activeArtist, setActiveArtist] = useState(() => artistChips[0] || FALLBACK_ARTISTS[0]);

  useEffect(() => {
    if (artistChips.length > 0 && !artistChips.includes(activeArtist)) {
      setActiveArtist(artistChips[0]);
    }
  }, [artistChips, activeArtist]);

  const seedArtistQuery = useMemo(() => {
    const counts = new Map();
    const display = new Map();
    for (const track of tracks) {
      const primary = (track.artist || '').split(',')[0].trim();
      const key = normalizeArtistKey(primary);
      if (!key || key === 'unknown artist' || key === 'various artists') continue;
      if (!display.has(key)) display.set(key, primary);
      counts.set(key, (counts.get(key) || 0) + (track.play_count || track.playCount || 1));
    }
    const topNames = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2)
      .map(([key]) => display.get(key));
    if (topNames.length > 0) {
      return `${topNames.join(' ')} popular hit songs`;
    }
    return 'trending hindi english hit songs 2026';
  }, [tracks]);

  useEffect(() => {
    const trimmed = query.trim();
    const moodItem = MOOD_CHIPS.find((m) => m.id === activeMood);
    const effectiveQuery =
      trimmed.length >= 2
        ? trimmed
        : activeMood === 'for_you'
        ? seedArtistQuery
        : moodItem?.query || seedArtistQuery;

    if (!effectiveQuery) return undefined;

    const cache = loadDiscoverCache();
    if (Array.isArray(cache[effectiveQuery]) && cache[effectiveQuery].length > 0) {
      setRemoteTracks(cache[effectiveQuery]);
      setIsFetchingRemote(false);
      setRemoteError('');
      return undefined;
    }

    let isCancelled = false;
    setIsFetchingRemote(true);
    setRemoteError('');

    const timer = setTimeout(async () => {
      try {
        const items = await searchRemoteTracks(effectiveQuery, 24);
        if (!isCancelled) {
          const named = items.filter((t) => {
            const key = normalizeArtistKey(t.artist);
            return key && key !== 'unknown artist';
          });
          const cleaned = named.length >= 6 ? named : items;
          setRemoteTracks(cleaned);
          setIsFetchingRemote(false);
          saveDiscoverCache(effectiveQuery, cleaned);
        }
      } catch (err) {
        if (!isCancelled) {
          setIsFetchingRemote(false);
          setRemoteError(err?.message || 'Could not load Explore picks.');
        }
      }
    }, trimmed ? 260 : 50);

    return () => {
      isCancelled = true;
      clearTimeout(timer);
    };
  }, [query, activeMood, seedArtistQuery]);

  useEffect(() => {
    const trimmed = query.trim();
    const moodItem = MOOD_CHIPS.find((m) => m.id === activeMood);
    const playlistQuery = trimmed.length >= 2 ? trimmed : moodItem?.query || 'hindi english hits playlist';
    const cacheKey = `pl:${playlistQuery}`;
    const cache = loadDiscoverCache();
    if (Array.isArray(cache[cacheKey]) && cache[cacheKey].length > 0) {
      setPlaylists(cache[cacheKey]);
      setIsFetchingPlaylists(false);
      return undefined;
    }

    let isCancelled = false;
    setIsFetchingPlaylists(true);
    const timer = setTimeout(async () => {
      try {
        const items = await searchRemotePlaylists(playlistQuery, 12);
        if (!isCancelled) {
          setPlaylists(items);
          setIsFetchingPlaylists(false);
          saveDiscoverCache(cacheKey, items);
        }
      } catch {
        if (!isCancelled) setIsFetchingPlaylists(false);
      }
    }, trimmed ? 260 : 80);

    return () => {
      isCancelled = true;
      clearTimeout(timer);
    };
  }, [query, activeMood]);

  useEffect(() => {
    const yearObj = YEAR_BUCKETS.find((y) => y.id === activeYear) || YEAR_BUCKETS[0];
    const cache = loadDiscoverCache();
    if (Array.isArray(cache[yearObj.query]) && cache[yearObj.query].length > 0) {
      setYearTracks(cache[yearObj.query]);
      setIsFetchingYear(false);
      return undefined;
    }

    let isCancelled = false;
    setIsFetchingYear(true);
    searchRemoteTracks(yearObj.query, 12)
      .then((items) => {
        if (!isCancelled) {
          setYearTracks(items);
          setIsFetchingYear(false);
          saveDiscoverCache(yearObj.query, items);
        }
      })
      .catch(() => {
        if (!isCancelled) setIsFetchingYear(false);
      });

    return () => {
      isCancelled = true;
    };
  }, [activeYear]);

  useEffect(() => {
    if (!activeArtist) return undefined;
    const artistQuery = `${activeArtist} popular songs`;
    const cache = loadDiscoverCache();
    if (Array.isArray(cache[artistQuery]) && cache[artistQuery].length > 0) {
      setArtistTracks(cache[artistQuery]);
      setIsFetchingArtist(false);
      return undefined;
    }

    let isCancelled = false;
    setIsFetchingArtist(true);
    searchRemoteTracks(artistQuery, 18)
      .then((items) => {
        if (!isCancelled) {
          const cleaned = items.filter((track) => {
            const artistKey = normalizeArtistKey(track.artist);
            return artistKey && artistKey !== 'unknown artist';
          });
          setArtistTracks(cleaned);
          setIsFetchingArtist(false);
          saveDiscoverCache(artistQuery, cleaned);
        }
      })
      .catch(() => {
        if (!isCancelled) setIsFetchingArtist(false);
      });

    return () => {
      isCancelled = true;
    };
  }, [activeArtist]);

  const filterTracks = useCallback((list) => {
    if (!notInLibraryOnly) return list;
    return list.filter((track) => {
      const key = track.videoId || track.youtube_id || track.id;
      return !libraryIds.has(key) && !addedIds.has(key);
    });
  }, [notInLibraryOnly, libraryIds, addedIds]);

  const visibleTracks = useMemo(() => {
    const base =
      remoteTracks.length > 0
        ? isForYou
          ? remoteTracks
          : [...remoteTracks].reverse()
        : [...tracks].sort((a, b) => (b.play_count || 0) - (a.play_count || 0));

    const normalized = query.trim().toLowerCase();
    const queried =
      normalized && remoteTracks.length === 0
        ? base.filter(
            (track) =>
              (track.title || '').toLowerCase().includes(normalized) ||
              (track.artist || '').toLowerCase().includes(normalized),
          )
        : base;

    return filterTracks(queried).slice(0, 24);
  }, [remoteTracks, tracks, isForYou, query, filterTracks]);

  const visibleYearTracks = useMemo(
    () => filterTracks(yearTracks).slice(0, 12),
    [yearTracks, filterTracks],
  );
  const visibleArtistTracks = useMemo(
    () => filterTracks(artistTracks).slice(0, 12),
    [artistTracks, filterTracks],
  );

  const quickPicks = useMemo(() => visibleTracks.slice(0, 8), [visibleTracks]);
  const madeForYou = useMemo(() => visibleTracks.slice(0, 12), [visibleTracks]);

  const handleShuffleForYou = () => {
    if (visibleTracks.length === 0) return;
    const randomTrack = visibleTracks[Math.floor(Math.random() * visibleTracks.length)];
    onPlayTrack?.(randomTrack);
  };

  const handleAdd = (track) => {
    const key = track.videoId || track.youtube_id || track.id;
    setAddedIds((prev) => new Set(prev).add(key));
    onAddTrack?.(track);
  };

  if (selectedPlaylist) {
    return (
      <PlaylistDetailView
        playlist={selectedPlaylist}
        libraryIds={libraryIds}
        activeTrackId={activeTrackId}
        isPlaying={isPlaying}
        onBack={() => setSelectedPlaylist(null)}
        onPlayTrack={onPlayTrack}
        onQueueNext={onQueueNext}
        onAddTrack={handleAdd}
        onImportTracks={onImportTracks}
        onTrackContextMenu={onTrackContextMenu}
      />
    );
  }

  const renderCardGrid = (items, loading) => {
    if (loading && items.length === 0) {
      return (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-3.5">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="skin-tile p-3 space-y-2.5 animate-pulse">
              <div className="aspect-square w-full rounded-xl bg-white/8" />
              <div className="h-3.5 w-3/4 rounded bg-white/10" />
              <div className="h-3 w-1/2 rounded bg-white/6" />
            </div>
          ))}
        </div>
      );
    }

    if (items.length === 0) {
      return (
        <div className="skin-tile p-5 text-xs text-[var(--text-dim)]">
          No matching tracks in this shelf{notInLibraryOnly ? ' outside your library' : ''}.
        </div>
      );
    }

    return (
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-3.5">
        {items.map((track) => {
          const key = track.videoId || track.youtube_id || track.id;
          const isInLibrary = libraryIds.has(key) || addedIds.has(key);
          const isCurrent = Boolean(activeTrackId && key === activeTrackId);
          return (
            <div
              key={key}
              {...createLongPressHandlers(track, onTrackContextMenu)}
              className={`skin-tile p-3 group transition-colors space-y-2.5 ${
                isCurrent
                  ? 'bg-[var(--accent-soft)] border border-[var(--accent-border)]'
                  : 'hover:bg-white/[0.06]'
              }`}
            >
              <button
                type="button"
                onClick={() => onPlayTrack?.(track)}
                className="block w-full text-left cursor-pointer space-y-2.5"
              >
                <div className="relative aspect-square w-full rounded-xl overflow-hidden bg-white/6">
                  <TrackArtwork
                    videoId={track.videoId}
                    src={track.artworkUrl || track.cover_url}
                    alt={track.title}
                    width={240}
                    height={240}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                  <span className="w-9 h-9 rounded-full bg-[var(--accent)] text-[#070709] grid place-items-center shadow-lg absolute bottom-2 right-2 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  </span>
                </div>
                <div className="min-w-0">
                  <div className="flex items-center justify-between gap-1.5">
                    <p className={`text-sm font-semibold truncate ${isCurrent ? 'text-[var(--accent)]' : 'text-[var(--text)]'}`}>
                      {track.title}
                    </p>
                    {isCurrent && <PlayingBars isPlaying={isPlaying} />}
                  </div>
                  <p className="text-xs text-[var(--text-dim)] truncate">{track.artist}</p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => handleAdd(track)}
                disabled={isInLibrary}
                className={`w-full skin-pill inline-flex items-center justify-center gap-1 py-1.5 text-[11px] font-medium border cursor-pointer ${
                  isInLibrary
                    ? 'border-white/10 bg-white/[0.03] text-[var(--text-dim)] cursor-default'
                    : 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)] hover:opacity-90'
                }`}
              >
                {isInLibrary ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                {isInLibrary ? 'In Library' : 'Add to Library'}
              </button>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <section className="w-full space-y-8 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to home"
            className="w-9 h-9 rounded-full bg-white/6 border border-white/14 grid place-items-center text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">Explore</h1>
            <p className="text-xs sm:text-sm text-[var(--text-dim)]">
              Trending by year, artist spotlights &amp; personalized YouTube Music picks
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setNotInLibraryOnly((prev) => !prev)}
            className={`skin-pill inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border cursor-pointer transition-colors ${
              notInLibraryOnly
                ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-white/12 bg-white/5 text-[var(--text-dim)] hover:text-[var(--text)]'
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
            Not in Library
          </button>
          <button
            type="button"
            onClick={() => setIsForYou((prev) => !prev)}
            className={`skin-pill inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border cursor-pointer transition-colors ${
              isForYou
                ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-white/12 bg-white/5 text-[var(--text-dim)] hover:text-[var(--text)]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            For You
          </button>
          <button
            type="button"
            onClick={handleShuffleForYou}
            disabled={visibleTracks.length === 0}
            className="skin-pill inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[var(--accent)] text-[#070709] cursor-pointer hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Shuffle className="w-3.5 h-3.5" />
            Shuffle For You
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 sm:pb-0">
          {MOOD_CHIPS.map((mood) => (
            <button
              key={mood.id}
              type="button"
              onClick={() => setActiveMood(mood.id)}
              className={`skin-pill px-3.5 py-1.5 text-xs font-medium border shrink-0 cursor-pointer transition-colors ${
                activeMood === mood.id
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-white/10 bg-white/[0.04] text-[var(--text-dim)] hover:text-[var(--text)]'
              }`}
            >
              {mood.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-80 shrink-0">
          <Search className="w-4 h-4 text-[var(--text-dim)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search YouTube Music or mood..."
            aria-label="Search Explore"
            className="w-full skin-pill bg-[var(--surface)] border border-white/12 pl-10 pr-4 py-2 text-sm text-[var(--text)] placeholder:text-[var(--text-dim)] focus:outline-none focus:border-[var(--accent-border)]"
          />
        </div>
      </div>

      {(error || remoteError) && <ErrorBanner message={error || remoteError} onRetry={onRetry} />}

      {isLoading || (isFetchingRemote && visibleTracks.length === 0) ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-3.5">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="skin-tile p-3 space-y-2.5 animate-pulse">
              <div className="aspect-square w-full rounded-xl bg-white/8" />
              <div className="h-3.5 w-3/4 rounded bg-white/10" />
              <div className="h-3 w-1/2 rounded bg-white/6" />
            </div>
          ))}
        </div>
      ) : visibleTracks.length === 0 ? (
        <div className="skin-tile p-8 sm:p-10 text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-full bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent)] grid place-items-center">
            <Compass className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h2 className="font-display text-lg font-semibold">No Explore picks yet</h2>
            <p className="text-xs text-[var(--text-dim)] max-w-md mx-auto">
              Try another mood, toggle off Not in Library, or search a different artist.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-9">
          <div className="space-y-3">
            <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight">Quick Picks</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {quickPicks.map((track) => {
                const key = track.videoId || track.youtube_id || track.id;
                const isInLibrary = libraryIds.has(key) || addedIds.has(key);
                const isCurrent = Boolean(activeTrackId && key === activeTrackId);
                return (
                  <div
                    key={key}
                    {...createLongPressHandlers(track, onTrackContextMenu)}
                    className={`skin-tile p-2.5 flex items-center justify-between gap-2.5 transition-colors group ${
                      isCurrent
                        ? 'bg-[var(--accent-soft)] border border-[var(--accent-border)]'
                        : 'hover:bg-white/[0.06]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onPlayTrack?.(track)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <div className="w-12 h-12 rounded-lg overflow-hidden bg-white/6 shrink-0">
                        <TrackArtwork
                          videoId={track.videoId}
                          src={track.artworkUrl || track.cover_url}
                          alt={track.title}
                          width={48}
                          height={48}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className={`text-sm font-medium truncate transition-colors ${isCurrent ? 'text-[var(--accent)]' : 'text-[var(--text)] group-hover:text-[var(--accent)]'}`}>
                            {track.title}
                          </p>
                          {isCurrent && <PlayingBars isPlaying={isPlaying} />}
                        </div>
                        <p className="text-xs text-[var(--text-dim)] truncate">{track.artist}</p>
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onQueueNext?.(track)}
                        aria-label={`Queue ${track.title} next`}
                        title="Queue Next"
                        className="w-8 h-8 rounded-full border border-white/10 bg-white/[0.04] text-[var(--text-dim)] hover:text-[var(--text)] grid place-items-center cursor-pointer"
                      >
                        <ListPlus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAdd(track)}
                        disabled={isInLibrary}
                        aria-label={isInLibrary ? `${track.title} in library` : `Add ${track.title}`}
                        className={`w-8 h-8 rounded-full border grid place-items-center cursor-pointer ${
                          isInLibrary
                            ? 'border-white/10 bg-white/[0.04] text-[var(--text-dim)] cursor-default'
                            : 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)] hover:opacity-90'
                        }`}
                      >
                        {isInLibrary ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[var(--accent)]" />
                <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight">
                  Trending by Year
                </h2>
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {YEAR_BUCKETS.map((bucket) => (
                  <button
                    key={bucket.id}
                    type="button"
                    onClick={() => setActiveYear(bucket.id)}
                    className={`skin-pill px-3 py-1 text-xs font-mono-num border shrink-0 cursor-pointer transition-colors ${
                      activeYear === bucket.id
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-white/10 bg-white/[0.04] text-[var(--text-dim)] hover:text-[var(--text)]'
                    }`}
                  >
                    {bucket.label}
                  </button>
                ))}
              </div>
            </div>
            {renderCardGrid(visibleYearTracks, isFetchingYear)}
          </div>

          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <UserRound className="w-4 h-4 text-[var(--accent)]" />
                <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight">
                  Spotlight by Artist
                </h2>
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {artistChips.map((artist) => (
                  <button
                    key={artist}
                    type="button"
                    onClick={() => setActiveArtist(artist)}
                    className={`skin-pill px-3 py-1 text-xs border shrink-0 cursor-pointer transition-colors ${
                      activeArtist === artist
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-white/10 bg-white/[0.04] text-[var(--text-dim)] hover:text-[var(--text)]'
                    }`}
                  >
                    {artist}
                  </button>
                ))}
              </div>
            </div>
            {renderCardGrid(visibleArtistTracks, isFetchingArtist)}
          </div>

          <div className="space-y-3.5">
            <div className="flex items-center gap-2">
              <ListMusic className="w-4 h-4 text-[var(--accent)]" />
              <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight">
                Playlists &amp; Mixes
              </h2>
            </div>
            {isFetchingPlaylists && playlists.length === 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-3.5">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div key={idx} className="skin-tile p-3 space-y-2.5 animate-pulse">
                    <div className="aspect-square w-full rounded-xl bg-white/8" />
                    <div className="h-3.5 w-3/4 rounded bg-white/10" />
                    <div className="h-3 w-1/2 rounded bg-white/6" />
                  </div>
                ))}
              </div>
            ) : playlists.length === 0 ? (
              <div className="skin-tile p-5 text-xs text-[var(--text-dim)]">
                No playlists found for this query.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-3.5">
                {playlists.slice(0, 12).map((pl) => (
                  <button
                    key={pl.playlistId}
                    type="button"
                    onClick={() => setSelectedPlaylist(pl)}
                    className="skin-tile p-3 text-left group hover:bg-white/[0.06] transition-colors cursor-pointer space-y-2.5"
                  >
                    <div className="relative aspect-square w-full rounded-xl overflow-hidden bg-white/6">
                      {pl.artworkUrl ? (
                        <img
                          src={pl.artworkUrl}
                          alt=""
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full grid place-items-center text-[var(--accent)]">
                          <ListMusic className="w-7 h-7" />
                        </div>
                      )}
                      <span className="skin-pill px-2 py-0.5 text-[10px] font-semibold bg-black/70 text-white absolute bottom-2 left-2">
                        Playlist
                      </span>
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--text)] truncate group-hover:text-[var(--accent)]">
                        {pl.title}
                      </p>
                      <p className="text-xs text-[var(--text-dim)] truncate">{pl.author}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-3.5">
            <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight">Made For You</h2>
            {renderCardGrid(madeForYou, false)}
          </div>
        </div>
      )}
    </section>
  );
}
