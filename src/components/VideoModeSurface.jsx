import { useEffect, useRef, useState } from 'react';
import { Maximize, Minimize, Pause, Play, SkipBack, SkipForward, Video, Volume2 } from 'lucide-react';
import { formatTime } from '../utils/formatTime';
import { TrackArtwork } from './TrackArtwork';
import { YouTubeVideoFrame } from './YouTubeVideoFrame';

export function VideoModeSurface({
  track,
  positionSec,
  isPlaying,
  volume,
  onSeek,
  onTogglePlay,
  onPrev,
  onNext,
  onChangeVolume,
  videoPlayerRef,
  onPositionChange,
  onPlayingChange,
  onEnded,
}) {
  const frameRef = useRef(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenError, setFullscreenError] = useState('');
  const durationSec = track?.durationSec || 0;
  const progressPercent = durationSec > 0 ? Math.min(100, (positionSec / durationSec) * 100) : 0;
  const safePositionSec = Math.min(positionSec, durationSec);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(document.fullscreenElement === frameRef.current);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const handleToggleFullscreen = async () => {
    setFullscreenError('');
    try {
      if (document.fullscreenElement === frameRef.current) {
        await document.exitFullscreen();
      } else {
        await frameRef.current?.requestFullscreen();
      }
    } catch (error) {
      console.error('Unable to toggle video fullscreen mode.', error);
      setFullscreenError('Full-screen mode is unavailable.');
    }
  };

  return (
    <div
      ref={frameRef}
      role="group"
      aria-label={`Video mode controls for ${track?.title || 'current track'}`}
      className={`group relative w-full max-w-4xl aspect-video rounded-2xl overflow-hidden border border-white/12 bg-black grid place-items-center ${
        isFullscreen ? 'w-screen h-screen max-w-none aspect-auto rounded-none border-0' : ''
      }`}
    >
      {track?.artworkUrl && (
        <TrackArtwork
          videoId={track.videoId}
          src={track.artworkUrl}
          alt=""
          width={1280}
          height={720}
          className="absolute inset-0 w-full h-full object-cover opacity-65"
        />
      )}
      <YouTubeVideoFrame
        videoId={track?.videoId}
        positionSec={positionSec}
        isPlaying={isPlaying}
        volume={volume}
        controllerRef={videoPlayerRef}
        onPositionChange={onPositionChange}
        onPlayingChange={onPlayingChange}
        onEnded={onEnded}
      />
      <div className="absolute inset-0 bg-gradient-to-b from-black/20 via-black/25 to-black/85" />
      <button
        type="button"
        onClick={onTogglePlay}
        aria-label={isPlaying ? 'Pause playback' : 'Play playback'}
        className="relative z-10 w-16 h-16 rounded-full bg-black/45 border border-white/25 text-white grid place-items-center cursor-pointer hover:bg-black/65"
      >
        {isPlaying ? <Pause className="w-7 h-7" /> : <Play className="w-7 h-7 ml-1" />}
      </button>
      <p className="absolute z-10 top-4 left-4 inline-flex items-center gap-1.5 font-mono-num text-[10px] uppercase tracking-[0.14em] text-white/75">
        <Video className="w-3.5 h-3.5" />
        Video Mode
      </p>
      {fullscreenError && (
        <p role="alert" className="absolute z-20 bottom-28 left-1/2 -translate-x-1/2 rounded-lg bg-black/80 px-3 py-2 text-xs text-white">
          {fullscreenError}
        </p>
      )}
      <div className="absolute z-20 inset-x-0 bottom-0 px-3 sm:px-5 pb-3 sm:pb-4 pt-12 bg-gradient-to-t from-black/90 to-transparent transition-all duration-300 md:translate-y-full md:opacity-0 md:group-hover:translate-y-0 md:group-hover:opacity-100 focus-within:translate-y-0 focus-within:opacity-100">
        <div className="flex items-center gap-3 mb-2">
          <input
            type="range"
            min={0}
            max={durationSec}
            step="any"
            value={safePositionSec}
            onChange={(event) => onSeek(Number(event.target.value))}
            aria-label="Seek video"
            style={{ '--range-progress': `${progressPercent}%` }}
            className="brio-range flex-1 min-w-0 cursor-pointer"
          />
          <span className="shrink-0 font-mono-num text-[10px] text-white/80">
            {formatTime(positionSec)} / {formatTime(durationSec)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-1">
            <button type="button" onClick={onPrev} aria-label="Previous track" className="w-8 h-8 rounded-full grid place-items-center text-white/85 hover:bg-white/15 cursor-pointer">
              <SkipBack className="w-4 h-4" />
            </button>
            <button type="button" onClick={onTogglePlay} aria-label={isPlaying ? 'Pause playback' : 'Play playback'} className="w-8 h-8 rounded-full grid place-items-center text-white/85 hover:bg-white/15 cursor-pointer">
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
            </button>
            <button type="button" onClick={onNext} aria-label="Next track" className="w-8 h-8 rounded-full grid place-items-center text-white/85 hover:bg-white/15 cursor-pointer">
              <SkipForward className="w-4 h-4" />
            </button>
          </div>
          <div className="flex flex-row-reverse items-center gap-2 min-w-0">
            <Volume2 className="w-4 h-4 shrink-0 text-white/80" />
            <input
              type="range"
              min="0"
              max="100"
              value={volume}
              onChange={(event) => onChangeVolume(Number(event.target.value))}
              aria-label="Video volume"
              style={{ '--range-progress': `${volume}%` }}
              className="brio-range w-20 sm:w-28 cursor-pointer"
            />
          </div>
          <button
            type="button"
            onClick={handleToggleFullscreen}
            aria-label={isFullscreen ? 'Exit full screen' : 'Enter full screen'}
            className="w-8 h-8 shrink-0 rounded-full grid place-items-center text-white/85 hover:bg-white/15 cursor-pointer"
          >
            {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </div>
  );
}
