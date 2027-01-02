import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, ListMusic, ListPlus, Play, Plus, Search, X } from 'lucide-react';
import { searchRemoteArtists, searchRemotePlaylists, searchRemoteTracks } from '../services/nativeBridge';
import { formatTime } from '../utils/formatTime';
import { createLongPressHandlers } from '../utils/longPress';
import { PlayingBars } from './PlayingBars';
import { PlaylistDetailView } from './PlaylistDetailView';
import { ErrorBanner } from './StatusViews';
import { TrackArtwork } from './TrackArtwork';

const SEARCH_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'not_in_library', label: 'Not in Library' },
  { id: 'in_library', label: 'In Library' },
  { id: 'playlists', label: 'Playlists' },
];

export function SearchPage({
  searchQuery,
  searchResults = [],
  libraryIds = new Set(),
  activeTrackId = null,
  isPlaying = false,
  onSearchChange,
  onSelectTrack,
  onQueueNext,
  onAddTrack,
  onImportTracks,
  onUnimportTracks,
  customLibraries = [],
  onImportAsPill,
  onOpenArtist,
  onTrackContextMenu,
  onBack,
}) {
  const [filter, setFilter] = useState('all');
  const [remoteResults, setRemoteResults] = useState([]);
  const [artistResults, setArtistResults] = useState([]);
  const [playlistResults, setPlaylistResults] = useState([]);
  const [selectedPlaylist, setSelectedPlaylist] = useState(null);
  const [isSearchingRemote, setIsSearchingRemote] = useState(false);
  const [remoteError, setRemoteError] = useState('');
  const [retryCount, setRetryCount] = useState(0);

  const trimmedQuery = searchQuery.trim();

  useEffect(() => {
    if (trimmedQuery.length < 2) {
      setRemoteResults([]);
      setArtistResults([]);
      setPlaylistResults([]);
      setIsSearchingRemote(false);
      setRemoteError('');
      return undefined;
    }

    let isCancelled = false;
    setIsSearchingRemote(true);
    setRemoteError('');

    const timer = setTimeout(async () => {
      try {
        const [items, artists, playlists] = await Promise.all([
          searchRemoteTracks(trimmedQuery, 40),
          searchRemoteArtists(trimmedQuery, 6).catch(() => []),
          searchRemotePlaylists(trimmedQuery, 12).catch(() => []),
        ]);
        if (!isCancelled) {
          setRemoteResults(items);
          setArtistResults(artists || []);
          setPlaylistResults(playlists);
          setIsSearchingRemote(false);
        }
      } catch (err) {
        if (!isCancelled) {
          setRemoteResults([]);
          setArtistResults([]);
          setIsSearchingRemote(false);
          setRemoteError(err?.message || 'Could not search YouTube Music right now.');
        }
      }
    }, 220);

    return () => {
      isCancelled = true;
      clearTimeout(timer);
    };
  }, [trimmedQuery, retryCount]);

  const notInLibraryResults = useMemo(
    () => remoteResults.filter((track) => !libraryIds.has(track.videoId)),
    [remoteResults, libraryIds],
  );

  const showLibrarySection = filter === 'all' || filter === 'in_library';
  const showRemoteSection = filter === 'all' || filter === 'not_in_library';
  const showPlaylistsSection = filter === 'all' || filter === 'playlists';

  const displayedRemote = filter === 'not_in_library' ? notInLibraryResults : remoteResults;

  if (selectedPlaylist) {
    return (
      <PlaylistDetailView
        playlist={selectedPlaylist}
        libraryIds={libraryIds}
        activeTrackId={activeTrackId}
        isPlaying={isPlaying}
        onBack={() => setSelectedPlaylist(null)}
        onPlayTrack={onSelectTrack}
        onQueueNext={onQueueNext}
        onAddTrack={onAddTrack}
        onImportTracks={onImportTracks}
        onUnimportTracks={onUnimportTracks}
        customLibraries={customLibraries}
        onImportAsPill={onImportAsPill}
        onOpenArtist={onOpenArtist}
        onTrackContextMenu={onTrackContextMenu}
      />
    );
  }

  const renderTrackRow = (track, isRemote) => {
    const isAdded = libraryIds.has(track.videoId);
    const isCurrent = Boolean(activeTrackId && track.videoId === activeTrackId);
    return (
      <div
        key={`${isRemote ? 'yt' : 'lib'}-${track.videoId || track.id}`}
        {...createLongPressHandlers(track, onTrackContextMenu)}
        className={`px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
          isCurrent ? 'bg-[var(--accent-soft)]' : 'hover:bg-white/[0.03]'
        }`}
      >
        <button
          type="button"
          onClick={() => onSelectTrack?.(track)}
          className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer group"
        >
          <div className="relative w-11 h-11 rounded-[var(--radius-art)] overflow-hidden bg-white/6 shrink-0">
            <TrackArtwork
              videoId={track.videoId}
              src={track.artworkUrl || track.cover_url}
              alt={track.title}
              width={44}
              height={44}
              className="w-full h-full object-cover"
            />
            <span className="absolute inset-0 bg-black/55 grid place-items-center opacity-0 group-hover:opacity-100 transition-opacity">
              <Play className="w-4 h-4 text-white ml-0.5" />
            </span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <p className={`text-sm font-medium truncate transition-colors ${isCurrent ? 'text-[var(--accent)]' : 'text-[var(--text)] group-hover:text-[var(--accent)]'}`}>
                {track.title}
              </p>
              {isCurrent && <PlayingBars isPlaying={isPlaying} />}
            </div>
            <p className="text-xs text-[var(--text-dim)] truncate">{track.artist}</p>
          </div>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          {track.durationSec > 0 && (
            <span className="font-mono-num text-xs text-[var(--text-faint)] hidden sm:inline">
              {formatTime(track.durationSec)}
            </span>
          )}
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
            disabled={isAdded}
            onClick={() => onAddTrack?.(track)}
            className={`skin-pill inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border cursor-pointer ${
              isAdded
                ? 'border-white/10 bg-white/[0.04] text-[var(--text-dim)] cursor-default'
                : 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)] hover:opacity-90'
            }`}
          >
            {isAdded ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            {isAdded ? 'In Library' : 'Add'}
          </button>
        </div>
      </div>
    );
  };

  const hasAnyResults =
    (showLibrarySection && searchResults.length > 0) ||
    (showRemoteSection && displayedRemote.length > 0) ||
    (showPlaylistsSection && playlistResults.length > 0);

  return (
    <section className="w-full space-y-6 pb-8">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to home"
          className="w-9 h-9 rounded-full bg-white/6 border border-white/14 grid place-items-center text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">Search</h1>
          <p className="text-xs sm:text-sm text-[var(--text-dim)]">
            Search your synced library &amp; YouTube Music
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[var(--text-dim)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange?.(e.target.value)}
            placeholder="Search songs, artists, or YouTube Music..."
            aria-label="Search query"
            className="w-full skin-pill h-10 bg-[var(--surface)] border border-white/12 pl-10 pr-10 text-sm text-[var(--text)] placeholder:text-[var(--text-dim)] focus:outline-none focus:border-[var(--accent-border)]"
          />
          {trimmedQuery.length > 0 && (
            <button
              type="button"
              onClick={() => onSearchChange?.('')}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 sm:pb-0">
          {SEARCH_FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`skin-pill px-3.5 py-1.5 text-xs font-medium border shrink-0 cursor-pointer transition-colors ${
                filter === item.id
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-white/10 bg-white/[0.04] text-[var(--text-dim)] hover:text-[var(--text)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {remoteError && (
        <ErrorBanner message={remoteError} onRetry={() => setRetryCount((c) => c + 1)} />
      )}

      {!trimmedQuery ? (
        <div className="skin-tile p-8 sm:p-10 text-center space-y-2">
          <Search className="w-6 h-6 mx-auto text-[var(--accent)]" />
          <h2 className="font-display text-lg font-semibold">Search Brio &amp; YouTube Music</h2>
          <p className="text-xs text-[var(--text-dim)] max-w-md mx-auto">
            Type a song or artist above, then filter by All, Not in Library, or In Library.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {filter === 'all' && onOpenArtist && artistResults.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-faint)]">
                  Artists
                </h2>
                <span className="font-mono-num text-xs text-[var(--text-dim)]">{artistResults.length}</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-3">
                {artistResults.map((artist) => (
                  <button
                    key={artist.id}
                    type="button"
                    onClick={() => onOpenArtist(artist.browseId)}
                    className="media-item p-2 text-center group cursor-pointer space-y-2"
                  >
                    <div className="aspect-square w-full rounded-full overflow-hidden bg-white/6 mx-auto">
                      {artist.artworkUrl && (
                        <TrackArtwork
                          videoId={`ytm-${artist.id}`}
                          src={artist.artworkUrl}
                          alt={artist.name}
                          className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
                        />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="type-body truncate group-hover:text-[var(--accent)]">{artist.name}</p>
                      <p className="type-meta truncate">{artist.subtitle}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {showLibrarySection && searchResults.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-faint)]">
                  In Your Library
                </h2>
                <span className="font-mono-num text-xs text-[var(--text-dim)]">
                  {searchResults.length}
                </span>
              </div>
              <div className="skin-tile divide-y divide-white/[0.06] overflow-hidden">
                {searchResults.map((track) => renderTrackRow(track, false))}
              </div>
            </div>
          )}

          {showRemoteSection && (
            <div className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-faint)]">
                  {filter === 'not_in_library'
                    ? 'Not Included in Your Library'
                    : 'From YouTube Music'}
                </h2>
                {!isSearchingRemote && (
                  <span className="font-mono-num text-xs text-[var(--text-dim)]">
                    {displayedRemote.length}
                  </span>
                )}
              </div>

              {isSearchingRemote ? (
                <div className="space-y-2">
                  {Array.from({ length: 4 }).map((_, idx) => (
                    <div key={idx} className="skin-tile p-3 flex items-center gap-3.5 animate-pulse">
                      <div className="w-11 h-11 rounded-xl bg-white/8 shrink-0" />
                      <div className="flex-1 space-y-2">
                        <div className="h-3.5 w-44 rounded bg-white/10" />
                        <div className="h-3 w-28 rounded bg-white/6" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : displayedRemote.length > 0 ? (
                <div className="skin-tile divide-y divide-white/[0.06] overflow-hidden">
                  {displayedRemote.map((track) => renderTrackRow(track, true))}
                </div>
              ) : (
                !hasAnyResults && (
                  <div className="skin-tile p-8 text-center text-xs text-[var(--text-dim)]">
                    No matching tracks found for &ldquo;{trimmedQuery}&rdquo;.
                  </div>
                )
              )}
            </div>
          )}

          {showPlaylistsSection && playlistResults.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-faint)]">
                  YouTube Music Playlists
                </h2>
                <span className="font-mono-num text-xs text-[var(--text-dim)]">
                  {playlistResults.length}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-3">
                {playlistResults.map((pl) => (
                  <button
                    key={pl.playlistId}
                    type="button"
                    onClick={() => setSelectedPlaylist(pl)}
                    className="media-item p-2 text-left group cursor-pointer space-y-2"
                  >
                    <div className="aspect-square w-full rounded-[var(--radius-art)] overflow-hidden bg-white/6">
                      {pl.artworkUrl ? (
                        <TrackArtwork
                          videoId={`ytm-${pl.playlistId}`}
                          src={pl.artworkUrl}
                          alt={pl.title}
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform"
                        />
                      ) : (
                        <div className="w-full h-full grid place-items-center text-[var(--accent)]">
                          <ListMusic className="w-6 h-6" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[var(--text)] truncate group-hover:text-[var(--accent)]">
                        {pl.title}
                      </p>
                      <p className="text-[11px] text-[var(--text-dim)] truncate">{pl.author}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {filter === 'in_library' && searchResults.length === 0 && (
            <div className="skin-tile p-8 text-center text-xs text-[var(--text-dim)]">
              No tracks in your library match &ldquo;{trimmedQuery}&rdquo;.
            </div>
          )}
        </div>
      )}
    </section>
  );
}
