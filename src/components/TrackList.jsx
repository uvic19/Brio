import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowUpDown, Dumbbell, ListPlus, Play, Search, Sparkles, Trash2 } from 'lucide-react';
import { formatTime } from '../utils/formatTime';
import { createLongPressHandlers } from '../utils/longPress';
import { ArtistLinks } from './ArtistLinks';
import { PlayingBars } from './PlayingBars';
import { TrackArtwork } from './TrackArtwork';

const PAGE_SIZE = 60;

const SORT_OPTIONS = [
  { id: 'default', label: 'Default' },
  { id: 'recent', label: 'Recently Added' },
  { id: 'title', label: 'Title (A–Z)' },
  { id: 'artist', label: 'Artist (A–Z)' },
  { id: 'plays', label: 'Most Played' },
  { id: 'duration', label: 'Duration' },
];

export function TrackList({
  tracks,
  activeTrackId,
  isPlaying = false,
  queuedIds,
  sortBy,
  onChangeSort,
  onSelectTrack,
  onQueueNext,
  onRemoveTrack,
  onToggleGym,
  onOpenArtist,
  onTrackContextMenu,
}) {
  const [touchStartX, setTouchStartX] = useState(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState(null);
  const [listFilter, setListFilter] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const sentinelRef = useRef(null);

  const filteredTracks = useMemo(() => {
    const q = listFilter.trim().toLowerCase();
    if (!q) return tracks;
    return tracks.filter(
      (t) =>
        t.title?.toLowerCase().includes(q) ||
        t.artist?.toLowerCase().includes(q) ||
        t.album?.toLowerCase().includes(q),
    );
  }, [listFilter, tracks]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [filteredTracks.length, sortBy]);

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) => Math.min(tracks.length, prev + PAGE_SIZE));
        }
      },
      { rootMargin: '300px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [tracks.length]);

  const handleTouchEnd = (track, endX) => {
    if (touchStartX === null) return;
    const deltaX = endX - touchStartX;
    setTouchStartX(null);
    if (deltaX < -60) onQueueNext(track);
  };

  const visibleTracks = filteredTracks.slice(0, visibleCount);

  return (
    <section className="space-y-3" aria-label="Library tracks">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="font-mono-num text-[11px] uppercase tracking-[0.12em] text-[var(--text-dim)]">
            Playlist Songs ({filteredTracks.length})
          </span>
          {tracks.length >= 12 && (
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--text-faint)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={listFilter}
                onChange={(e) => setListFilter(e.target.value)}
                placeholder="Find in list..."
                aria-label="Find in list"
                className="skin-pill bg-white/[0.04] border border-white/10 pl-8 pr-3 py-1 text-xs text-[var(--text)] placeholder:text-[var(--text-faint)] focus:outline-none focus:border-[var(--accent-border)] w-44 sm:w-56"
              />
            </div>
          )}
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <ArrowUpDown className="w-3.5 h-3.5 text-[var(--text-faint)] shrink-0" />
          {SORT_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangeSort(opt.id)}
              className={`skin-pill px-2.5 py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                sortBy === opt.id
                  ? 'bg-white/14 text-[var(--text)]'
                  : 'text-[var(--text-dim)] hover:text-[var(--text)]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="divide-y divide-white/[0.06]">
        {visibleTracks.map((track, idx) => {
          const isCurrent = track.videoId === activeTrackId;
          const isSpotlit = Boolean(track.spotlightUntil && track.spotlightUntil > Date.now());
          const longPress = createLongPressHandlers(track, onTrackContextMenu);
          return (
            <div
              key={track.videoId}
              draggable
              onDragStart={(e) => {
                e.dataTransfer?.setData('application/x-brio-track', JSON.stringify(track));
              }}
              onContextMenu={longPress.onContextMenu}
              onTouchStart={(e) => {
                setTouchStartX(e.changedTouches[0].clientX);
                longPress.onTouchStart?.(e);
              }}
              onTouchMove={longPress.onTouchMove}
              onTouchEnd={(e) => {
                longPress.onTouchEnd?.();
                handleTouchEnd(track, e.changedTouches[0].clientX);
              }}
              onTouchCancel={longPress.onTouchCancel}
              className={`group px-2 sm:px-3 py-2.5 rounded-[var(--radius-tile)] flex items-center gap-3 sm:gap-4 transition-colors ${
                isCurrent ? 'bg-[var(--accent-soft)]' : 'hover:bg-white/[0.04]'
              }`}
            >
              <span className="font-mono-num text-xs text-[var(--text-faint)] w-5 text-right hidden sm:flex items-center justify-end">
                {isCurrent ? <PlayingBars isPlaying={isPlaying} /> : idx + 1}
              </span>

              <button
                type="button"
                onClick={() => onSelectTrack(track)}
                className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
              >
                <div className="relative w-[46px] h-[46px] rounded-[var(--radius-art)] overflow-hidden shrink-0 bg-white/5">
                  <TrackArtwork
                    videoId={track.videoId}
                    src={track.artworkUrl}
                    alt={track.title}
                    width={46}
                    height={46}
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute inset-0 bg-black/55 grid place-items-center opacity-0 group-hover:opacity-100 transition-opacity">
                    <Play className="w-4 h-4 text-white ml-0.5" />
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className={`text-sm font-medium truncate ${isCurrent ? 'text-[var(--accent)]' : ''}`}>
                      {track.title}
                    </p>
                    {isSpotlit && <Sparkles className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />}
                    {track.isDeadLink && <AlertTriangle className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />}
                  </div>
                  <p className="text-xs text-[var(--text-dim)] truncate">
                    <ArtistLinks
                      artist={track.artist}
                      artistLinks={track.artistLinks}
                      onOpenArtist={onOpenArtist}
                    />
                  </p>
                </div>
              </button>

              <span className="font-mono-num text-xs text-[var(--text-dim)] hidden sm:inline">
                {formatTime(track.durationSec)}
              </span>

              {queuedIds?.has(track.videoId) && (
                <span className="font-mono-num text-[10px] px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] shrink-0">
                  Queued
                </span>
              )}

              {confirmRemoveId === track.videoId ? (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmRemoveId(null)}
                    className="skin-pill px-2.5 py-1 text-[11px] bg-white/8 text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onRemoveTrack?.(track);
                      setConfirmRemoveId(null);
                    }}
                    className="skin-pill px-2.5 py-1 text-[11px] font-semibold bg-[var(--accent)] text-[#070709] cursor-pointer hover:opacity-90"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-0.5 shrink-0">
                  {onToggleGym && (
                    <button
                      type="button"
                      onClick={() => onToggleGym(track.videoId)}
                      title={track.isGym ? 'Remove from Gym' : 'Add to Gym'}
                      aria-label={track.isGym ? `Remove ${track.title} from Gym` : `Add ${track.title} to Gym`}
                      className={`p-2 rounded-full hover:bg-white/8 cursor-pointer ${
                        track.isGym
                          ? 'text-[var(--accent)]'
                          : 'text-[var(--text-dim)] hover:text-[var(--accent)]'
                      }`}
                    >
                      <Dumbbell className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onQueueNext(track)}
                    title="Play Next (or Swipe Left)"
                    className={`p-2 rounded-full hover:bg-white/8 cursor-pointer ${
                      queuedIds?.has(track.videoId)
                        ? 'text-[var(--accent)]'
                        : 'text-[var(--text-dim)] hover:text-[var(--accent)]'
                    }`}
                  >
                    <ListPlus className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmRemoveId(track.videoId)}
                    title="Remove from library"
                    aria-label={`Remove ${track.title}`}
                    className="p-2 rounded-full text-[var(--text-dim)] hover:text-[var(--accent)] hover:bg-white/8 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {visibleCount < filteredTracks.length && (
        <div ref={sentinelRef} className="py-4 text-center">
          <button
            type="button"
            onClick={() => setVisibleCount((prev) => Math.min(filteredTracks.length, prev + PAGE_SIZE))}
            className="skin-pill px-4 py-1.5 text-xs bg-white/8 text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer"
          >
            Load more ({filteredTracks.length - visibleCount} remaining)
          </button>
        </div>
      )}

      <p className="font-mono-num text-[11px] text-[var(--text-faint)] pt-1">
        ← Swipe Left: Play Next &nbsp;|&nbsp; Long-press: More options
        {onToggleGym ? ' | Tap Dumbbell: Gym' : ''}
      </p>
    </section>
  );
}
