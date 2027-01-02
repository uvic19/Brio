import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, Disc3, Dumbbell, MicVocal, Pause, Play, Plus, SkipBack, SkipForward, Sparkles, Video } from 'lucide-react';
import { getRuntimePlatform } from '../services/nativeBridge';
import { formatTime } from '../utils/formatTime';
import { ArtistLinks } from './ArtistLinks';
import { PlayerIconButton } from './PlayerIconButton';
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
  isVideoMode,
  volume,
  onChangeVolume,
  onAddTrack,
  onSeek,
  onScrubStart,
  onScrubMove,
  onScrubEnd,
  onBack,
  onTogglePlay,
  onPrev,
  onNext,
  onToggleSpotlight,
  onToggleGym,
  onOpenLyrics,
  onOpenArtist,
  lyricsDisabled,
  lyricsDisabledHint,
  onRetryLyrics,
  onToggleVideoMode,
  videoPlayerRef,
  onPositionChange,
  onPlayingChange,
  onVideoEnded,
}) {
  const discRef = useRef(null);
  const scrubRotateRef = useRef(null);
  const progressCircleRef = useRef(null);
  const dragAngleRef = useRef(null);
  const centerRef = useRef({ x: 0, y: 0 });
  const positionRef = useRef(positionSec);
  const scrubDegRef = useRef(0);
  const lastScrubAtRef = useRef(0);
  const callbacksRef = useRef({ onSeek, onScrubStart, onScrubMove, onScrubEnd, durationSec: track.durationSec });
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [scrubPreviewSec, setScrubPreviewSec] = useState(positionSec);
  const canToggleVideo = getRuntimePlatform() !== 'capacitor';

  callbacksRef.current = { onSeek, onScrubStart, onScrubMove, onScrubEnd, durationSec: track.durationSec };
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
      lastScrubAtRef.current = performance.now();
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
      const now = performance.now();
      callbacksRef.current.onScrubMove?.(actualDeltaSec, Math.max(16, now - lastScrubAtRef.current));
      lastScrubAtRef.current = now;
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
  }, [isVideoMode]);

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
                {activePillLabel} • Smart Rotation {isSmartRotationActive ? 'ON' : 'OFF'}
              </p>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          {canToggleVideo && (
            <button
              type="button"
              onClick={() => {
                onToggleVideoMode();
              }}
              aria-label={isVideoMode ? 'Switch to audio mode' : 'Switch to video mode'}
              title={isVideoMode ? 'Audio Mode' : 'Video Mode'}
              className="w-10 h-10 rounded-full bg-white/8 border border-white/14 text-[var(--text)] grid place-items-center cursor-pointer hover:bg-white/12"
            >
              {isVideoMode ? <Disc3 className="w-5 h-5" /> : <Video className="w-5 h-5" />}
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 min-h-0 flex flex-col items-center justify-center relative">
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
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={track.videoId}
                initial={{ opacity: 0, x: 96, scale: 0.92 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: -96, scale: 0.92 }}
                transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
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
              </motion.div>
            </AnimatePresence>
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

      <div className={`w-full ${isVideoMode ? 'max-w-4xl' : 'max-w-3xl'} mx-auto pb-2 shrink-0`}>
        {!isVideoMode && (
          <div className="min-w-0 text-center mb-5 overflow-hidden">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={track.videoId}
                initial={{ opacity: 0, x: 28 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -28 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              >
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight line-clamp-2">{track.title}</h1>
                <p className="text-sm text-[var(--text-dim)] truncate mt-0.5">
                  <ArtistLinks
                    artist={track.artist}
                    artistLinks={track.artistLinks}
                    onOpenArtist={onOpenArtist}
                    asButtons
                  />
                </p>
              </motion.div>
            </AnimatePresence>
            <p className="font-mono-num text-xs text-[var(--text-faint)] mt-1">
              {formatTime(isScrubbing ? scrubPreviewSec : positionSec)} / {formatTime(track.durationSec)}
            </p>
          </div>
        )}

        {!isVideoMode && (
          <div className="flex flex-col items-center gap-y-3 sm:grid sm:grid-cols-[1fr_auto_1fr] sm:items-center sm:gap-4 w-full">
            <div className="flex w-full items-center justify-center gap-1.5 sm:w-auto sm:justify-end">
              {!isInLibrary && (
                <PlayerIconButton label="Add track to library" onClick={() => onAddTrack?.(track)}>
                  <Plus className="w-4 h-4" />
                </PlayerIconButton>
              )}
              {onToggleGym && (
                <div className="hidden sm:block">
                  <PlayerIconButton
                    label="Toggle Gym"
                    title="Toggle Gym"
                    pressed={Boolean(track.isGym)}
                    onClick={() => onToggleGym(track.videoId)}
                  >
                    <Dumbbell className="w-4 h-4" />
                  </PlayerIconButton>
                </div>
              )}
              <div className="hidden sm:block">
                <PlayerIconButton
                  label="Spotlight 14 days"
                  title="Spotlight (14d)"
                  pressed={isSpotlit}
                  onClick={onToggleSpotlight}
                >
                  <Sparkles className="w-4 h-4" />
                </PlayerIconButton>
              </div>
              <div className="hidden sm:block">
                <PlayerIconButton
                  label="Open Live Lyrics"
                  title={lyricsDisabled ? lyricsDisabledHint : 'Live Lyrics'}
                  onClick={onOpenLyrics}
                  disabled={lyricsDisabled}
                  disabledHint={lyricsDisabledHint}
                  onDisabledClick={onRetryLyrics}
                >
                  <MicVocal className="w-4 h-4" />
                </PlayerIconButton>
              </div>
            </div>

            <div className="flex items-center justify-center gap-3">
              <div className="sm:hidden">
                <PlayerIconButton
                  label="Open Live Lyrics"
                  title={lyricsDisabled ? lyricsDisabledHint : 'Live Lyrics'}
                  onClick={onOpenLyrics}
                  disabled={lyricsDisabled}
                  disabledHint={lyricsDisabledHint}
                  onDisabledClick={onRetryLyrics}
                  className="w-12 h-12"
                >
                  <MicVocal className="w-5 h-5" />
                </PlayerIconButton>
              </div>
              <PlayerIconButton label="Previous track" onClick={onPrev} className="w-12 h-12 sm:w-11 sm:h-11">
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

              <PlayerIconButton label="Next track" onClick={onNext} className="w-12 h-12 sm:w-11 sm:h-11">
                <SkipForward className="w-6 h-6" />
              </PlayerIconButton>
              <div className="sm:hidden">
                <PlayerIconButton
                  label="Spotlight 14 days"
                  title="Spotlight (14d)"
                  pressed={isSpotlit}
                  onClick={onToggleSpotlight}
                  className="w-12 h-12"
                >
                  <Sparkles className="w-4 h-4" />
                </PlayerIconButton>
              </div>
            </div>

            <div className="flex w-full justify-center sm:w-auto sm:justify-start">
              <VolumeControl
                volume={volume}
                onChangeVolume={onChangeVolume}
                className="w-full max-w-[220px] sm:w-auto sm:max-w-none"
              />
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
