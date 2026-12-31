import { useEffect, useState } from 'react';
import { ArrowLeft, Check, Play, Plus, Shuffle, X } from 'lucide-react';
import { fetchYtmAlbum } from '../services/nativeBridge';
import { formatTime } from '../utils/formatTime';
import { PlayingBars } from './PlayingBars';
import { ErrorBanner, LibrarySkeleton } from './StatusViews';
import { TrackArtwork } from './TrackArtwork';

function isSameArtistSet(trackArtists = [], albumArtists = []) {
  if (!albumArtists.length || trackArtists.length !== albumArtists.length) return false;
  const albumNames = new Set(albumArtists.map((a) => a.name.toLowerCase()));
  return trackArtists.every((a) => albumNames.has(a.name.toLowerCase()));
}

export function AlbumPage({
  browseId,
  activeTrackId = null,
  isPlaying = false,
  libraryIds = new Set(),
  onBack,
  onPlayQueue,
  onImportTracks,
  onAddTrack,
  onOpenArtist,
}) {
  const [album, setAlbum] = useState(null);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [isZoomOpen, setIsZoomOpen] = useState(false);

  const loadAlbum = () => {
    if (!browseId) return;
    setStatus('loading');
    setError('');
    fetchYtmAlbum({ browseId })
      .then((data) => {
        setAlbum(data);
        setStatus('ready');
      })
      .catch((err) => {
        setError(err?.message || 'Could not load album.');
        setStatus('error');
      });
  };

  useEffect(() => {
    loadAlbum();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [browseId]);

  if (status === 'loading') {
    return (
      <div className="space-y-6">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="w-9 h-9 rounded-full bg-white/6 border border-white/14 grid place-items-center text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <LibrarySkeleton />
      </div>
    );
  }

  if (status === 'error' || !album) {
    return (
      <div className="space-y-6">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="w-9 h-9 rounded-full bg-white/6 border border-white/14 grid place-items-center text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <ErrorBanner message={error || 'Album unavailable.'} onRetry={loadAlbum} />
      </div>
    );
  }

  const tracks = album.tracks || [];
  const allSaved = tracks.length > 0 && tracks.every((t) => libraryIds.has(t.videoId));

  return (
    <div className="w-full space-y-8 pb-10">
      <div className="relative rounded-2xl overflow-hidden border border-white/[0.08] p-5 sm:p-8 bg-white/[0.03]">
        {album.artworkUrl && (
          <img
            src={album.artworkUrl}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover opacity-20 blur-3xl scale-110 pointer-events-none"
          />
        )}
        <div className="relative z-10 space-y-6">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="w-9 h-9 rounded-full bg-black/35 border border-white/14 grid place-items-center text-white hover:bg-black/55 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div className="flex flex-col sm:flex-row sm:items-end gap-6">
            <button
              type="button"
              onClick={() => album.artworkUrl && setIsZoomOpen(true)}
              title="Preview cover art"
              className="w-44 h-44 sm:w-56 sm:h-56 rounded-2xl overflow-hidden shadow-2xl border border-white/15 shrink-0 cursor-zoom-in mx-auto sm:mx-0"
            >
              <TrackArtwork
                src={album.artworkUrl}
                alt={album.title}
                width={400}
                height={400}
                className="w-full h-full object-cover"
              />
            </button>

            <div className="space-y-2.5 text-center sm:text-left min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--text-faint)]">
                Album
              </p>
              <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight">
                {album.title}
              </h1>
              {album.artists?.length > 0 && (
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-2 gap-y-1 text-sm">
                  {album.artists.map((a, idx) => (
                    <button
                      key={`${a.name}-${idx}`}
                      type="button"
                      disabled={!a.id}
                      onClick={() => a.id && onOpenArtist?.(a.id)}
                      className={`font-medium ${
                        a.id ? 'text-[var(--accent)] hover:underline cursor-pointer' : 'text-[var(--text-dim)]'
                      }`}
                    >
                      {a.name}
                    </button>
                  ))}
                </div>
              )}
              {(album.subtitle || album.secondSubtitle) && (
                <p className="text-xs text-[var(--text-dim)] font-mono-num">
                  {[album.subtitle, album.secondSubtitle].filter(Boolean).join(' • ')}
                </p>
              )}

              <div className="pt-2 flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
                {tracks.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => onPlayQueue?.(tracks, 0)}
                      className="skin-pill inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[var(--accent)] text-[#070709] hover:opacity-90 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      Play
                    </button>
                    <button
                      type="button"
                      onClick={() => onPlayQueue?.([...tracks].sort(() => Math.random() - 0.5), 0)}
                      className="skin-pill inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-white/[0.06] border border-white/12 text-[var(--text)] hover:bg-white/12 cursor-pointer"
                    >
                      <Shuffle className="w-3.5 h-3.5" />
                      Shuffle
                    </button>
                    {onImportTracks && (
                      <button
                        type="button"
                        disabled={allSaved}
                        onClick={() => onImportTracks(tracks)}
                        className="skin-pill inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-white/[0.06] border border-white/12 text-[var(--text)] hover:bg-white/12 disabled:opacity-50 cursor-pointer"
                      >
                        {allSaved ? <Check className="w-3.5 h-3.5 text-[var(--accent)]" /> : <Plus className="w-3.5 h-3.5" />}
                        {allSaved ? 'In Library' : 'Save Album'}
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="divide-y divide-white/[0.06]">
        {tracks.map((track, idx) => {
          const isCurrent = Boolean(activeTrackId && track.videoId === activeTrackId);
          const inLib = libraryIds.has(track.videoId);
          const hideArtists = isSameArtistSet(track.artistLinks, album.artists);
          return (
            <div
              key={`${track.videoId}-${idx}`}
              className={`py-2.5 px-3 rounded-xl flex items-center justify-between gap-3 transition-colors ${
                isCurrent ? 'bg-[var(--accent-soft)]' : 'hover:bg-white/[0.04]'
              }`}
            >
              <button
                type="button"
                onClick={() => onPlayQueue?.(tracks, idx)}
                className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer"
              >
                <span className="font-mono-num text-xs text-[var(--text-faint)] w-5 text-center shrink-0">
                  {idx + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="text-sm font-medium truncate">{track.title}</p>
                    {isCurrent && isPlaying && <PlayingBars />}
                  </div>
                  {!hideArtists && track.artist && (
                    <p className="text-xs text-[var(--text-dim)] truncate">{track.artist}</p>
                  )}
                </div>
              </button>

              <div className="flex items-center gap-3 shrink-0">
                {track.durationSec > 0 && (
                  <span className="font-mono-num text-xs text-[var(--text-faint)]">
                    {formatTime(track.durationSec)}
                  </span>
                )}
                {onAddTrack && (
                  <button
                    type="button"
                    disabled={inLib}
                    onClick={() => onAddTrack(track)}
                    aria-label={inLib ? 'In Library' : `Add ${track.title}`}
                    className="p-1.5 rounded-full text-[var(--text-dim)] hover:text-[var(--accent)] disabled:opacity-50 cursor-pointer"
                  >
                    {inLib ? <Check className="w-4 h-4 text-[var(--accent)]" /> : <Plus className="w-4 h-4" />}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {isZoomOpen && (
        <div
          className="fixed inset-0 z-[130] bg-black/85 backdrop-blur-md grid place-items-center p-6"
          onClick={() => setIsZoomOpen(false)}
        >
          <button
            type="button"
            onClick={() => setIsZoomOpen(false)}
            aria-label="Close cover preview"
            className="absolute top-6 right-6 p-2 rounded-full bg-white/10 text-white hover:bg-white/20 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={album.artworkUrl}
            alt={album.title}
            className="max-w-[min(88vw,540px)] max-h-[82vh] rounded-2xl shadow-2xl object-contain"
          />
        </div>
      )}
    </div>
  );
}
