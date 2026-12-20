import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Compass,
  ListPlus,
  Play,
  Plus,
  Search,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import { searchRemoteTracks } from '../services/nativeBridge';
import { ErrorBanner } from './StatusViews';
import { TrackArtwork } from './TrackArtwork';

const MOOD_CHIPS = [
  { id: 'for_you', label: 'For You', query: '' },
  { id: 'all', label: 'All', query: 'top hindi english hits' },
  { id: 'upbeat', label: 'Upbeat', query: 'upbeat pop dance hits' },
  { id: 'chill', label: 'Chill', query: 'chill lo-fi acoustic vibes' },
  { id: 'workout', label: 'Workout', query: 'gym workout motivation bass' },
];

const DISCOVER_CACHE_KEY = 'brio_discover_cache_v1';

function loadDiscoverCache() {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(DISCOVER_CACHE_KEY) || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function DiscoverPage({
  tracks = [],
  onBack,
  onPlayTrack,
  onQueueNext,
  onAddTrack,
  isLoading = false,
  error = null,
  onRetry,
}) {
  const [isForYou, setIsForYou] = useState(true);
  const [activeMood, setActiveMood] = useState('for_you');
  const [query, setQuery] = useState('');
  const [remoteTracks, setRemoteTracks] = useState([]);
  const [isFetchingRemote, setIsFetchingRemote] = useState(false);
  const [remoteError, setRemoteError] = useState('');
  const [addedIds, setAddedIds] = useState(() => new Set());

  const libraryIds = useMemo(
    () => new Set(tracks.map((track) => track.videoId || track.youtube_id || track.id)),
    [tracks],
  );

  const seedArtistQuery = useMemo(() => {
    const topTrack = [...tracks].sort((a, b) => (b.play_count || 0) - (a.play_count || 0))[0];
    const primaryArtist = (topTrack?.artist || '').split(',')[0].trim();
    return primaryArtist ? `${primaryArtist} top songs` : 'trending music hits';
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
        const items = await searchRemoteTracks(effectiveQuery, 18);
        if (!isCancelled) {
          setRemoteTracks(items);
          setIsFetchingRemote(false);
          try {
            const nextCache = { ...loadDiscoverCache(), [effectiveQuery]: items };
            sessionStorage.setItem(DISCOVER_CACHE_KEY, JSON.stringify(nextCache));
          } catch {
            // Ignore sessionStorage quota issues
          }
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

  const visibleTracks = useMemo(() => {
    if (remoteTracks.length > 0) {
      return isForYou ? remoteTracks : [...remoteTracks].reverse();
    }
    const normalized = query.trim().toLowerCase();
    const base = [...tracks].sort((a, b) => (b.play_count || 0) - (a.play_count || 0));
    if (!normalized) return base.slice(0, 18);
    return base
      .filter(
        (track) =>
          (track.title || '').toLowerCase().includes(normalized) ||
          (track.artist || '').toLowerCase().includes(normalized),
      )
      .slice(0, 18);
  }, [remoteTracks, tracks, isForYou, query]);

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

  return (
    <section className="w-full space-y-7 pb-8">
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
              Curated shelves, quick picks &amp; YouTube Music discovery
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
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
              Sync a playlist or try another search term to surface tracks for your queue.
            </p>
          </div>
          <button
            type="button"
            onClick={onBack}
            className="skin-pill px-4 py-2 text-xs font-semibold bg-[var(--accent)] text-[#070709] cursor-pointer hover:opacity-90"
          >
            Back to Home
          </button>
        </div>
      ) : (
        <>
          <div className="space-y-3">
            <h2 className="font-display text-lg font-bold tracking-tight">Quick Picks</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {quickPicks.map((track) => {
                const key = track.videoId || track.youtube_id || track.id;
                const isInLibrary = libraryIds.has(key) || addedIds.has(key);
                return (
                  <div
                    key={key}
                    className="skin-tile p-2.5 flex items-center justify-between gap-2.5 hover:bg-white/[0.06] transition-colors group"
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
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[var(--text)] truncate group-hover:text-[var(--accent)] transition-colors">
                          {track.title}
                        </p>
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

          <div className="space-y-3">
            <h2 className="font-display text-lg font-bold tracking-tight">Made For You</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-3.5">
              {madeForYou.map((track) => {
                const key = track.videoId || track.youtube_id || track.id;
                const isInLibrary = libraryIds.has(key) || addedIds.has(key);
                return (
                  <div
                    key={key}
                    className="skin-tile p-3 group hover:bg-white/[0.06] transition-colors space-y-2.5"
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
                        <p className="text-sm font-semibold text-[var(--text)] truncate">
                          {track.title}
                        </p>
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
          </div>
        </>
      )}
    </section>
  );
}
