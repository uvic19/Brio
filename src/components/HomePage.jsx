import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Compass, Download, Flame, FolderHeart, Library, Play, RefreshCw, Shuffle, Sparkles } from 'lucide-react';
import { fetchYtmHome } from '../services/nativeBridge';
import { HorizontalCardShelf, MediaCard, SongGridShelf } from './ShelfPrimitives';
import { EmptyLibraryState, ErrorBanner, LibrarySkeleton } from './StatusViews';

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
  updateStatus = null,
  onInstallDesktopUpdate,
  hiddenHomeSections = [],
  onRetryError,
  onPlayTrack,
  onPlayQueue,
  onAddTrack,
  onOpenItem,
  onOpenArtist,
  onStartFreshRotation,
  onOpenDiscover,
  onOpenLibrary,
  onOpenSync,
  onSelectPillAndOpenLibrary,
  onTrackContextMenu,
}) {
  const [ytmHome, setYtmHome] = useState({ chips: [], shelves: [] });
  const [selectedChipParams, setSelectedChipParams] = useState(null);
  const [isRefreshingHome, setIsRefreshingHome] = useState(false);
  const [showAllReplay, setShowAllReplay] = useState(false);

  const loadYtmHome = (params = selectedChipParams) => {
    setIsRefreshingHome(true);
    fetchYtmHome({ params })
      .then((data) => {
        if (data?.shelves?.length || data?.chips?.length) {
          setYtmHome(data);
        }
      })
      .catch(() => {
        // Stale-while-revalidate: keep local library shelves visible
      })
      .finally(() => setIsRefreshingHome(false));
  };

  useEffect(() => {
    loadYtmHome(selectedChipParams);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedChipParams]);

  const libraryIds = useMemo(
    () => new Set(tracks.map((t) => t.videoId || t.youtube_id || t.id)),
    [tracks],
  );

  const replayCards = useMemo(() => {
    return [...tracks]
      .sort((a, b) => (b.last_played_at || b.lastPlayedAt || 0) - (a.last_played_at || a.lastPlayedAt || 0))
      .slice(0, 16)
      .map((t) => ({ ...t, kind: 'song' }));
  }, [tracks]);

  const smartPickTracks = useMemo(() => {
    return [...tracks]
      .sort((a, b) => (b.play_count || b.playCount || 0) - (a.play_count || a.playCount || 0))
      .slice(0, 16)
      .map((t) => ({ ...t, kind: 'song' }));
  }, [tracks]);

  const hiddenSet = useMemo(() => new Set(hiddenHomeSections), [hiddenHomeSections]);
  const visibleYtmShelves = useMemo(
    () => (ytmHome.shelves || []).filter((s) => !hiddenSet.has(s.title)),
    [hiddenSet, ytmHome.shelves],
  );

  const firstName = user?.displayName ? user.displayName.split(' ')[0] : '';

  if (showAllReplay) {
    return (
      <div className="w-full space-y-6 pb-8">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowAllReplay(false)}
              aria-label="Back to Home"
              className="w-9 h-9 rounded-full bg-white/6 border border-white/14 grid place-items-center text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight">Replay Deck</h1>
              <p className="text-xs text-[var(--text-dim)]">Recently played from your library</p>
            </div>
          </div>
          {replayCards.length > 0 && (
            <button
              type="button"
              onClick={() => onPlayQueue?.([...replayCards].sort(() => Math.random() - 0.5), 0)}
              className="skin-pill inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[var(--accent)] text-[#070709] cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5" />
              Shuffle
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-3.5">
          {replayCards.map((item) => (
            <MediaCard
              key={item.videoId}
              item={item}
              isCurrent={Boolean(activeTrackId && item.videoId === activeTrackId)}
              isPlaying={isPlaying}
              onOpenItem={onOpenItem || onPlayTrack}
              onOpenArtist={onOpenArtist}
              onContextMenu={onTrackContextMenu}
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full space-y-6 sm:space-y-8 pb-8 page-enter">
      {(updateStatus?.status === 'available' ||
        updateStatus?.status === 'downloading' ||
        updateStatus?.status === 'downloaded') && (
        <div className="rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Download className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <p className="text-xs sm:text-sm font-medium text-[var(--text)]">
              {updateStatus.status === 'downloaded'
                ? `Update ${updateStatus.version ? `v${updateStatus.version} ` : ''}ready — restart Brio to install.`
                : updateStatus.status === 'downloading'
                ? `Downloading Brio update${typeof updateStatus.percent === 'number' ? ` (${Math.round(updateStatus.percent)}%)` : ''}…`
                : `New Brio update${updateStatus.version ? ` v${updateStatus.version}` : ''} is available.`}
            </p>
          </div>
          {updateStatus.status === 'downloaded' && onInstallDesktopUpdate && (
            <button
              type="button"
              onClick={onInstallDesktopUpdate}
              className="skin-pill px-3.5 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[#070709] cursor-pointer"
            >
              {updateStatus.bundleId ? 'Apply Update' : 'Restart & Update'}
            </button>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="type-display">
            {getGreeting()}
            {firstName ? `, ${firstName}` : ''}
          </h1>
          <p className="hidden sm:block type-meta mt-0.5">
            Replay Deck, Smart Picks &amp; personalized shelves
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => loadYtmHome(selectedChipParams)}
            aria-label="Refresh Home feed"
            title="Refresh Home"
            className="w-9 h-9 rounded-full bg-white/[0.06] border border-white/12 grid place-items-center text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshingHome ? 'animate-spin text-[var(--accent)]' : ''}`} />
          </button>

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
      </div>

      {ytmHome.chips?.length > 0 && (
        <div className="flex items-center gap-2 flex-nowrap sm:flex-wrap overflow-x-auto no-scrollbar pb-1 sm:pb-0">
          {ytmHome.chips.map((chip) => {
            const isSelected = selectedChipParams === chip.params && Boolean(chip.params);
            return (
              <button
                key={chip.label}
                type="button"
                onClick={() =>
                  setSelectedChipParams((prev) => (prev === chip.params ? null : chip.params))
                }
                className={`skin-pill shrink-0 px-3.5 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[var(--accent)] text-[#070709] border-[var(--accent)] font-semibold'
                    : 'bg-white/[0.05] border-white/12 text-[var(--text-dim)] hover:text-[var(--text)] hover:bg-white/10'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      )}

      {uxState === 'error' && (
        <ErrorBanner
          message={authError || 'Could not reach Firestore or YouTube Music. Check your connection and retry.'}
          onRetry={onRetryError}
        />
      )}

      {uxState === 'loading' && visibleYtmShelves.length === 0 ? (
        <LibrarySkeleton />
      ) : uxState === 'empty' && tracks.length === 0 && visibleYtmShelves.length === 0 ? (
        <EmptyLibraryState onSyncClick={onOpenSync} />
      ) : (
        <>
          {replayCards.length > 0 && (
            <HorizontalCardShelf
              title="Replay Deck"
              strapline="Your Library"
              twoRows
              items={replayCards}
              activeTrackId={activeTrackId}
              isPlaying={isPlaying}
              onOpenItem={onOpenItem || onPlayTrack}
              onOpenArtist={onOpenArtist}
              onContextMenu={onTrackContextMenu}
              actions={[
                {
                  label: 'Shuffle',
                  icon: <Shuffle className="w-3.5 h-3.5" />,
                  onClick: () =>
                    onPlayQueue?.([...replayCards].sort(() => Math.random() - 0.5), 0),
                },
                {
                  label: 'View All',
                  onClick: () => setShowAllReplay(true),
                },
              ]}
            />
          )}

          {visibleYtmShelves.map((shelf) =>
            shelf.type === 'songs' ? (
              <SongGridShelf
                key={shelf.id}
                title={shelf.title}
                strapline={shelf.strapline}
                tracks={shelf.items}
                rows={4}
                activeTrackId={activeTrackId}
                isPlaying={isPlaying}
                libraryIds={libraryIds}
                onPlayTrack={onPlayTrack}
                onAddTrack={onAddTrack}
                onOpenArtist={onOpenArtist}
                onContextMenu={onTrackContextMenu}
                actions={[
                  {
                    label: 'Play All',
                    icon: <Play className="w-3 h-3 fill-current" />,
                    onClick: () => onPlayQueue?.(shelf.items, 0),
                  },
                ]}
              />
            ) : (
              <HorizontalCardShelf
                key={shelf.id}
                title={shelf.title}
                strapline={shelf.strapline}
                twoRows={shelf.speedDial}
                items={shelf.items}
                activeTrackId={activeTrackId}
                isPlaying={isPlaying}
                onOpenItem={onOpenItem || onPlayTrack}
                onOpenArtist={onOpenArtist}
                onContextMenu={onTrackContextMenu}
              />
            ),
          )}

          {smartPickTracks.length > 0 && (
            <SongGridShelf
              title="Smart Picks"
              strapline="Most Played &amp; Rotation Favorites"
              tracks={smartPickTracks}
              rows={4}
              activeTrackId={activeTrackId}
              isPlaying={isPlaying}
              libraryIds={libraryIds}
              onPlayTrack={onPlayTrack}
              onAddTrack={onAddTrack}
              onOpenArtist={onOpenArtist}
              onContextMenu={onTrackContextMenu}
              actions={[
                {
                  label: 'Play All',
                  icon: <Play className="w-3 h-3 fill-current" />,
                  onClick: () => onPlayQueue?.(smartPickTracks, 0),
                },
                {
                  label: 'Library',
                  icon: <Library className="w-3.5 h-3.5" />,
                  onClick: onOpenLibrary,
                },
              ]}
            />
          )}

          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold tracking-tight">Quick Pills</h2>
              <button
                type="button"
                onClick={onOpenDiscover}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-dim)] hover:text-[var(--accent)] cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Open Explore</span>
              </button>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => onSelectPillAndOpenLibrary?.('fresh')}
                className="skin-pill px-4 py-2 text-xs font-medium bg-white/[0.05] border border-white/12 hover:border-[var(--accent-border)] hover:text-[var(--accent)] cursor-pointer inline-flex items-center gap-2"
              >
                <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
                Fresh ({pillCounts.fresh})
              </button>
              <button
                type="button"
                onClick={() => onSelectPillAndOpenLibrary?.('unheard')}
                className="skin-pill px-4 py-2 text-xs font-medium bg-white/[0.05] border border-white/12 hover:border-[var(--accent-border)] hover:text-[var(--accent)] cursor-pointer inline-flex items-center gap-2"
              >
                <Flame className="w-3.5 h-3.5 text-[var(--accent)]" />
                60+ Days Unheard ({pillCounts.unheard})
              </button>
              {customLibraries.map((lib) => (
                <button
                  key={lib.id}
                  type="button"
                  onClick={() => onSelectPillAndOpenLibrary?.(lib.id)}
                  className="skin-pill px-4 py-2 text-xs font-medium bg-white/[0.05] border border-white/12 hover:border-[var(--accent-border)] hover:text-[var(--accent)] cursor-pointer inline-flex items-center gap-2"
                >
                  <FolderHeart className="w-3.5 h-3.5 text-[var(--accent)]" />
                  {lib.label}
                </button>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
