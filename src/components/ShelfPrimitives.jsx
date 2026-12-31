import { useRef } from 'react';
import { ChevronLeft, ChevronRight, Play, Plus, Check } from 'lucide-react';
import { createLongPressHandlers } from '../utils/longPress';
import { ArtistLinks } from './ArtistLinks';
import { PlayingBars } from './PlayingBars';
import { TrackArtwork } from './TrackArtwork';

export function ShelfHeader({
  title,
  strapline,
  onScrollLeft,
  onScrollRight,
  actions = [],
}) {
  return (
    <div className="flex items-end justify-between gap-3">
      <div className="min-w-0">
        {strapline && (
          <p className="text-[11px] uppercase tracking-[0.14em] text-[var(--text-faint)] font-semibold mb-0.5 truncate">
            {strapline}
          </p>
        )}
        <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight truncate">
          {title}
        </h2>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {actions.map((act) => (
          <button
            key={act.label}
            type="button"
            onClick={act.onClick}
            className="skin-pill inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white/[0.06] border border-white/12 text-[var(--text)] hover:bg-white/12 cursor-pointer transition-colors"
          >
            {act.icon}
            <span>{act.label}</span>
          </button>
        ))}

        {onScrollLeft && onScrollRight && (
          <div className="hidden sm:flex items-center gap-1 ml-1">
            <button
              type="button"
              onClick={onScrollLeft}
              aria-label={`Scroll ${title} left`}
              className="w-8 h-8 rounded-full bg-white/[0.05] border border-white/10 grid place-items-center text-[var(--text-dim)] hover:text-[var(--text)] hover:bg-white/12 cursor-pointer transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onScrollRight}
              aria-label={`Scroll ${title} right`}
              className="w-8 h-8 rounded-full bg-white/[0.05] border border-white/10 grid place-items-center text-[var(--text-dim)] hover:text-[var(--text)] hover:bg-white/12 cursor-pointer transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export function MediaCard({
  item,
  isCurrent = false,
  isPlaying = false,
  onOpenItem,
  onOpenArtist,
  onContextMenu,
  compact = false,
}) {
  const isArtist = item.kind === 'artist';
  const subtitle = item.subtitle || item.artist || '';

  return (
    <button
      type="button"
      onClick={() => onOpenItem?.(item)}
      {...(item.kind === 'song' ? createLongPressHandlers(item, onContextMenu) : {})}
      className={`skin-tile p-2.5 text-left group transition-colors cursor-pointer space-y-2 shrink-0 ${
        compact ? 'w-[148px] sm:w-[162px]' : 'w-[162px] sm:w-[180px]'
      } ${
        isCurrent
          ? 'bg-[var(--accent-soft)] border border-[var(--accent-border)]'
          : 'hover:bg-white/[0.06]'
      }`}
    >
      <div
        className={`relative aspect-square w-full overflow-hidden bg-white/[0.06] ${
          isArtist ? 'rounded-full' : 'rounded-xl'
        }`}
      >
        <TrackArtwork
          videoId={item.videoId}
          src={item.artworkUrl}
          alt={item.title}
          width={240}
          height={240}
          className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
        />
        {!isArtist && (
          <span className="w-9 h-9 rounded-full bg-[var(--accent)] text-[#070709] grid place-items-center shadow-lg absolute bottom-2 right-2 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
            <Play className="w-4 h-4 fill-current ml-0.5" />
          </span>
        )}
      </div>

      <div className={`min-w-0 ${isArtist ? 'text-center' : ''}`}>
        <div className="flex items-center justify-between gap-1.5">
          <p className="text-xs sm:text-sm font-medium truncate flex-1">{item.title}</p>
          {isCurrent && isPlaying && <PlayingBars />}
        </div>
        {subtitle && (
          <p className="text-[11px] text-[var(--text-dim)] truncate mt-0.5">
            {item.artistLinks?.some((a) => a.id) || item.artist ? (
              <ArtistLinks
                artist={item.artist || subtitle}
                artistLinks={item.artistLinks}
                onOpenArtist={onOpenArtist}
              />
            ) : (
              subtitle
            )}
          </p>
        )}
      </div>
    </button>
  );
}

export function HorizontalCardShelf({
  title,
  strapline,
  items = [],
  actions = [],
  activeTrackId = null,
  isPlaying = false,
  onOpenItem,
  onOpenArtist,
  onContextMenu,
  twoRows = false,
}) {
  const scrollerRef = useRef(null);

  if (!items.length) return null;

  const nudge = (dir) => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(320, el.clientWidth * 0.75), behavior: 'smooth' });
  };

  const columns = [];
  if (twoRows && items.length >= 6) {
    for (let i = 0; i < items.length; i += 2) {
      columns.push(items.slice(i, i + 2));
    }
  }

  return (
    <section className="space-y-3">
      <ShelfHeader
        title={title}
        strapline={strapline}
        actions={actions}
        onScrollLeft={() => nudge(-1)}
        onScrollRight={() => nudge(1)}
      />

      <div
        ref={scrollerRef}
        className="flex gap-3.5 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-1"
      >
        {columns.length > 0
          ? columns.map((col, idx) => (
              <div key={idx} className="flex flex-col gap-3 shrink-0 snap-start">
                {col.map((item, rIdx) => {
                  const key = item.videoId || item.browseId || `${idx}-${rIdx}`;
                  const isCurrent = Boolean(activeTrackId && item.videoId === activeTrackId);
                  return (
                    <MediaCard
                      key={key}
                      item={item}
                      compact
                      isCurrent={isCurrent}
                      isPlaying={isPlaying}
                      onOpenItem={onOpenItem}
                      onOpenArtist={onOpenArtist}
                      onContextMenu={onContextMenu}
                    />
                  );
                })}
              </div>
            ))
          : items.map((item, idx) => {
              const key = item.videoId || item.browseId || `${idx}`;
              const isCurrent = Boolean(activeTrackId && item.videoId === activeTrackId);
              return (
                <div key={key} className="snap-start shrink-0">
                  <MediaCard
                    item={item}
                    isCurrent={isCurrent}
                    isPlaying={isPlaying}
                    onOpenItem={onOpenItem}
                    onOpenArtist={onOpenArtist}
                    onContextMenu={onContextMenu}
                  />
                </div>
              );
            })}
      </div>
    </section>
  );
}

