import { useEffect, useState } from 'react';
import { RefreshCw, SkipBack, SkipForward } from 'lucide-react';
import { TrackArtwork } from './TrackArtwork';
import { YouTubeVideoFrame } from './YouTubeVideoFrame';
import { fetchYtmVideoCounterpart, searchRemoteVideoForTrack } from '../services/nativeBridge';

const VIDEO_CHOICE_KEY = 'brio_video_choice_v1';

function loadSavedVideoId(trackId) {
  if (!trackId) return null;
  try {
    const map = JSON.parse(localStorage.getItem(VIDEO_CHOICE_KEY) || '{}');
    return map[trackId] || null;
  } catch {
    return null;
  }
}

function saveVideoIdChoice(trackId, videoId) {
  if (!trackId || !videoId) return;
  try {
    const map = JSON.parse(localStorage.getItem(VIDEO_CHOICE_KEY) || '{}');
    map[trackId] = videoId;
    localStorage.setItem(VIDEO_CHOICE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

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
  const [candidates, setCandidates] = useState([]);
  const [candidateIdx, setCandidateIdx] = useState(0);
  const [videoLookupStatus, setVideoLookupStatus] = useState('loading');

  useEffect(() => {
    let isCancelled = false;
    setCandidates([]);
    setCandidateIdx(0);
    setVideoLookupStatus('loading');

    const savedId = loadSavedVideoId(track?.videoId);

    Promise.allSettled([
      fetchYtmVideoCounterpart({
        videoId: track?.videoId,
        title: track?.title,
        artist: track?.artist,
        durationSec: track?.durationSec,
      }),
      searchRemoteVideoForTrack({
        videoId: track?.videoId,
        artist: track?.artist,
        title: track?.title,
        durationSec: track?.durationSec,
      }),
    ])
      .then(([ytmRes, fallbackRes]) => {
        if (isCancelled) return;
        const list = [];
        const add = (id) => {
          if (id && !list.includes(id)) list.push(id);
        };
        if (savedId) add(savedId);
        if (ytmRes.status === 'fulfilled' && Array.isArray(ytmRes.value)) {
          ytmRes.value.forEach(add);
        }
        if (fallbackRes.status === 'fulfilled' && fallbackRes.value?.videoId) {
          add(fallbackRes.value.videoId);
        }

        if (list.length > 0) {
          setCandidates(list);
          setCandidateIdx(0);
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

  const displayVideoId = candidates[candidateIdx] || null;

  const handleCycleVideo = () => {
    if (candidates.length <= 1) return;
    const nextIdx = (candidateIdx + 1) % candidates.length;
    setCandidateIdx(nextIdx);
    saveVideoIdChoice(track?.videoId, candidates[nextIdx]);
  };

  return (
    <div className="w-full max-w-4xl">
      <div className="mb-4 grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-3">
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
        <div className="flex items-center gap-2">
          {candidates.length > 1 && (
            <button
              type="button"
              onClick={handleCycleVideo}
              title={`Switch video (${candidateIdx + 1}/${candidates.length})`}
              aria-label="Try another video"
              className="h-10 px-3 rounded-full border border-white/14 bg-white/8 text-[var(--text)] inline-flex items-center gap-1.5 text-xs hover:bg-white/12 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span className="font-mono-num hidden sm:inline">
                {candidateIdx + 1}/{candidates.length}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={onNext}
            aria-label="Next track"
            className="h-10 w-10 rounded-full border border-white/14 bg-white/8 text-[var(--text)] grid place-items-center hover:bg-white/12 cursor-pointer"
          >
            <SkipForward className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="relative mx-auto aspect-video w-full overflow-hidden rounded-[22px] border border-[var(--glass-border)] bg-black shadow-2xl">
        {displayVideoId ? (
          <YouTubeVideoFrame
            key={displayVideoId}
            videoId={displayVideoId}
            positionSec={positionSec}
            isPlaying={isPlaying}
            volume={volume}
            controllerRef={videoPlayerRef}
            onPositionChange={onPositionChange}
            onPlayingChange={onPlayingChange}
            onEnded={onEnded}
          />
        ) : (
          <div className="relative h-full w-full grid place-items-center bg-black/80 px-6 text-center">
            {track?.artworkUrl && (
              <TrackArtwork
                videoId={track?.videoId}
                src={track.artworkUrl}
                alt={track?.title}
                width={640}
                height={360}
                className="absolute inset-0 h-full w-full object-cover opacity-20 blur-md"
              />
            )}
            <div className="relative z-10 space-y-2">
              <p className="text-sm font-medium text-[var(--text)]">
                {videoLookupStatus === 'loading'
                  ? 'Finding official music video...'
                  : 'No official music video was found for this song.'}
              </p>
              <p className="text-xs text-[var(--text-dim)]">
                Switch back to Audio mode anytime using the Disc button above.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
