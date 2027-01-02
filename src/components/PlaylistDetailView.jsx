import { useEffect, useState } from 'react';
import { ArrowLeft, Check, FolderPlus, ListMusic, ListPlus, Play, Plus, Trash2 } from 'lucide-react';
import { fetchYtmPlaylistDetail, syncRemotePlaylist } from '../services/nativeBridge';
import { formatTime } from '../utils/formatTime';
import { createLongPressHandlers } from '../utils/longPress';
import { ArtistLinks } from './ArtistLinks';
import { PlayingBars } from './PlayingBars';
import { ErrorBanner } from './StatusViews';
import { TrackArtwork } from './TrackArtwork';

export function PlaylistDetailView({
  playlist,
  libraryIds = new Set(),
  activeTrackId = null,
  isPlaying = false,
  onBack,
  onPlayTrack,
  onQueueNext,
  onAddTrack,
  onImportTracks,
  onUnimportTracks,
  customLibraries = [],
  onImportAsPill,
  onOpenArtist,
  onRemoveFromYtmPlaylist,
  onTrackContextMenu,
}) {
  const [tracks, setTracks] = useState([]);
  const [detailMeta, setDetailMeta] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [retryCount, setRetryCount] = useState(0);
  const [importedIds, setImportedIds] = useState([]);

  useEffect(() => {
    if (!playlist?.playlistId) return undefined;
    let isCancelled = false;
    setIsLoading(true);
    setError('');
    setImportedIds([]);

    const load = playlist?.isYtmAccountPlaylist
      ? fetchYtmPlaylistDetail(playlist.browseId || playlist.playlistId).then((d) => {
          if (!isCancelled && d) setDetailMeta(d);
          return d?.tracks || [];
        })
      : syncRemotePlaylist(playlist.playlistId).catch(async () => {
          const fallbackId = `VL${String(playlist.playlistId).replace(/^VL/, '')}`;
          const d = await fetchYtmPlaylistDetail(fallbackId);
          if (!isCancelled && d) setDetailMeta(d);
          return d?.tracks || [];
        });

    load
      .then((items) => {
        if (!isCancelled) {
          setTracks(items || []);
          setIsLoading(false);
        }
      })
      .catch((err) => {
        if (!isCancelled) {
          setError(err?.message || 'Could not load playlist tracks.');
          setIsLoading(false);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [playlist?.playlistId, playlist?.browseId, playlist?.isYtmAccountPlaylist, retryCount]);

  if (!playlist) return null;

  const pillId = `pl_${String(playlist.playlistId || playlist.title || 'playlist')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .slice(0, 24)}`;
  const hasSavedPill = customLibraries.some((lib) => lib.id === pillId);
  const allInLibrary = tracks.length > 0 && tracks.every((t) => libraryIds.has(t.videoId));

  const handlePlayAll = () => {
    if (tracks.length === 0) return;
    onPlayTrack?.(tracks[0]);
    for (const track of tracks.slice(1, 25)) {
      onQueueNext?.(track);
    }
  };

  const handleToggleMerge = () => {
    if (tracks.length === 0) return;
    if (importedIds.length > 0 || allInLibrary) {
      const targetIds = importedIds.length > 0 ? importedIds : tracks.map((t) => t.videoId);
      onUnimportTracks?.(targetIds);
      setImportedIds([]);
      return;
    }
    const newlyAdded = tracks.filter((t) => t?.videoId && !libraryIds.has(t.videoId)).map((t) => t.videoId);
    onImportTracks?.(tracks);
    setImportedIds(newlyAdded);
  };

  const handleTogglePill = () => {
    if (tracks.length === 0) return;
    onImportAsPill?.({
      pillId,
      label: playlist.title || 'Imported Playlist',
      tracks,
      remove: hasSavedPill,
    });
  };

  const resolvedArtwork = detailMeta?.artworkUrl || playlist?.artworkUrl || tracks[0]?.artworkUrl || '';
  const authorLabel = playlist?.author || playlist?.subtitle || detailMeta?.subtitle || '';

  return (
    <section className="w-full space-y-6 pb-10">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="w-9 h-9 rounded-full bg-white/6 border border-white/14 grid place-items-center text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <span className="text-xs font-medium text-[var(--text-dim)]">Playlist</span>
      </div>

      <div className="rounded-[var(--radius-tile)] bg-gradient-to-b from-white/[0.05] to-transparent p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-[var(--radius-art)] overflow-hidden bg-white/8 shrink-0">
            {resolvedArtwork ? (
              <TrackArtwork
                src={resolvedArtwork}
                alt={playlist.title}
                width={160}
                height={160}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full grid place-items-center text-[var(--accent)]">
                <ListMusic className="w-8 h-8" />
              </div>
            )}
          </div>
          <div className="min-w-0 space-y-1">
            <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight truncate">
              {playlist.title}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-dim)] truncate">
              {authorLabel ? `${authorLabel} • ` : ''}
              <span className="font-mono-num">
                {isLoading ? 'Loading tracks...' : `${tracks.length} tracks`}
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={isLoading || tracks.length === 0}
            onClick={handlePlayAll}
            className="skin-pill inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[var(--accent)] text-[#070709] cursor-pointer hover:opacity-90 disabled:opacity-40"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            Play All
          </button>
          <button
            type="button"
            disabled={isLoading || tracks.length === 0}
            onClick={handleToggleMerge}
            className="skin-pill inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)] cursor-pointer hover:opacity-90 disabled:opacity-50"
          >
            {importedIds.length > 0 || allInLibrary ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            {importedIds.length > 0 || allInLibrary ? 'Merged (Undo)' : 'Merge into Library'}
          </button>
          {onImportAsPill && (
            <button
              type="button"
              disabled={isLoading || tracks.length === 0}
              onClick={handleTogglePill}
              className="skin-pill inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium border border-white/14 bg-white/[0.06] text-[var(--text)] cursor-pointer hover:bg-white/12 disabled:opacity-50"
            >
              {hasSavedPill ? <Check className="w-3.5 h-3.5 text-[var(--accent)]" /> : <FolderPlus className="w-3.5 h-3.5" />}
              {hasSavedPill ? 'Saved Pill (Undo)' : 'Save as Pill'}
            </button>
          )}
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={() => setRetryCount((c) => c + 1)} />}

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="skin-tile p-3 flex items-center gap-3.5 animate-pulse">
              <div className="w-11 h-11 rounded-xl bg-white/8 shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-48 rounded bg-white/10" />
                <div className="h-3 w-32 rounded bg-white/6" />
              </div>
            </div>
          ))}
        </div>
      ) : tracks.length === 0 ? (
        <div className="skin-tile p-8 text-center text-xs text-[var(--text-dim)]">
          No playable tracks found in this playlist.
        </div>
      ) : (
        <div className="divide-y divide-white/[0.06] overflow-hidden">
          {tracks.map((track, idx) => {
            const isAdded = libraryIds.has(track.videoId);
            const isCurrent = Boolean(activeTrackId && track.videoId === activeTrackId);
            return (
              <div
                key={`${track.videoId}-${idx}`}
                {...createLongPressHandlers(track, onTrackContextMenu)}
                className={`px-3 py-2.5 rounded-[var(--radius-tile)] flex items-center justify-between gap-3 transition-colors ${
                  isCurrent ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--row-hover)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onPlayTrack?.(track)}
                  className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer group"
                >
                  <span className="font-mono-num text-xs text-[var(--text-faint)] w-5 flex items-center justify-end shrink-0">
                    {isCurrent ? <PlayingBars isPlaying={isPlaying} /> : idx + 1}
                  </span>
                  <div className="w-10 h-10 rounded-lg overflow-hidden bg-white/6 shrink-0">
                    <TrackArtwork
                      videoId={track.videoId}
                      src={track.artworkUrl || track.cover_url}
                      alt={track.title}
                      width={40}
                      height={40}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className={`text-sm font-medium truncate ${isCurrent ? 'text-[var(--accent)]' : 'text-[var(--text)] group-hover:text-[var(--accent)]'}`}>
                      {track.title}
                    </p>
                    <p className="text-xs text-[var(--text-dim)] truncate">
                      <ArtistLinks
                        artist={track.artist}
                        artistLinks={track.artistLinks}
                        onOpenArtist={onOpenArtist}
                      />
                    </p>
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
                  {playlist?.isYtmAccountPlaylist && onRemoveFromYtmPlaylist && (
                    <button
                      type="button"
                      onClick={async () => {
                        await onRemoveFromYtmPlaylist(playlist.playlistId, track);
                        setTracks((prev) => prev.filter((t, i) => !(t.videoId === track.videoId && i === idx)));
                      }}
                      title="Remove from YouTube Music playlist"
                      className="p-2 rounded-full text-[var(--text-dim)] hover:text-[var(--text)] hover:bg-white/10 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
