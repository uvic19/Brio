import { Maximize, Pause, Play, SkipBack, SkipForward, Video, Volume2 } from 'lucide-react';
import { TrackArtwork } from './TrackArtwork';

export function VideoModeSurface({ track }) {
  return (
    <div
      className="relative w-full max-w-4xl aspect-video rounded-2xl overflow-hidden border border-white/12 bg-black grid place-items-center"
      aria-label={`Video mode preview for ${track?.title || 'current track'}`}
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
      <div className="absolute inset-0 bg-gradient-to-b from-black/20 via-black/25 to-black/85" />
      <div className="relative z-10 text-center space-y-3">
        <span className="w-16 h-16 mx-auto rounded-full bg-black/45 border border-white/25 grid place-items-center">
          <Play className="w-7 h-7 text-white ml-1" />
        </span>
        <p className="inline-flex items-center gap-1.5 font-mono-num text-[10px] uppercase tracking-[0.14em] text-white/75">
          <Video className="w-3.5 h-3.5" />
          Video Mode
        </p>
      </div>
      <div className="absolute z-10 inset-x-0 bottom-0 px-3 sm:px-5 pb-3 sm:pb-4 pt-10 bg-gradient-to-t from-black/80 to-transparent flex items-center gap-3">
        <input
          type="range"
          min="0"
          max="100"
          defaultValue="28"
          disabled
          aria-label="Video preview seek"
          className="brio-range flex-1 min-w-0 opacity-80"
        />
        <div className="flex items-center gap-1">
          {[SkipBack, Play, SkipForward, Volume2, Maximize].map((Icon, index) => (
            <button
              key={index}
              type="button"
              disabled
              aria-label={['Previous track', 'Play video', 'Next track', 'Volume', 'Fullscreen'][index]}
              className="w-8 h-8 rounded-full grid place-items-center text-white/75 disabled:cursor-not-allowed"
            >
              <Icon className="w-4 h-4" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
