import { useEffect, useState } from 'react';
import { SkipBack, SkipForward } from 'lucide-react';
import { TrackArtwork } from './TrackArtwork';
import { YouTubeVideoFrame } from './YouTubeVideoFrame';
import { searchRemoteVideoForTrack } from '../services/nativeBridge';

export function VideoModeSurface({
  track,
  positionSec,
  isPlaying,
  volume,
  onPrev,
  onNext,
  videoPlayerRef,
  onPositionChange,
  onPlayingChange,
  onEnded,
}) {
  const [displayVideoId, setDisplayVideoId] = useState(null);
  const [videoLookupStatus, setVideoLookupStatus] = useState('loading');

  useEffect(() => {
    let isCancelled = false;
    setDisplayVideoId(null);
    setVideoLookupStatus('loading');

    searchRemoteVideoForTrack({
      videoId: track?.videoId,
      artist: track?.artist,
      title: track?.title,
      durationSec: track?.durationSec,
    })
      .then((candidate) => {
        if (isCancelled) return;
        if (candidate?.videoId) {
          setDisplayVideoId(candidate.videoId);
          setVideoLookupStatus('ready');
        } else {
          setVideoLookupStatus('empty');
        }
      })
      .catch((error) => {
        if (!isCancelled) {
          console.warn('Could not find a video version of this track:', error);
          setVideoLookupStatus('error');
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [track?.artist, track?.durationSec, track?.title, track?.videoId]);

  return (
    <div className="w-full max-w-4xl">
      <div className="mb-4 grid grid-cols-[2.5rem_minmax(0,1fr)_2.5rem] items-center gap-3">
        <button
          type="button"
          onClick={onPrev}
          aria-label="Previous track"
          className="h-10 w-10 rounded-full border border-white/14 bg-white/8 text-[var(--text)] grid place-items-center hover:bg-white/12 cursor-pointer"
        >
          <SkipBack className="h-4 w-4" />
        </button>
        <div className="min-w-0 text-center">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight line-clamp-2">{track?.title}</h1>
          <p className="mt-0.5 truncate text-sm text-[var(--text-dim)]">{track?.artist}</p>
        </div>
        <button
          type="button"
          onClick={onNext}
          aria-label="Next track"
          className="h-10 w-10 rounded-full border border-white/14 bg-white/8 text-[var(--text)] grid place-items-center hover:bg-white/12 cursor-pointer"
        >
          <SkipForward className="h-4 w-4" />
        </button>
      </div>

      <div
        role="group"
        aria-label={`Video player for ${track?.title || 'current track'}`}
        className="relative aspect-video w-full overflow-hidden rounded-2xl border border-white/12 bg-black"
      >
        {track?.artworkUrl && !displayVideoId && (
          <TrackArtwork
            videoId={track.videoId}
            src={track.artworkUrl}
            alt=""
            width={1280}
            height={720}
            className="absolute inset-0 h-full w-full object-cover opacity-65"
          />
        )}
        {displayVideoId && (
          <YouTubeVideoFrame
            videoId={displayVideoId}
            positionSec={positionSec}
            isPlaying={isPlaying}
            volume={volume}
            controllerRef={videoPlayerRef}
            onPositionChange={onPositionChange}
            onPlayingChange={onPlayingChange}
            onEnded={onEnded}
          />
        )}
        {videoLookupStatus === 'loading' && (
          <p role="status" className="absolute inset-0 z-10 grid place-items-center bg-black/45 text-xs text-white/80">
            Finding the music video…
          </p>
        )}
        {videoLookupStatus === 'empty' && (
          <p role="status" className="absolute inset-0 z-10 grid place-items-center bg-black/45 px-4 text-center text-sm text-white/85">
            No official music video was found for this track.
          </p>
        )}
        {videoLookupStatus === 'error' && (
          <p role="alert" className="absolute inset-0 z-10 grid place-items-center bg-black/45 px-4 text-center text-sm text-white/85">
            Video search is temporarily unavailable.
          </p>
        )}
      </div>
    </div>
  );
}
