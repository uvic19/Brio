import { useEffect, useRef, useState } from 'react';
import { loadYouTubeIframeApi } from '../services/ytWebPlayer';

export function YouTubeVideoFrame({
  videoId,
  positionSec,
  isPlaying,
  volume,
  controllerRef,
  onPositionChange,
  onPlayingChange,
  onEnded,
}) {
  const hostRef = useRef(null);
  const playerRef = useRef(null);
  const latestRef = useRef({});
  const [retryCount, setRetryCount] = useState(0);
  const [status, setStatus] = useState('loading');
  const [errorMessage, setErrorMessage] = useState('');
  latestRef.current = { positionSec, isPlaying, volume, onPositionChange, onPlayingChange, onEnded };

  useEffect(() => {
    let isCancelled = false;
    let pollId = 0;
    let target = null;
    let player = null;
    setStatus('loading');
    setErrorMessage('');

    if (!videoId || videoId.startsWith('ytm-')) {
      setErrorMessage('Video playback is unavailable for this track.');
      setStatus('error');
      latestRef.current.onPlayingChange?.(false);
      return () => {};
    }

    loadYouTubeIframeApi()
      .then((YT) => {
        if (isCancelled || !hostRef.current) return;
        target = document.createElement('div');
        target.style.width = '100%';
        target.style.height = '100%';
        hostRef.current.appendChild(target);

        player = new YT.Player(target, {
          width: '100%',
          height: '100%',
          videoId,
          playerVars: {
            autoplay: latestRef.current.isPlaying ? 1 : 0,
            controls: 1,
            disablekb: 0,
            fs: 1,
            cc_load_policy: 0,
            iv_load_policy: 3,
            playsinline: 1,
            rel: 0,
            origin: window.location.origin,
          },
          events: {
            onReady: (event) => {
              if (isCancelled) return;
              playerRef.current = event.target;
              controllerRef.current = {
                play: () => event.target.playVideo(),
                pause: () => event.target.pauseVideo(),
                seekTo: (seconds) => event.target.seekTo(seconds, true),
                setVolume: (nextVolume) => event.target.setVolume(nextVolume),
                getCurrentTime: () => event.target.getCurrentTime(),
                getPlayerState: () => event.target.getPlayerState(),
              };
              event.target.setVolume(latestRef.current.volume);
              if (latestRef.current.positionSec > 0) {
                event.target.seekTo(latestRef.current.positionSec, true);
              }
              if (latestRef.current.isPlaying) event.target.playVideo();
              setStatus('ready');
              pollId = window.setInterval(() => {
                const currentTime = event.target.getCurrentTime();
                if (!Number.isFinite(currentTime)) return;
                latestRef.current.onPositionChange?.(currentTime);
              }, 250);
            },
            onStateChange: (event) => {
              const { PlayerState } = YT;
              if (event.data === PlayerState.PLAYING) latestRef.current.onPlayingChange?.(true);
              else if (event.data === PlayerState.PAUSED) latestRef.current.onPlayingChange?.(false);
              else if (event.data === PlayerState.ENDED) {
                latestRef.current.onPlayingChange?.(false);
                latestRef.current.onEnded?.();
              }
            },
            onError: (event) => {
              window.clearInterval(pollId);
              pollId = 0;
              console.error('YouTube video playback failed:', event.data);
              setErrorMessage(`This video could not be played (error ${event.data}).`);
              setStatus('error');
              latestRef.current.onPlayingChange?.(false);
            },
          },
        });
        playerRef.current = player;
      })
      .catch((error) => {
        if (isCancelled) return;
        console.error('YouTube video player initialization failed:', error);
        setErrorMessage(error.message || 'Video playback could not be initialized.');
        setStatus('error');
      });

    return () => {
      isCancelled = true;
      window.clearInterval(pollId);
      if (controllerRef.current && playerRef.current === player) controllerRef.current = null;
      playerRef.current?.destroy?.();
      playerRef.current = null;
      target?.remove();
    };
  }, [controllerRef, retryCount, videoId]);

  useEffect(() => {
    const player = playerRef.current;
    if (!player || status !== 'ready') return;
    if (isPlaying) player.playVideo();
    else player.pauseVideo();
  }, [isPlaying, status]);

  useEffect(() => {
    if (status === 'ready') playerRef.current?.setVolume(volume);
  }, [status, volume]);

  return (
    <>
      <div ref={hostRef} className="absolute inset-0 z-0 [&_iframe]:h-full [&_iframe]:w-full" />
      {status === 'loading' && (
        <p role="status" className="absolute z-10 rounded-full bg-black/70 px-4 py-2 text-xs text-white/80">
          Loading video…
        </p>
      )}
      {status === 'error' && (
        <div role="alert" className="absolute z-20 max-w-sm rounded-xl bg-black/80 p-4 text-center">
          <p className="text-sm text-white">{errorMessage}</p>
          {videoId && !videoId.startsWith('ytm-') && (
            <button
              type="button"
              onClick={() => setRetryCount((count) => count + 1)}
              className="mt-3 rounded-full border border-white/25 px-3 py-1.5 text-xs text-white hover:bg-white/10"
            >
              Retry
            </button>
          )}
        </div>
      )}
    </>
  );
}
