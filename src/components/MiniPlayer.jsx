import { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ChevronUp, Pause, Play, Plus, SkipBack, SkipForward } from 'lucide-react';
import { formatTime } from '../utils/formatTime';
import { ArtistLinks } from './ArtistLinks';
import { TrackArtwork } from './TrackArtwork';
import { VolumeControl } from './VolumeControl';

export function MiniPlayer({
  track,
  positionSec,
  isPlaying,
  isInLibrary,
  volume,
  onChangeVolume,
  onAddTrack,
  onSeek,
  onTogglePlay,
  onPrev,
  onNext,
  onExpand,
  onOpenArtist,
}) {
  const barRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);

  if (!track) return null;

  const progressPct = track.durationSec > 0 ? Math.min(100, (positionSec / track.durationSec) * 100) : 0;

  const seekFromPointer = (clientX) => {
    const rect = barRef.current?.getBoundingClientRect();
    if (!rect || !track.durationSec) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    onSeek?.(ratio * track.durationSec);
  };

  return (
    <div className="shrink-0 z-30 w-full liquid-glass rounded-none border-x-0 border-b-0">
      <div
        ref={barRef}
        role="slider"
        aria-label="Seek track progress"
        aria-valuemin={0}
        aria-valuemax={track.durationSec}
        aria-valuenow={Math.round(positionSec)}
        tabIndex={0}
        onPointerDown={(e) => {
          setIsDragging(true);
          e.currentTarget.setPointerCapture(e.pointerId);
          seekFromPointer(e.clientX);
        }}
        onPointerMove={(e) => {
          if (isDragging) seekFromPointer(e.clientX);
        }}
        onPointerUp={() => setIsDragging(false)}
        className="w-full h-2 -mt-1 flex items-center cursor-pointer group touch-none"
      >
        <div className="w-full h-[3px] group-hover:h-[5px] transition-[height] bg-white/10">
          <div className="h-full bg-[var(--accent)]" style={{ width: `${progressPct}%` }} />
        </div>
      </div>

      <div className="px-4 sm:px-6 lg:px-8 h-14 sm:h-[68px] flex items-center justify-between gap-3 sm:gap-4">
        <button
          type="button"
          onClick={onExpand}
          title="Open Play Page"
          className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer group"
        >
          <TrackArtwork
            videoId={track.videoId}
            src={track.artworkUrl}
            alt={track.title}
            width={46}
            height={46}
            className="w-10 h-10 sm:w-[46px] sm:h-[46px] rounded-[var(--radius-art)] object-cover shrink-0"
          />
          <div className="min-w-0 flex-1">
            <p className="type-body truncate group-hover:text-[var(--accent)] transition-colors">
              {track.title}
            </p>
            <p className="type-meta truncate">
              <span className="md:hidden">{track.artist}</span>
              <span className="hidden md:inline">
                <ArtistLinks
                  artist={track.artist}
                  artistLinks={track.artistLinks}
                  onOpenArtist={onOpenArtist}
                />
              </span>{' '}
              ·{' '}
              <span className="font-mono-num">
                {formatTime(positionSec)} / {formatTime(track.durationSec)}
              </span>
            </p>
          </div>
          <ChevronUp className="w-4 h-4 text-[var(--text-dim)] hidden sm:block shrink-0" />
        </button>

        <div className="flex items-center gap-2 shrink-0">
          {!isInLibrary && (
            <button
              type="button"
              onClick={() => onAddTrack?.(track)}
              className="skin-pill inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] cursor-pointer hover:opacity-90 mr-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Add</span>
            </button>
          )}
          <VolumeControl volume={volume} onChangeVolume={onChangeVolume} className="hidden md:flex mr-2" />
          <button
            type="button"
            onClick={onPrev}
            aria-label="Previous track"
            className="hidden sm:grid w-9 h-9 rounded-full text-[var(--text-dim)] hover:text-[var(--text)] hover:bg-white/8 place-items-center cursor-pointer"
          >
            <SkipBack className="w-4 h-4" />
          </button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-full grid place-items-center bg-[var(--accent)] text-[#070709] cursor-pointer hover:opacity-90 transition-opacity"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
          </motion.button>

          <button
            type="button"
            onClick={onNext}
            aria-label="Next track"
            className="w-9 h-9 rounded-full text-[var(--text-dim)] hover:text-[var(--text)] hover:bg-white/8 grid place-items-center cursor-pointer"
          >
            <SkipForward className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
