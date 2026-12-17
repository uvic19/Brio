import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, Dumbbell, Moon, MoreVertical, Pause, Play, Plus, SkipBack, SkipForward, Sparkles, Volume2 } from 'lucide-react';
import { getRuntimePlatform } from '../services/nativeBridge';
import { formatTime } from '../utils/formatTime';
import { TrackArtwork } from './TrackArtwork';
import { VolumeControl } from './VolumeControl';

export function ClassicPlayer({
  track,
  activePillLabel,
  isSmartRotationActive,
  positionSec,
  isPlaying,
  isInLibrary,
  isSpotlit,
  crossfadeEnabled,
  sleepTimerMin,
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
  onSnooze,
  onToggleCrossfade,
  onCycleSleepTimer,
}) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const isWeb = getRuntimePlatform() === 'web';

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

        <div className="relative">
          <button
            type="button"
            onClick={() => setIsMenuOpen((prev) => !prev)}
            aria-label="More playback options"
            className="w-10 h-10 rounded-full bg-white/8 border border-white/14 text-[var(--text)] grid place-items-center cursor-pointer hover:bg-white/12"
          >
            <MoreVertical className="w-5 h-5" />
          </button>

          <AnimatePresence>
            {isMenuOpen && (
              <motion.div
                initial={{ opacity: 0, scale: 0.94, y: -6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.94, y: -6 }}
                transition={{ duration: 0.16, ease: [0.32, 0.72, 0, 1] }}
                className="menu-popover absolute right-0 top-12 w-56 rounded-2xl py-1 divide-y divide-white/[0.07] z-20 origin-top-right"
              >
                <button
                  type="button"
                  disabled={isWeb}
                  onClick={onToggleCrossfade}
                  title={isWeb ? 'Available in Electron & Android APK' : 'Toggle Crossfade'}
                  className={`w-full flex items-center justify-between text-xs px-4 py-3 transition-colors ${
                    isWeb ? 'opacity-55 cursor-not-allowed' : 'hover:bg-white/[0.06] cursor-pointer'
                  }`}
                >
                  <span className="flex items-center gap-2.5 text-[var(--text)]">
                    <Volume2 className="w-4 h-4 text-[var(--accent)]" />
                    Crossfade (3s)
                  </span>
                  <span className="font-mono-num text-[11px] font-semibold text-[var(--accent)]">
                    {isWeb ? 'APP ONLY' : crossfadeEnabled ? 'ON' : 'OFF'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onCycleSleepTimer}
                  className="w-full flex items-center justify-between text-xs px-4 py-3 hover:bg-white/[0.06] cursor-pointer transition-colors"
                >
                  <span className="flex items-center gap-2.5 text-[var(--text)]">
                    <Moon className="w-4 h-4 text-[var(--accent)]" />
                    Sleep Timer
                  </span>
                  <span className="font-mono-num text-[11px] font-semibold text-[var(--accent)]">
                    {sleepTimerMin > 0 ? `${sleepTimerMin}m` : 'OFF'}
                  </span>
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <div className="flex-1 min-h-0 flex items-center justify-center">
        <TrackArtwork
          videoId={track.videoId}
          src={track.artworkUrl}
          alt={track.title}
          width={296}
          height={296}
          className="w-[256px] h-[256px] sm:w-[296px] sm:h-[296px] rounded-3xl object-cover border border-white/15 bg-white/5"
        />
      </div>

      <div className="w-full max-w-xl mx-auto space-y-5 pb-2 shrink-0">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight truncate">{track.title}</h1>
            <p className="text-sm text-[var(--text-dim)] truncate mt-0.5">{track.artist}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!isInLibrary && (
              <button
                type="button"
                onClick={() => onAddTrack?.(track)}
                className="skin-pill inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] cursor-pointer hover:opacity-90"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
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
            <button
              type="button"
              onClick={onSnooze}
              title="Snooze (30d)"
              aria-label="Snooze 30 days"
              className="w-10 h-10 rounded-full bg-white/6 border border-white/14 text-[var(--text-dim)] hover:text-[var(--text)] grid place-items-center cursor-pointer"
            >
              <Moon className="w-4 h-4" />
            </button>
          </div>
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

        <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-4">
          <div className="hidden sm:block" aria-hidden="true" />

          <div className="flex items-center justify-center gap-6">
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

          <div className="flex justify-center sm:justify-end">
            <VolumeControl volume={volume} onChangeVolume={onChangeVolume} />
          </div>
        </div>
      </div>
    </section>
  );
}