export function SongGridShelf({
  title,
  strapline,
  tracks = [],
  actions = [],
  rows = 4,
  activeTrackId = null,
  isPlaying = false,
  libraryIds = new Set(),
  onPlayTrack,
  onAddTrack,
  onOpenArtist,
  onContextMenu,
}) {
  const scrollerRef = useRef(null);
  if (!tracks.length) return null;

  const nudge = (dir) => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(340, el.clientWidth * 0.75), behavior: 'smooth' });
  };

  const columns = [];
  for (let i = 0; i < tracks.length; i += rows) {
    columns.push(tracks.slice(i, i + rows));
  }

  return (
    <section className="space-y-3">
      <ShelfHeader
        title={title}
        strapline={strapline}
        actions={actions}
        onScrollLeft={() => nudge(-1)}
        onScrollRight={() => nudge(1)}
      />

      <div
        ref={scrollerRef}
        className="flex gap-4 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-1"
      >
        {columns.map((col, colIdx) => (
          <div
            key={colIdx}
            className="w-[300px] sm:w-[348px] shrink-0 snap-start space-y-1.5"
          >
            {col.map((track, rowIdx) => {
              const id = track.videoId || track.id;
              const isCurrent = Boolean(activeTrackId && id === activeTrackId);
              const inLib = Boolean(id && libraryIds.has(id));
              return (
                <div
                  key={`${id || rowIdx}-${colIdx}`}
                  {...createLongPressHandlers(track, onContextMenu)}
                  className={`group flex items-center gap-2.5 p-2 rounded-xl transition-colors ${
                    isCurrent
                      ? 'bg-[var(--accent-soft)] border border-[var(--accent-border)]'
                      : 'hover:bg-white/[0.06] border border-transparent'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onPlayTrack?.(track)}
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <div className="relative w-11 h-11 rounded-[var(--radius-art)] overflow-hidden bg-white/[0.06] shrink-0">
                      <TrackArtwork
                        videoId={id}
                        src={track.artworkUrl}
                        alt={track.title}
                        width={64}
                        height={64}
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute inset-0 bg-black/45 grid place-items-center opacity-0 group-hover:opacity-100 transition-opacity">
                        <Play className="w-4 h-4 text-white fill-current" />
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="text-xs sm:text-sm font-medium truncate">{track.title}</p>
                        {isCurrent && isPlaying && <PlayingBars />}
                      </div>
                      <p className="text-[11px] text-[var(--text-dim)] truncate">
                        <ArtistLinks
                          artist={track.artist}
                          artistLinks={track.artistLinks}
                          onOpenArtist={onOpenArtist}
                        />
                      </p>
                    </div>
                  </button>

                  {onAddTrack && (
                    <button
                      type="button"
                      disabled={inLib}
                      onClick={() => onAddTrack(track)}
                      aria-label={inLib ? 'In Library' : `Add ${track.title} to Library`}
                      className="p-1.5 rounded-full text-[var(--text-dim)] hover:text-[var(--accent)] hover:bg-white/10 disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      {inLib ? <Check className="w-3.5 h-3.5 text-[var(--accent)]" /> : <Plus className="w-3.5 h-3.5" />}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}
