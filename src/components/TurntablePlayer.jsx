import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ChevronDown, Disc3, Dumbbell, MicVocal, MoreVertical, Pause, Play, Plus, SkipBack, SkipForward, Sparkles, Video } from 'lucide-react';
import { getRuntimePlatform } from '../services/nativeBridge';
import { formatTime } from '../utils/formatTime';
import { PlaybackOptionsMenu } from './PlaybackOptionsMenu';
import { TrackArtwork } from './TrackArtwork';
import { VolumeControl } from './VolumeControl';
import { VideoModeSurface } from './VideoModeSurface';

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
  featureSettings,
  pinnedMenuActions,
  isVideoMode,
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
  onToggleCrossfade,
  onToggleFeature,
  onOpenLyrics,
  onOpenEditFeatures,
  onToggleVideoMode,
}) {
  const discRef = useRef(null);
  const scrubRotateRef = useRef(null);
  const progressCircleRef = useRef(null);
  const dragAngleRef = useRef(null);
  const centerRef = useRef({ x: 0, y: 0 });
  const positionRef = useRef(positionSec);
  const scrubDegRef = useRef(0);
  const callbacksRef = useRef({ onSeek, onScrubStart, onScrubEnd, durationSec: track.durationSec });
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [scrubPreviewSec, setScrubPreviewSec] = useState(positionSec);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const canToggleVideo = getRuntimePlatform() !== 'capacitor';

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
      setScrubPreviewSec(nextSec);
    };

    const startDrag = (clientX, clientY) => {
      const rect = disc.getBoundingClientRect();
      centerRef.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      dragAngleRef.current = getAngle(clientX, clientY);
      setScrubPreviewSec(positionRef.current);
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
      applyVisuals(nextSec, scrubDegRef.current);
    };

    const endDrag = () => {
      if (dragAngleRef.current === null) return;
      dragAngleRef.current = null;
      const finalSec = positionRef.current;
      setScrubPreviewSec(finalSec);
      setIsScrubbing(false);
      if (progressCircleRef.current) {
        progressCircleRef.current.style.strokeDashoffset = '';
      }
      if (callbacksRef.current.onScrubEnd) {
        callbacksRef.current.onScrubEnd(finalSec);
      } else {
        callbacksRef.current.onSeek(finalSec, true);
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
            {activePillLabel} • Smart Rotation {isSmartRotationActive ? 'ON' : 'OFF'}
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

      <div className="flex-1 min-h-0 flex flex-col items-center justify-center relative">
        {isVideoMode && canToggleVideo ? (
          <VideoModeSurface track={track} />
        ) : (
          <>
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
          </>
        )}
      </div>

      <div className="w-full max-w-xl mx-auto space-y-5 pb-2 shrink-0">
        <div className="min-w-0 text-center">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight line-clamp-2">{track.title}</h1>
          <p className="text-sm text-[var(--text-dim)] truncate mt-0.5">{track.artist}</p>
          <p className="font-mono-num text-xs text-[var(--text-faint)] mt-1">
            {formatTime(isScrubbing ? scrubPreviewSec : positionSec)} / {formatTime(track.durationSec)}
          </p>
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
            <div className="w-full max-w-[260px] sm:w-auto px-3.5 py-2 sm:p-0 rounded-full bg-white/[0.05] border border-white/[0.08] sm:bg-transparent sm:border-0">
              <VolumeControl volume={volume} onChangeVolume={onChangeVolume} className="w-full" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
