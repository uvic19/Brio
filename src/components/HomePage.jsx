import { useMemo } from 'react';
import {
  ChevronRight,
  Compass,
  Dumbbell,
  Flame,
  FolderHeart,
  Library,
  Play,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import { createLongPressHandlers } from '../utils/longPress';
import { EmptyLibraryState, ErrorBanner, LibrarySkeleton } from './StatusViews';
import { PlayingBars } from './PlayingBars';
import { TrackArtwork } from './TrackArtwork';

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function HomePage({
  user,
  tracks = [],
  activeTrackId = null,
  isPlaying = false,
  customLibraries = [],
  pillCounts = { fresh: 0, unheard: 0 },
  uxState = 'ready',
  authError = '',
  onRetryError,
  onPlayTrack,
  onStartFreshRotation,
  onOpenDiscover,
  onOpenLibrary,
  onOpenSync,
  onSelectPillAndOpenLibrary,
  onTrackContextMenu,
}) {
  const explorePicks = useMemo(() => {
    return [...tracks]
      .sort((a, b) => (b.play_count || 0) - (a.play_count || 0))
      .slice(0, 8);
  }, [tracks]);

  const libraryPicks = useMemo(() => {
    return [...tracks]
      .sort((a, b) => (b.last_played_at || 0) - (a.last_played_at || 0))
      .slice(0, 8);
  }, [tracks]);

  const firstName = user?.displayName ? user.displayName.split(' ')[0] : '';

  return (
    <div className="w-full space-y-8 pb-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
            {getGreeting()}
            {firstName ? `, ${firstName}` : ''}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-dim)] mt-0.5">
            Jump into Explore picks or your personal Smart Rotation library
          </p>
        </div>

        {tracks.length > 0 && (
          <button
            type="button"
            onClick={onStartFreshRotation}
            className="skin-pill inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[var(--accent)] text-[#070709] cursor-pointer hover:opacity-90"
          >
            <Shuffle className="w-3.5 h-3.5" />
            Play Fresh Rotation
          </button>
        )}
      </div>

      {uxState === 'error' && (
        <ErrorBanner
          message={authError || 'Could not reach Firestore or YouTube Music. Check your connection and retry.'}
          onRetry={onRetryError}
        />
      )}

      {uxState === 'loading' ? (
        <LibrarySkeleton />
      ) : uxState === 'empty' || tracks.length === 0 ? (
        <EmptyLibraryState onSyncClick={onOpenSync} />
      ) : (
        <>
          <section className="space-y-3.5">
            <button
              type="button"
              onClick={onOpenDiscover}
              className="w-full flex items-center justify-between gap-3 group cursor-pointer text-left"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent)] grid place-items-center">
                  <Compass className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight group-hover:text-[var(--accent)] transition-colors">
                    Explore
                  </h2>
                  <p className="text-xs text-[var(--text-dim)]">
                    For You &amp; YouTube Music discovery
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-dim)] group-hover:text-[var(--accent)] transition-colors">
                See all
                <ChevronRight className="w-4 h-4" />
              </span>
            </button>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-3.5">
              {explorePicks.slice(0, 6).map((track) => {
                const key = track.videoId || track.youtube_id || track.id;
                const isCurrent = Boolean(activeTrackId && key === activeTrackId);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onPlayTrack?.(track)}
                    {...createLongPressHandlers(track, onTrackContextMenu)}
                    className={`skin-tile p-3 text-left group transition-colors cursor-pointer space-y-2.5 ${
                      isCurrent
                        ? 'bg-[var(--accent-soft)] border border-[var(--accent-border)]'
                        : 'hover:bg-white/[0.06]'
                    }`}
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
                );
              })}
            </div>
          </section>

          <section className="space-y-4">
            <button
              type="button"
              onClick={onOpenLibrary}
              className="w-full flex items-center justify-between gap-3 group cursor-pointer text-left"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-white/[0.06] border border-white/12 text-[var(--text)] grid place-items-center">
                  <Library className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight group-hover:text-[var(--accent)] transition-colors">
                    Your Library
                  </h2>
                  <p className="text-xs text-[var(--text-dim)] font-mono-num">
                    {tracks.length} synced tracks
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-dim)] group-hover:text-[var(--accent)] transition-colors">
                Open Library
                <ChevronRight className="w-4 h-4" />
              </span>
            </button>

            <div className={`grid gap-2.5 sm:gap-3 ${customLibraries.length > 0 ? 'grid-cols-3' : 'grid-cols-2'}`}>
              <button
                type="button"
                onClick={() => onSelectPillAndOpenLibrary?.('fresh')}
                className="skin-tile p-3 flex items-center justify-between gap-2 hover:bg-white/[0.06] cursor-pointer text-left"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--text)] truncate">Fresh</p>
                  <p className="text-[11px] font-mono-num text-[var(--text-dim)]">
                    {pillCounts.fresh} tracks
                  </p>
                </div>
                <Sparkles className="w-4 h-4 text-[var(--accent)] shrink-0" />
              </button>
              {customLibraries[0] && (
                <button
                  type="button"
                  onClick={() => onSelectPillAndOpenLibrary?.(customLibraries[0].id)}
                  className="skin-tile p-3 flex items-center justify-between gap-2 hover:bg-white/[0.06] cursor-pointer text-left"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--text)] truncate">
                      {customLibraries[0].label}
                    </p>
                    <p className="text-[11px] font-mono-num text-[var(--text-dim)]">
                      {pillCounts[customLibraries[0].id] ?? 0} tracks
                    </p>
                  </div>
                  {customLibraries[0].id === 'gym' ? (
                    <Dumbbell className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  ) : (
                    <FolderHeart className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => onSelectPillAndOpenLibrary?.('unheard')}
                className="skin-tile p-3 flex items-center justify-between gap-2 hover:bg-white/[0.06] cursor-pointer text-left"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--text)] truncate">60+ Days</p>
                  <p className="text-[11px] font-mono-num text-[var(--text-dim)]">
                    {pillCounts.unheard} tracks
                  </p>
                </div>
                <Flame className="w-4 h-4 text-[var(--accent)] shrink-0" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {libraryPicks.map((track) => {
                const key = track.videoId || track.youtube_id || track.id;
                const isCurrent = Boolean(activeTrackId && key === activeTrackId);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onPlayTrack?.(track)}
                    {...createLongPressHandlers(track, onTrackContextMenu)}
                    className={`skin-tile p-2.5 flex items-center gap-3 transition-colors cursor-pointer text-left group ${
                      isCurrent
                        ? 'bg-[var(--accent-soft)] border border-[var(--accent-border)]'
                        : 'hover:bg-white/[0.06]'
                    }`}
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
                      <p className={`text-sm font-medium truncate transition-colors ${isCurrent ? 'text-[var(--accent)]' : 'text-[var(--text)] group-hover:text-[var(--accent)]'}`}>
                        {track.title}
                      </p>
                      <p className="text-xs text-[var(--text-dim)] truncate">{track.artist}</p>
                    </div>
                    {isCurrent && <PlayingBars isPlaying={isPlaying} />}
                  </button>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
