import { useMemo, useState } from 'react';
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
import { ErrorBanner } from './StatusViews';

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
  const [query, setQuery] = useState('');
  const [addedIds, setAddedIds] = useState(() => new Set());

  const libraryIds = useMemo(
    () => new Set(tracks.map((track) => track.youtube_id || track.id)),
    [tracks],
  );

  const visibleTracks = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    const base = isForYou
      ? [...tracks].sort((a, b) => (b.play_count || 0) - (a.play_count || 0)).slice(0, 12)
      : tracks.slice(0, 12);

    if (!normalized) return base;
    return base.filter(
      (track) =>
        (track.title || '').toLowerCase().includes(normalized) ||
        (track.artist || '').toLowerCase().includes(normalized),
    );
  }, [tracks, isForYou, query]);

  const handleShuffleForYou = () => {
    if (visibleTracks.length === 0) return;
    const randomTrack = visibleTracks[Math.floor(Math.random() * visibleTracks.length)];
    onPlayTrack?.(randomTrack);
  };

  const handleAdd = (track) => {
    const key = track.youtube_id || track.id;
    setAddedIds((prev) => new Set(prev).add(key));
    onAddTrack?.(track);
  };

  return (
    <section className="max-w-4xl mx-auto px-4 sm:px-6 pt-5 pb-20 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to library"
            className="w-9 h-9 rounded-full bg-white/6 border border-white/14 grid place-items-center text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight">Discover</h1>
            <p className="text-xs text-[var(--text-dim)]">
              Explore picks tailored to your library &amp; add straight to Firestore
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

      <div className="relative">
        <Search className="w-4 h-4 text-[var(--text-dim)] absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search YouTube Music or filter picks..."
          aria-label="Search Discover"
          className="w-full skin-pill bg-[var(--surface)] border border-white/12 pl-10 pr-4 py-2.5 text-sm text-[var(--text)] placeholder:text-[var(--text-dim)] focus:outline-none focus:border-[var(--accent-border)]"
        />
      </div>

      {error && <ErrorBanner message={error} onRetry={onRetry} />}

      {isLoading ? (
        <div className="space-y-2.5">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className="skin-tile p-3 flex items-center gap-3.5 animate-pulse">
              <div className="w-11 h-11 rounded-xl bg-white/8 shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-44 rounded bg-white/10" />
                <div className="h-3 w-28 rounded bg-white/6" />
              </div>
            </div>
          ))}
        </div>
      ) : visibleTracks.length === 0 ? (
        <div className="skin-tile p-8 sm:p-10 text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-full bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent)] grid place-items-center">
            <Compass className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h2 className="font-display text-lg font-semibold">No Discover picks yet</h2>
            <p className="text-xs text-[var(--text-dim)] max-w-md mx-auto">
              Sync a playlist or try another search term to surface tracks for your queue.
            </p>
          </div>
          <button
            type="button"
            onClick={onBack}
            className="skin-pill px-4 py-2 text-xs font-semibold bg-[var(--accent)] text-[#070709] cursor-pointer hover:opacity-90"
          >
            Back to Library
          </button>
        </div>
      ) : (
        <div className="skin-tile divide-y divide-white/[0.06] overflow-hidden">
          {visibleTracks.map((track) => {
            const key = track.youtube_id || track.id;
            const isInLibrary = libraryIds.has(key) || addedIds.has(key);
            return (
              <div
                key={key}
                className="px-3.5 py-3 flex items-center justify-between gap-3 hover:bg-white/[0.03] transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onPlayTrack?.(track)}
                  className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer group"
                >
                  <div className="relative w-11 h-11 rounded-xl overflow-hidden bg-white/6 shrink-0">
                    {track.cover_url ? (
                      <img
                        src={track.cover_url}
                        alt=""
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full grid place-items-center text-[var(--text-dim)]">
                        <Play className="w-4 h-4" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[var(--text)] truncate group-hover:text-[var(--accent)] transition-colors">
                      {track.title}
                    </p>
                    <p className="text-xs text-[var(--text-dim)] truncate">{track.artist}</p>
                  </div>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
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
                    className={`skin-pill inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border cursor-pointer ${
                      isInLibrary
                        ? 'border-white/10 bg-white/[0.04] text-[var(--text-dim)] cursor-default'
                        : 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)] hover:opacity-90'
                    }`}
                  >
                    {isInLibrary ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                    {isInLibrary ? 'In Library' : 'Add'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
