import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, Dumbbell, Moon, MoreVertical, Pause, Play, Plus, SkipBack, SkipForward, Sparkles, Volume2 } from 'lucide-react';
import { getRuntimePlatform } from '../services/nativeBridge';
import { formatTime } from '../utils/formatTime';
import { playScratchTick, unlockScratchAudio } from '../utils/scratchAudio';
import { TrackArtwork } from './TrackArtwork';
import { VolumeControl } from './VolumeControl';

const RING_RADIUS = 148;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const ROTATIONS_PER_TRACK = 2;

export function TurntablePlayer({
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
  onScrubStart,
  onScrubEnd,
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
  const discRef = useRef(null);
  const scrubRotateRef = useRef(null);
  const progressCircleRef = useRef(null);
  const timeTextRef = useRef(null);
  const dragAngleRef = useRef(null);
  const centerRef = useRef({ x: 0, y: 0 });
  const positionRef = useRef(positionSec);
  const scrubDegRef = useRef(0);
  const callbacksRef = useRef({ onSeek, onScrubStart, onScrubEnd, durationSec: track.durationSec });
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const isWeb = getRuntimePlatform() === 'web';

  callbacksRef.current = { onSeek, onScrubStart, onScrubEnd, durationSec: track.durationSec };
  if (dragAngleRef.current === null) {
    positionRef.current = positionSec;
  }

  const progress = track.durationSec > 0 ? Math.min(1, positionSec / track.durationSec) : 0;
  const dashOffset = RING_CIRCUMFERENCE * (1 - progress);
  const isNeedleOnDisc = isPlaying;

  useEffect(() => {
    const disc = discRef.current;
    if (!disc) return undefined;

    const getAngle = (clientX, clientY) =>
      Math.atan2(clientY - centerRef.current.y, clientX - centerRef.current.x);

    const applyVisuals = (nextSec, nextDeg) => {
      if (scrubRotateRef.current) {
        scrubRotateRef.current.style.transform = `rotate(${nextDeg}deg)`;
      }
      if (progressCircleRef.current) {
        const dur = callbacksRef.current.durationSec || 0;
        const nextProgress = dur > 0 ? Math.min(1, nextSec / dur) : 0;
        progressCircleRef.current.style.strokeDashoffset = `${RING_CIRCUMFERENCE * (1 - nextProgress)}`;
      }
      if (timeTextRef.current) {
        timeTextRef.current.textContent = `${formatTime(nextSec)} / ${formatTime(callbacksRef.current.durationSec)}`;
      }
    };

    const startDrag = (clientX, clientY) => {
      const rect = disc.getBoundingClientRect();
      centerRef.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      dragAngleRef.current = getAngle(clientX, clientY);
      unlockScratchAudio();
      setIsScrubbing(true);
      callbacksRef.current.onScrubStart?.();
    };

    const moveDrag = (clientX, clientY) => {
      if (dragAngleRef.current === null) return;
      const currentAngle = getAngle(clientX, clientY);
      let deltaRad = currentAngle - dragAngleRef.current;
      if (deltaRad > Math.PI) deltaRad -= 2 * Math.PI;
      if (deltaRad < -Math.PI) deltaRad += 2 * Math.PI;
      dragAngleRef.current = currentAngle;

      const dur = callbacksRef.current.durationSec || 0;
      const secondsPerRotation = Math.max(2, dur / ROTATIONS_PER_TRACK);
      const deltaSec = (deltaRad / (2 * Math.PI)) * secondsPerRotation;
      const nextSec = Math.max(0, Math.min(dur, positionRef.current + deltaSec));
      const actualDeltaSec = nextSec - positionRef.current;
      if (actualDeltaSec === 0) return;

      const actualDeltaDeg = (actualDeltaSec / secondsPerRotation) * 360;
      scrubDegRef.current += actualDeltaDeg;
      positionRef.current = nextSec;
      playScratchTick(deltaRad);
      applyVisuals(nextSec, scrubDegRef.current);
    };

    const endDrag = () => {
      if (dragAngleRef.current === null) return;
      dragAngleRef.current = null;
      setIsScrubbing(false);
      if (progressCircleRef.current) {
        progressCircleRef.current.style.strokeDashoffset = '';
      }
      if (callbacksRef.current.onScrubEnd) {
        callbacksRef.current.onScrubEnd(positionRef.current);
      } else {
        callbacksRef.current.onSeek(positionRef.current, true);
      }
    };

    const onTouchStart = (e) => {
      if (e.touches.length !== 1) return;
      e.preventDefault();
      startDrag(e.touches[0].clientX, e.touches[0].clientY);
    };
    const onTouchMove = (e) => {
      if (dragAngleRef.current === null || e.touches.length !== 1) return;
      e.preventDefault();
      moveDrag(e.touches[0].clientX, e.touches[0].clientY);
    };
    const onTouchEnd = () => endDrag();

    const onMouseDown = (e) => {
      e.preventDefault();
      startDrag(e.clientX, e.clientY);
    };
    const onMouseMove = (e) => moveDrag(e.clientX, e.clientY);
    const onMouseUp = () => endDrag();

    disc.addEventListener('touchstart', onTouchStart, { passive: false });
    disc.addEventListener('touchmove', onTouchMove, { passive: false });
    disc.addEventListener('touchend', onTouchEnd);
    disc.addEventListener('touchcancel', onTouchEnd);
    disc.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);

    return () => {
      disc.removeEventListener('touchstart', onTouchStart);
      disc.removeEventListener('touchmove', onTouchMove);
      disc.removeEventListener('touchend', onTouchEnd);
      disc.removeEventListener('touchcancel', onTouchEnd);
      disc.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, []);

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

      <div className="flex-1 min-h-0 flex flex-col items-center justify-center relative">
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute w-56 h-56 sm:w-72 sm:h-72 rounded-full bg-[var(--accent)]/15 blur-3xl transition-opacity duration-500 ${
            isPlaying ? 'opacity-100' : 'opacity-40'
          }`}
        />
        <div
          ref={discRef}
          title="Hold & rotate CD to scrub"
          className="relative w-[264px] h-[264px] sm:w-[316px] sm:h-[316px] grid place-items-center select-none touch-none cursor-grab active:cursor-grabbing"
        >
          <svg className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none" viewBox="0 0 320 320">
            <circle cx="160" cy="160" r={RING_RADIUS} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="4.5" />
            <circle
              ref={progressCircleRef}
              cx="160"
              cy="160"
              r={RING_RADIUS}
              fill="none"
              stroke="var(--accent)"
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={dashOffset}
              style={{ willChange: 'stroke-dashoffset' }}
            />
          </svg>

          <div ref={scrubRotateRef} className="will-change-transform">
            <div
              className={`cd-disc relative w-[232px] h-[232px] sm:w-[268px] sm:h-[268px] rounded-full grid place-items-center animate-cd-spin ${
                !isPlaying || isScrubbing ? 'animate-cd-paused' : ''
              }`}
            >
              <div className="w-[114px] h-[114px] sm:w-[132px] sm:h-[132px] rounded-full overflow-hidden border-2 border-[#070709]/85 bg-gradient-to-br from-[var(--accent)] to-white/20 grid place-items-center">
                <TrackArtwork
                  videoId={track.videoId}
                  src={track.artworkUrl}
                  alt={track.title}
                  width={132}
                  height={132}
                  className="w-full h-full object-cover pointer-events-none"
                />
              </div>
              <div className="absolute w-7 h-7 rounded-full bg-[#070709] border-2 border-white/25 pointer-events-none" />
            </div>
          </div>

          {/* Turntable Tonearm / Stylus Pin: drops onto disc when playing, lifts when paused */}
          <div
            aria-hidden="true"
            style={{
              transformOrigin: '18px 18px',
              transform: `rotate(${isNeedleOnDisc ? 22 : -10}deg)`,
            }}
            className="pointer-events-none absolute -top-1 -right-1 sm:top-0 sm:right-0 w-9 h-44 sm:h-52 transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform z-10"
          >
            <div className="w-9 h-9 rounded-full bg-[#16161b] border border-white/25 shadow-lg grid place-items-center">
              <div className="w-3.5 h-3.5 rounded-full bg-white/30 border border-white/40" />
            </div>
            <div className="w-1 h-28 sm:h-32 mx-auto -mt-1 rounded-full bg-gradient-to-b from-white/55 via-white/35 to-white/50 shadow" />
            <div className="w-3.5 h-6 mx-auto -mt-0.5 rounded-sm bg-[#1a1a20] border border-white/25 flex flex-col items-center justify-end pb-1">
              <span
                className={`w-1.5 h-1.5 rounded-full transition-colors duration-200 ${
                  isNeedleOnDisc ? 'bg-[var(--accent)] shadow-[0_0_8px_var(--accent)]' : 'bg-white/35'
                }`}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="w-full max-w-xl mx-auto space-y-5 pb-2 shrink-0">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight truncate">{track.title}</h1>
            <p className="text-sm text-[var(--text-dim)] truncate mt-0.5">{track.artist}</p>
            <p ref={timeTextRef} className="font-mono-num text-xs text-[var(--text-faint)] mt-1">
              {formatTime(positionSec)} / {formatTime(track.durationSec)}
            </p>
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
            <div className="w-full max-w-[260px] sm:w-auto px-3.5 py-2 sm:p-0 rounded-full bg-white/[0.05] border border-white/[0.08] sm:bg-transparent sm:border-0">
              <VolumeControl volume={volume} onChangeVolume={onChangeVolume} className="w-full" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
