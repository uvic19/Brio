import { useEffect, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Play, Radio, Shuffle, UserCheck, UserPlus } from 'lucide-react';
import { fetchYtmArtist, getRuntimePlatform, searchRemoteTracks, toggleYtmSubscribe } from '../services/nativeBridge';
import { formatTime } from '../utils/formatTime';
import { PlayingBars } from './PlayingBars';
import { HorizontalCardShelf } from './ShelfPrimitives';
import { ErrorBanner, LibrarySkeleton } from './StatusViews';
import { TrackArtwork } from './TrackArtwork';

export function ArtistPage({
  browseId,
  activeTrackId = null,
  isPlaying = false,
  isHidden = false,
  youtubeSessionConnected = false,
  onBack,
  onPlayTrack,
  onPlayQueue,
  onOpenItem,
  onOpenArtist,
  onToggleHideArtist,
  onContextMenu,
}) {
  const [artist, setArtist] = useState(null);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [subscribed, setSubscribed] = useState(false);
  const [subBusy, setSubBusy] = useState(false);
  const [showAllSongs, setShowAllSongs] = useState(false);
  const [extraSongs, setExtraSongs] = useState([]);
  const [isLoadingAllSongs, setIsLoadingAllSongs] = useState(false);

  useEffect(() => {
    setShowAllSongs(false);
    setExtraSongs([]);
  }, [browseId]);

  const loadArtist = () => {
    if (!browseId) return;
    setStatus('loading');
    setError('');
    fetchYtmArtist({ browseId })
      .then((data) => {
        setArtist(data);
        setSubscribed(Boolean(data?.subscribed));
        setStatus('ready');
      })
      .catch((err) => {
        setError(err?.message || 'Could not load artist page.');
        setStatus('error');
      });
  };

  useEffect(() => {
    loadArtist();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [browseId]);

  const topSongsShelf = artist?.shelves?.find((s) => s.type === 'songs') || null;
  const topSongs = topSongsShelf?.items || [];
  const cardShelves = artist?.shelves?.filter((s) => s !== topSongsShelf) || [];
  const canSubscribe = getRuntimePlatform() === 'electron' && youtubeSessionConnected && artist?.channelId;

  const handleToggleSubscribe = async () => {
    if (!canSubscribe || subBusy) return;
    setSubBusy(true);
    try {
      const next = !subscribed;
      await toggleYtmSubscribe(artist.channelId, next);
      setSubscribed(next);
    } catch {
      // Keep previous subscription state on error
    } finally {
      setSubBusy(false);
    }
  };

  if (status === 'loading') {
    return (
      <div className="space-y-6">
        <button
          type="button"
          onClick={onBack}
          className="w-9 h-9 rounded-full bg-white/6 border border-white/14 grid place-items-center text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer"
          aria-label="Back"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <LibrarySkeleton />
      </div>
    );
  }

  if (status === 'error' || !artist) {
    return (
      <div className="space-y-6">
        <button
          type="button"
          onClick={onBack}
          className="w-9 h-9 rounded-full bg-white/6 border border-white/14 grid place-items-center text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer"
          aria-label="Back"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <ErrorBanner message={error || 'Artist unavailable.'} onRetry={loadArtist} />
      </div>
    );
  }

  return (
    <div className="w-full space-y-8 pb-10">
      <div className="relative rounded-2xl overflow-hidden border border-white/[0.08] min-h-[220px] sm:min-h-[300px] flex flex-col justify-between p-5 sm:p-8 bg-white/[0.04]">
        {artist.bannerUrl && (
          <img
            src={artist.bannerUrl}
            alt={artist.name}
            className="absolute inset-0 w-full h-full object-cover object-top"
          />
        )}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(7,7,9,0.35) 0%, rgba(7,7,9,0.55) 45%, rgba(7,7,9,0.95) 100%)',
          }}
        />

        <div className="relative z-10 flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="w-9 h-9 rounded-full bg-black/45 backdrop-blur-md border border-white/15 grid place-items-center text-white hover:bg-black/65 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
        </div>

        <div className="relative z-10 space-y-2 mt-12">
          <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white">
            {artist.name}
          </h1>
          {artist.subscribers && (
            <p className="text-xs sm:text-sm text-[var(--text-dim)] font-mono-num">
              {artist.subscribers}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {topSongs.length > 0 && (
          <>
            <button
              type="button"
              onClick={() => onPlayQueue?.(topSongs, 0)}
              className="skin-pill inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[var(--accent)] text-[#070709] hover:opacity-90 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Play
            </button>
            <button
              type="button"
              onClick={() => {
                const shuffled = [...topSongs].sort(() => Math.random() - 0.5);
                onPlayQueue?.(shuffled, 0);
              }}
              className="skin-pill inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-white/[0.06] border border-white/12 text-[var(--text)] hover:bg-white/12 cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5" />
              Shuffle
            </button>
            <button
              type="button"
              onClick={() => onPlayTrack?.(topSongs[0])}
              className="skin-pill inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-white/[0.06] border border-white/12 text-[var(--text)] hover:bg-white/12 cursor-pointer"
            >
              <Radio className="w-3.5 h-3.5" />
              Radio
            </button>
          </>
        )}

        {canSubscribe && (
          <button
            type="button"
            disabled={subBusy}
            onClick={handleToggleSubscribe}
            className={`skin-pill inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border cursor-pointer ${
              subscribed
                ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]'
                : 'bg-white/[0.06] border-white/12 text-[var(--text)] hover:bg-white/12'
            }`}
          >
            {subscribed ? <UserCheck className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
            {subscribed ? 'Subscribed' : 'Subscribe'}
          </button>
        )}

        {onToggleHideArtist && (
          <button
            type="button"
            onClick={() => onToggleHideArtist(artist.id, artist.name)}
            className={`skin-pill inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border cursor-pointer ${
              isHidden
                ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]'
                : 'bg-white/[0.06] border-white/12 text-[var(--text-dim)] hover:text-[var(--text)]'
            }`}
          >
            {isHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            {isHidden ? 'Unhide Artist' : 'Hide Artist'}
          </button>
        )}
      </div>

      {topSongs.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="type-heading">
              {topSongsShelf?.title || 'Songs'}
            </h2>
            <button
              type="button"
              onClick={async () => {
                if (showAllSongs) {
                  setShowAllSongs(false);
                  return;
                }
                setShowAllSongs(true);
                if (extraSongs.length === 0 && artist?.name) {
                  setIsLoadingAllSongs(true);
                  try {
                    const hits = await searchRemoteTracks(artist.name, 50);
                    const artistLower = artist.name.toLowerCase();
                    const seen = new Set(topSongs.map((t) => t.videoId));
                    const filtered = (hits || []).filter(
                      (t) =>
                        t?.videoId &&
                        !seen.has(t.videoId) &&
                        String(t.artist || '').toLowerCase().includes(artistLower),
                    );
                    setExtraSongs(filtered);
                  } catch {
                    // Keep topSongs visible
                  } finally {
                    setIsLoadingAllSongs(false);
                  }
                }
              }}
              disabled={isLoadingAllSongs}
              className="skin-pill px-3.5 py-1.5 text-xs font-medium bg-white/[0.06] border border-white/12 text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer disabled:opacity-60"
            >
              {isLoadingAllSongs ? 'Loading...' : showAllSongs ? 'Show Top 10' : 'Show All Songs'}
            </button>
          </div>
          <div className="divide-y divide-white/[0.06]">
            {(() => {
              const displayedSongs = showAllSongs ? [...topSongs, ...extraSongs] : topSongs.slice(0, 10);
              return displayedSongs.map((track, idx) => {
              const isCurrent = Boolean(activeTrackId && track.videoId === activeTrackId);
              return (
                <button
                  key={`${track.videoId}-${idx}`}
                  type="button"
                  onClick={() => onPlayQueue?.(displayedSongs, idx)}
                  className={`w-full py-2.5 px-2.5 rounded-xl flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                    isCurrent ? 'bg-[var(--accent-soft)]' : 'hover:bg-white/[0.04]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono-num text-xs text-[var(--text-faint)] w-5 text-center shrink-0">
                      {idx + 1}
                    </span>
                    <TrackArtwork
                      videoId={track.videoId}
                      src={track.artworkUrl}
                      alt={track.title}
                      width={44}
                      height={44}
                      className="w-10 h-10 rounded-[var(--radius-art)] object-cover shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="text-sm font-medium truncate">{track.title}</p>
                        {isCurrent && isPlaying && <PlayingBars />}
                      </div>
                      <p className="text-xs text-[var(--text-dim)] truncate">{track.artist}</p>
                    </div>
                  </div>
                  {track.durationSec > 0 && (
                    <span className="font-mono-num text-xs text-[var(--text-faint)] shrink-0">
                      {formatTime(track.durationSec)}
                    </span>
                  )}
                </button>
              );
            });
            })()}
          </div>
        </section>
      )}

      {cardShelves.map((shelf) => (
        <HorizontalCardShelf
          key={shelf.id}
          title={shelf.title}
          strapline={shelf.strapline}
          items={shelf.items}
          activeTrackId={activeTrackId}
          isPlaying={isPlaying}
          onOpenItem={onOpenItem}
          onOpenArtist={onOpenArtist}
          onContextMenu={onContextMenu}
        />
      ))}
    </div>
  );
}
