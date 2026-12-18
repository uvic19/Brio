import { useState } from 'react';
import { motion } from 'framer-motion';
import { ChevronDown, Disc3, Dumbbell, MicVocal, MoreVertical, Pause, Play, Plus, SkipBack, SkipForward, Sparkles, Video } from 'lucide-react';
import { getRuntimePlatform } from '../services/nativeBridge';
import { formatTime } from '../utils/formatTime';
import { PlaybackOptionsMenu } from './PlaybackOptionsMenu';
import { TrackArtwork } from './TrackArtwork';
import { VolumeControl } from './VolumeControl';
import { VideoModeSurface } from './VideoModeSurface';

export function ClassicPlayer({
  track,
  activePillLabel,
  isSmartRotationActive,
  positionSec,
  isPlaying,
  isInLibrary,
  isSpotlit,
  crossfadeEnabled,
  featureSettings,
  pinnedMenuActions,
  isVideoMode,
  volume,
  onChangeVolume,
  onAddTrack,
  onSeek,
  onBack,
  onTogglePlay,
  onPrev,
  onNext,
  onToggleSpotlight,
  onToggleGym,
  onToggleCrossfade,
  onToggleFeature,
  onOpenLyrics,
  onOpenEditFeatures,
  onToggleVideoMode,
}) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const canToggleVideo = getRuntimePlatform() !== 'capacitor';

  return (
    <section className="h-[100dvh] overflow-hidden w-full px-5 sm:px-8 lg:px-12 py-5 flex flex-col justify-between relative">
      <div className="w-full flex items-center justify-between gap-3 relative shrink-0">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to library"
          className="w-10 h-10 rounded-full bg-white/8 border border-white/14 text-[var(--text)] grid place-items-center cursor-pointer hover:bg-white/12"
        >
          <ChevronDown className="w-5 h-5" />
        </button>

        <div className="text-center">
          <p className="font-mono-num text-[10px] uppercase tracking-[0.14em] text-[var(--text-faint)]">
            Playing From
          </p>
          <p className="text-xs font-semibold text-[var(--text)] capitalize">
            {activePillLabel} • {isSmartRotationActive ? 'Smart Rotation' : 'Shuffle'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {canToggleVideo && (
            <button
              type="button"
              onClick={onToggleVideoMode}
              aria-label={isVideoMode ? 'Switch to audio mode' : 'Switch to video mode'}
              title={isVideoMode ? 'Audio Mode' : 'Video Mode'}
              className="w-10 h-10 rounded-full bg-white/8 border border-white/14 text-[var(--text)] grid place-items-center cursor-pointer hover:bg-white/12"
            >
              {isVideoMode ? <Disc3 className="w-5 h-5" /> : <Video className="w-5 h-5" />}
            </button>
          )}
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsMenuOpen((prev) => !prev)}
              aria-label="More playback options"
              className="w-10 h-10 rounded-full bg-white/8 border border-white/14 text-[var(--text)] grid place-items-center cursor-pointer hover:bg-white/12"
            >
              <MoreVertical className="w-5 h-5" />
            </button>
            <PlaybackOptionsMenu
              isOpen={isMenuOpen}
              pinnedFeatures={pinnedMenuActions}
              featureSettings={{ ...featureSettings, crossfadeEnabled }}
              onToggleFeature={(featureId) => {
                if (featureId === 'crossfadeEnabled') onToggleCrossfade();
                else onToggleFeature(featureId);
              }}
              onOpenEditFeatures={onOpenEditFeatures}
            />
          </div>
        </div>
      </div>

      <div className="flex-1 min-h-0 flex items-center justify-center">
        {isVideoMode && canToggleVideo ? (
          <VideoModeSurface track={track} />
        ) : (
          <TrackArtwork
            videoId={track.videoId}
            src={track.artworkUrl}
            alt={track.title}
            width={296}
            height={296}
            className="w-[256px] h-[256px] sm:w-[296px] sm:h-[296px] rounded-3xl object-cover border border-white/15 bg-white/5"
          />
        )}
      </div>

      <div className="w-full max-w-xl mx-auto space-y-5 pb-2 shrink-0">
        <div className="min-w-0 text-center">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight truncate">{track.title}</h1>
            <p className="text-sm text-[var(--text-dim)] truncate mt-0.5">{track.artist}</p>
        </div>

        <div className="space-y-1.5">
          <input
            type="range"
            min={0}
            max={track.durationSec}
            step="any"
            value={positionSec}
            onChange={(e) => onSeek(Number(e.target.value))}
            aria-label="Seek track"
            className="w-full accent-[var(--accent)] cursor-pointer"
          />
          <div className="flex justify-between font-mono-num text-xs text-[var(--text-dim)]">
            <span>{formatTime(positionSec)}</span>
            <span>{formatTime(track.durationSec)}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-[1fr_auto_1fr] items-center gap-y-4 sm:gap-4">
          <div className="flex items-center justify-start gap-2 sm:col-start-1 sm:row-start-1">
            {!isInLibrary && (
              <button
                type="button"
                onClick={() => onAddTrack?.(track)}
                aria-label="Add track to library"
                className="w-10 h-10 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)] grid place-items-center cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onToggleGym?.(track.videoId)}
              title="Toggle Gym"
              aria-label="Toggle Gym"
              className={`w-10 h-10 rounded-full border grid place-items-center cursor-pointer ${
                track.isGym
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent-border)]'
                  : 'bg-white/6 text-[var(--text-dim)] border-white/14 hover:text-[var(--text)]'
              }`}
            >
              <Dumbbell className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onToggleSpotlight}
              title="Spotlight (14d)"
              aria-label="Spotlight 14 days"
              className={`w-10 h-10 rounded-full border grid place-items-center cursor-pointer ${
                isSpotlit
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent-border)]'
                  : 'bg-white/6 text-[var(--text-dim)] border-white/14 hover:text-[var(--text)]'
              }`}
            >
              <Sparkles className="w-4 h-4" />
            </button>
          </div>

          <div className="col-span-2 sm:col-span-1 sm:col-start-2 sm:row-start-1 relative flex items-center justify-center gap-5">
            <button
              type="button"
              onClick={onOpenLyrics}
              aria-label="Open Live Lyrics"
              title="Live Lyrics"
              className="absolute left-[calc(50%_-_148px)] sm:left-[-52px] top-1/2 -translate-y-1/2 w-10 h-10 rounded-full text-[var(--text-dim)] hover:text-[var(--accent)] hover:bg-white/10 grid place-items-center cursor-pointer"
            >
              <MicVocal className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={onPrev}
              aria-label="Previous track"
              className="w-11 h-11 rounded-full text-[var(--text)] hover:bg-white/10 grid place-items-center cursor-pointer"
            >
              <SkipBack className="w-6 h-6" />
            </button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="w-16 h-16 rounded-full bg-[var(--accent)] text-[#070709] grid place-items-center cursor-pointer hover:opacity-90 transition-opacity"
            >
              {isPlaying ? <Pause className="w-7 h-7" /> : <Play className="w-7 h-7 ml-0.5" />}
            </motion.button>

            <button
              type="button"
              onClick={onNext}
              aria-label="Next track"
              className="w-11 h-11 rounded-full text-[var(--text)] hover:bg-white/10 grid place-items-center cursor-pointer"
            >
              <SkipForward className="w-6 h-6" />
            </button>
          </div>

          <div className="flex justify-end sm:col-start-3 sm:row-start-1">
            <VolumeControl volume={volume} onChangeVolume={onChangeVolume} />
          </div>
        </div>
      </div>
    </section>
  );
}
