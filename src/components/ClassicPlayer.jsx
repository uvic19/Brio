import { useState } from 'react';
import { motion } from 'framer-motion';
import { ChevronDown, Disc3, Dumbbell, MicVocal, MoreVertical, Pause, Play, Plus, SkipBack, SkipForward, Sparkles, Video } from 'lucide-react';
import { getRuntimePlatform } from '../services/nativeBridge';
import { formatTime } from '../utils/formatTime';
import { PlaybackOptionsMenu } from './PlaybackOptionsMenu';
import { PlayerIconButton } from './PlayerIconButton';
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
  videoPlayerRef,
  onPositionChange,
  onPlayingChange,
  onVideoEnded,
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
          {!isVideoMode && (
            <>
              <p className="font-mono-num text-[10px] uppercase tracking-[0.14em] text-[var(--text-faint)]">
                Playing From
              </p>
              <p className="text-xs font-semibold text-[var(--text)] capitalize">
                {activePillLabel} • {isSmartRotationActive ? 'Smart Rotation' : 'Shuffle'}
              </p>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          {canToggleVideo && (
            <button
              type="button"
              onClick={() => {
                setIsMenuOpen(false);
                onToggleVideoMode();
              }}
              aria-label={isVideoMode ? 'Switch to audio mode' : 'Switch to video mode'}
              title={isVideoMode ? 'Audio Mode' : 'Video Mode'}
              className="w-10 h-10 rounded-full bg-white/8 border border-white/14 text-[var(--text)] grid place-items-center cursor-pointer hover:bg-white/12"
            >
              {isVideoMode ? <Disc3 className="w-5 h-5" /> : <Video className="w-5 h-5" />}
            </button>
          )}
          {!isVideoMode && (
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
          )}
        </div>
      </div>

      <div className="flex-1 min-h-0 flex items-center justify-center">
        {isVideoMode && canToggleVideo ? (
          <VideoModeSurface
            track={track}
            positionSec={positionSec}
            isPlaying={isPlaying}
            volume={volume}
            onSeek={onSeek}
            onTogglePlay={onTogglePlay}
            onPrev={onPrev}
            onNext={onNext}
            onChangeVolume={onChangeVolume}
            videoPlayerRef={videoPlayerRef}
            onPositionChange={onPositionChange}
            onPlayingChange={onPlayingChange}
            onEnded={onVideoEnded}
          />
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

      <div className={`w-full ${isVideoMode ? 'max-w-4xl' : 'max-w-3xl'} mx-auto pb-2 shrink-0`}>
        <div className="min-w-0 text-center mb-5">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight truncate">{track.title}</h1>
          <p className="text-sm text-[var(--text-dim)] truncate mt-0.5">{track.artist}</p>
        </div>

        {!isVideoMode && (
          <>
            <div className="space-y-1.5 mb-5">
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

            <div className="grid grid-cols-2 items-center gap-y-4 sm:flex sm:justify-center sm:gap-2">
              <div className="flex items-center justify-start gap-1 sm:contents">
                {!isInLibrary && (
                  <PlayerIconButton label="Add track to library" onClick={() => onAddTrack?.(track)}>
                    <Plus className="w-4 h-4" />
                  </PlayerIconButton>
                )}
                <PlayerIconButton
                  label="Toggle Gym"
                  title="Toggle Gym"
                  pressed={Boolean(track.isGym)}
                  onClick={() => onToggleGym?.(track.videoId)}
                >
                  <Dumbbell className="w-4 h-4" />
                </PlayerIconButton>
                <PlayerIconButton
                  label="Spotlight 14 days"
                  title="Spotlight (14d)"
                  pressed={isSpotlit}
                  onClick={onToggleSpotlight}
                >
                  <Sparkles className="w-4 h-4" />
                </PlayerIconButton>
              </div>

              <div className="col-span-2 flex items-center justify-center gap-2 sm:contents">
                <PlayerIconButton label="Open Live Lyrics" title="Live Lyrics" onClick={onOpenLyrics}>
                  <MicVocal className="w-5 h-5" />
                </PlayerIconButton>
                <PlayerIconButton label="Previous track" onClick={onPrev}>
                  <SkipBack className="w-6 h-6" />
                </PlayerIconButton>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.92 }}
                  onClick={onTogglePlay}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  className="w-16 h-16 rounded-full bg-[var(--accent)] text-[#070709] grid place-items-center cursor-pointer hover:opacity-90 transition-opacity"
                >
                  {isPlaying ? <Pause className="w-7 h-7" /> : <Play className="w-7 h-7 ml-0.5" />}
                </motion.button>

                <PlayerIconButton label="Next track" onClick={onNext}>
                  <SkipForward className="w-6 h-6" />
                </PlayerIconButton>
              </div>

              <div className="col-start-2 row-start-1 flex justify-end sm:contents">
                <VolumeControl volume={volume} onChangeVolume={onChangeVolume} />
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
